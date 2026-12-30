import type { ProjectRepo } from '../types/portfolio';

export function hasDescription(repo: Pick<ProjectRepo, 'description'>): boolean {
  return typeof repo.description === 'string' && repo.description.trim().length > 0;
}

export function filterDescribedProjects<T extends Pick<ProjectRepo, 'description'>>(
  repos: readonly T[]
): T[] {
  return repos.filter(hasDescription);
}

interface RawGithubRepo {
  name?: unknown;
  description?: unknown;
  html_url?: unknown;
  homepage?: unknown;
  created_at?: unknown;
  pushed_at?: unknown;
  updated_at?: unknown;
  language?: unknown;
  topics?: unknown;
  stargazers_count?: unknown;
  forks_count?: unknown;
  watchers_count?: unknown;
  open_issues_count?: unknown;
  default_branch?: unknown;
  license?: { spdx_id?: unknown } | null;
  size?: unknown;
  archived?: unknown;
  fork?: unknown;
}

export function normalizeGithubRepos(data: unknown, limit = 12): ProjectRepo[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((item): item is RawGithubRepo => {
      if (!item || typeof item !== 'object') return false;
      const r = item as RawGithubRepo;
      return !r.fork && typeof r.description === 'string' && r.description.trim().length > 0;
    })
    .slice(0, limit)
    .map((r) => ({
      name: String(r.name ?? ''),
      description: String(r.description).trim(),
      url: String(r.html_url ?? ''),
      homepage: typeof r.homepage === 'string' && r.homepage.trim() ? r.homepage : null,
      created_at: String(r.created_at ?? ''),
      updated_at: String(r.pushed_at || r.updated_at || ''),
      language: typeof r.language === 'string' && r.language ? r.language : null,
      topics: Array.isArray(r.topics) ? r.topics.map(String) : [],
      stars: Number(r.stargazers_count) || 0,
      forks: Number(r.forks_count) || 0,
      watchers: Number(r.watchers_count) || 0,
      open_issues: Number(r.open_issues_count) || 0,
      default_branch: typeof r.default_branch === 'string' && r.default_branch ? r.default_branch : 'main',
      license: typeof r.license?.spdx_id === 'string' && r.license.spdx_id ? r.license.spdx_id : null,
      size_kb: Number(r.size) || 0,
      archived: Boolean(r.archived),
    }));
}

export function mergeRepoSnapshots(
  existing: readonly ProjectRepo[],
  fresh: readonly ProjectRepo[]
): ProjectRepo[] {
  const existingByName = new Map(existing.map((r) => [r.name, r]));
  return fresh.map((repo) => {
    const prev = existingByName.get(repo.name);
    if (!prev) return repo;
    return {
      ...repo,
      preview_image: repo.preview_image ?? prev.preview_image ?? null,
      preview_source: repo.preview_source ?? prev.preview_source ?? 'none',
    };
  });
}

export function haveReposChanged(
  a: readonly ProjectRepo[],
  b: readonly ProjectRepo[]
): boolean {
  if (a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.name !== y.name ||
      x.description !== y.description ||
      x.homepage !== y.homepage ||
      x.updated_at !== y.updated_at ||
      x.language !== y.language ||
      x.stars !== y.stars ||
      x.forks !== y.forks ||
      x.preview_image !== y.preview_image ||
      x.preview_source !== y.preview_source
    ) {
      return true;
    }
  }
  return false;
}

