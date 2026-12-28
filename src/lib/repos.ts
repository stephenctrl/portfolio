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
