import type { ProjectRepo } from '../types/portfolio';

export const PREVIEW_FILE_CANDIDATES = [
  'preview.png',
  'preview.webp',
  'preview.jpg',
  'preview.jpeg',
  'docs/preview.png',
  'public/preview.png',
  '.github/preview.png',
] as const;

export type PreviewSource = NonNullable<ProjectRepo['preview_source']>;

export function sanitizeRepoSlug(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'repo';
}

export function buildRepoRawPreviewUrl(
  owner: string,
  repoName: string,
  branch: string,
  filePath: string
): string {
  const safeOwner = encodeURIComponent(owner);
  const safeRepo = encodeURIComponent(repoName);
  const safeBranch = encodeURIComponent(branch || 'main');
  const safePath = filePath
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  return `https://raw.githubusercontent.com/${safeOwner}/${safeRepo}/${safeBranch}/${safePath}`;
}

export function buildGithubOgUrl(owner: string, repoName: string): string {
  return `https://opengraph.githubassets.com/1/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`;
}

export function extractOgImageFromHtml(html: string, baseUrl: string): string | null {
  if (!html || !baseUrl) return null;

  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const candidates: string[] = [];

  for (const tag of metaTags) {
    const keyMatch = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i);
    if (!keyMatch) continue;
    const key = keyMatch[1].toLowerCase();
    if (key !== 'og:image' && key !== 'og:image:secure_url' && key !== 'twitter:image') {
      continue;
    }
    const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i);
    if (!contentMatch || !contentMatch[1].trim()) continue;
    candidates.push(contentMatch[1].trim());
  }

  for (const raw of candidates) {
    try {
      const resolved = new URL(raw, baseUrl);
      if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
        return resolved.toString();
      }
    } catch {
      // Skip malformed URLs
    }
  }
  return null;
}

export function resolveLocalPreviewPath(repo: Pick<ProjectRepo, 'preview_image'>): string | null {
  const value = repo.preview_image;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/previews/') && !trimmed.includes('..')) {
    return trimmed;
  }
  return null;
}

export function shouldDisplayPreviewImage(
  repo: Pick<ProjectRepo, 'preview_image' | 'preview_source'>
): boolean {
  if (!resolveLocalPreviewPath(repo)) return false;
  return (
    repo.preview_source === 'repo_file' ||
    repo.preview_source === 'live_capture' ||
    repo.preview_source === 'homepage_og'
  );
}

export function getPreviewSourceLabel(source?: PreviewSource): string {
  switch (source) {
    case 'repo_file':
      return 'REPO PREVIEW';
    case 'live_capture':
      return 'LIVE CAPTURE';
    case 'homepage_og':
      return 'SITE PREVIEW';
    default:
      return 'PREVIEW SOON';
  }
}

export function detectImageExtension(contentType: string | null, fallbackUrl: string): string {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('webp')) return '.webp';
  if (ct.includes('jpeg') || ct.includes('jpg')) return '.jpg';
  if (ct.includes('png')) return '.png';

  const cleanUrl = fallbackUrl.split('?')[0].toLowerCase();
  if (cleanUrl.endsWith('.webp')) return '.webp';
  if (cleanUrl.endsWith('.jpg') || cleanUrl.endsWith('.jpeg')) return '.jpg';
  return '.png';
}
