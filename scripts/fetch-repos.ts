import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  PREVIEW_FILE_CANDIDATES,
  buildGithubOgUrl,
  buildRepoRawPreviewUrl,
  detectImageExtension,
  extractOgImageFromHtml,
  sanitizeRepoSlug,
  type PreviewSource,
} from '../src/lib/repoPreviews';
import type { ProjectRepo } from '../src/types/portfolio';

const TOKEN = process.env.GH_PAT;
const OWNER = process.env.GH_OWNER || 'stephenctrl';
const ENDPOINT = 'https://api.github.com/graphql';
const PREVIEWS_DIR = path.resolve('public/previews');
const PROJECTS_PATH = path.resolve('src/data/projects.json');
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const PREVIEWS_ONLY = process.argv.includes('--previews-only');

// Fetch the 30 most recently pushed public repositories and keep only those with descriptions
const QUERY = `
  query {
    viewer {
      repositories(first: 30, orderBy: {field: PUSHED_AT, direction: DESC}, privacy: PUBLIC, isFork: false) {
        nodes {
          name
          description
          url
          homepageUrl
          createdAt
          pushedAt
          updatedAt
          stargazerCount
          forkCount
          diskUsage
          isArchived
          defaultBranchRef {
            name
          }
          licenseInfo {
            spdxId
          }
          primaryLanguage {
            name
          }
          issues(states: OPEN) {
            totalCount
          }
          watchers {
            totalCount
          }
          repositoryTopics(first: 6) {
            nodes {
              topic {
                name
              }
            }
          }
        }
      }
    }
  }
`;

function hasImageMagick(): boolean {
  try {
    execFileSync('convert', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const CAN_OPTIMIZE_IMAGES = hasImageMagick();

function optimizeToWebp(sourceBuf: Buffer, sourceExt: string, destWebpPath: string): boolean {
  if (!CAN_OPTIMIZE_IMAGES) return false;
  const tmpInput = `${destWebpPath}.tmp${sourceExt}`;
  try {
    fs.writeFileSync(tmpInput, sourceBuf);
    execFileSync(
      'convert',
      [
        tmpInput,
        '-auto-orient',
        '-resize',
        '768x480>',
        '-strip',
        '-quality',
        '82',
        destWebpPath,
      ],
      { stdio: 'ignore' }
    );
    return fs.existsSync(destWebpPath) && fs.statSync(destWebpPath).size > 0;
  } catch {
    return false;
  } finally {
    if (fs.existsSync(tmpInput)) {
      try {
        fs.unlinkSync(tmpInput);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

async function fetchImageBuffer(
  url: string
): Promise<{ buf: Buffer; contentType: string | null } | null> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
      headers: {
        'User-Agent': 'stephenctrl-portfolio-sync',
      },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type');
    if (contentType && !contentType.toLowerCase().startsWith('image/')) return null;
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_IMAGE_BYTES) return null;
    const arr = await res.arrayBuffer();
    if (arr.byteLength === 0 || arr.byteLength > MAX_IMAGE_BYTES) return null;
    return { buf: Buffer.from(arr), contentType };
  } catch {
    return null;
  }
}

async function tryHomepageOgImage(homepage: string): Promise<string | null> {
  if (!/^https?:\/\//i.test(homepage)) return null;
  try {
    const res = await fetch(homepage, {
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
      headers: { 'User-Agent': 'stephenctrl-portfolio-sync' },
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html')) return null;
    const html = await res.text();
    return extractOgImageFromHtml(html, res.url || homepage);
  } catch {
    return null;
  }
}

function removeOtherPreviewVariants(slug: string, keepFile: string): void {
  const exts = ['.webp', '.png', '.jpg', '.jpeg'];
  for (const ext of exts) {
    const name = `${slug}${ext}`;
    if (name === keepFile) continue;
    const full = path.join(PREVIEWS_DIR, name);
    if (fs.existsSync(full)) {
      try {
        fs.unlinkSync(full);
      } catch {
        // ignore
      }
    }
  }
}

function writePreviewAsset(
  slug: string,
  downloaded: { buf: Buffer; contentType: string | null },
  sourceUrl: string
): string {
  fs.mkdirSync(PREVIEWS_DIR, { recursive: true });
  const ext = detectImageExtension(downloaded.contentType, sourceUrl);
  const webpName = `${slug}.webp`;
  const webpPath = path.join(PREVIEWS_DIR, webpName);

  if (optimizeToWebp(downloaded.buf, ext, webpPath)) {
    removeOtherPreviewVariants(slug, webpName);
    return `/previews/${webpName}`;
  }

  const rawName = `${slug}${ext}`;
  const rawPath = path.join(PREVIEWS_DIR, rawName);
  fs.writeFileSync(rawPath, downloaded.buf);
  removeOtherPreviewVariants(slug, rawName);
  return `/previews/${rawName}`;
}

async function resolvePreviewForRepo(
  repo: ProjectRepo,
  existingByName: Map<string, ProjectRepo>
): Promise<{ preview_image: string | null; preview_source: PreviewSource }> {
  const branch = repo.default_branch || 'main';
  const slug = sanitizeRepoSlug(repo.name);

  // 1. Conventional preview file committed in the repository itself
  for (const candidate of PREVIEW_FILE_CANDIDATES) {
    const url = buildRepoRawPreviewUrl(OWNER, repo.name, branch, candidate);
    const downloaded = await fetchImageBuffer(url);
    if (downloaded) {
      const localPath = writePreviewAsset(slug, downloaded, url);
      return { preview_image: localPath, preview_source: 'repo_file' };
    }
  }

  // 2. Live homepage og:image / twitter:image
  if (repo.homepage) {
    const ogImageUrl = await tryHomepageOgImage(repo.homepage);
    if (ogImageUrl) {
      const downloaded = await fetchImageBuffer(ogImageUrl);
      if (downloaded) {
        const localPath = writePreviewAsset(slug, downloaded, ogImageUrl);
        return { preview_image: localPath, preview_source: 'homepage_og' };
      }
    }
  }

  // 3. Keep an existing local live screenshot capture (if one was added manually/in CI)
  const existing = existingByName.get(repo.name);
  if (existing?.preview_source === 'live_capture' && existing.preview_image) {
    const existingAbs = path.join(path.resolve('public'), existing.preview_image.replace(/^\//, ''));
    if (fs.existsSync(existingAbs)) {
      return { preview_image: existing.preview_image, preview_source: 'live_capture' };
    }
  }

  // 4. GitHub repository social preview PNG downloaded locally (no external hover request!)
  const ghOgUrl = buildGithubOgUrl(OWNER, repo.name);
  const ghDownloaded = await fetchImageBuffer(ghOgUrl);
  if (ghDownloaded) {
    const localPath = writePreviewAsset(slug, ghDownloaded, ghOgUrl);
    return { preview_image: localPath, preview_source: 'github_og' };
  }

  // 5. Preserve any previously cached local file if offline
  if (existing?.preview_image) {
    const existingAbs = path.join(path.resolve('public'), existing.preview_image.replace(/^\//, ''));
    if (fs.existsSync(existingAbs)) {
      return {
        preview_image: existing.preview_image,
        preview_source: existing.preview_source ?? 'github_og',
      };
    }
  }

  return { preview_image: null, preview_source: 'none' };
}

function loadExistingProjects(): ProjectRepo[] {
  if (!fs.existsSync(PROJECTS_PATH)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(PROJECTS_PATH, 'utf8'));
    return Array.isArray(parsed) ? (parsed as ProjectRepo[]) : [];
  } catch {
    return [];
  }
}

async function fetchProjects() {
  const existingProjects = loadExistingProjects();
  const existingByName = new Map(existingProjects.map((r) => [r.name, r]));

  let baseProjects: ProjectRepo[];

  if (PREVIEWS_ONLY) {
    if (existingProjects.length === 0) {
      throw new Error('No existing src/data/projects.json found for --previews-only');
    }
    baseProjects = existingProjects;
  } else {
    if (!TOKEN) throw new Error('Missing GH_PAT environment variable');

    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: QUERY }),
    });

    if (!response.ok) {
      throw new Error(`GitHub API returned ${response.status}`);
    }

    const payload = await response.json();
    if (payload.errors?.length) {
      throw new Error(payload.errors.map((e: any) => e.message).join('; '));
    }

    baseProjects = payload.data.viewer.repositories.nodes
      .filter((repo: any) => typeof repo.description === 'string' && repo.description.trim().length > 0)
      .slice(0, 12)
      .map((repo: any) => ({
        name: repo.name,
        description: repo.description.trim(),
        url: repo.url,
        homepage: repo.homepageUrl || null,
        created_at: repo.createdAt,
        updated_at: repo.pushedAt || repo.updatedAt,
        language: repo.primaryLanguage?.name || null,
        topics: repo.repositoryTopics?.nodes.map((n: any) => n.topic.name) || [],
        stars: repo.stargazerCount || 0,
        forks: repo.forkCount || 0,
        watchers: repo.watchers?.totalCount || 0,
        open_issues: repo.issues?.totalCount || 0,
        default_branch: repo.defaultBranchRef?.name || 'main',
        license: repo.licenseInfo?.spdxId || null,
        size_kb: repo.diskUsage || 0,
        archived: Boolean(repo.isArchived),
      }));
  }

  fs.mkdirSync(PREVIEWS_DIR, { recursive: true });

  const enriched: ProjectRepo[] = [];
  for (const repo of baseProjects) {
    const preview = await resolvePreviewForRepo(repo, existingByName);
    enriched.push({
      ...repo,
      preview_image: preview.preview_image,
      preview_source: preview.preview_source,
    });
    console.log(`Preview [${repo.name}]: ${preview.preview_source} -> ${preview.preview_image ?? 'none'}`);
  }

  const dataDir = path.dirname(PROJECTS_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  fs.writeFileSync(PROJECTS_PATH, JSON.stringify(enriched, null, 2));
  console.log(`Successfully saved ${enriched.length} repositories and local previews.`);
}

fetchProjects().catch((err) => {
  console.error(err);
  process.exit(1);
});