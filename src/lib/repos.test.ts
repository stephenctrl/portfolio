import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterDescribedProjects,
  hasDescription,
  haveReposChanged,
  mergeRepoSnapshots,
  normalizeGithubRepos,
} from './repos';

test('hasDescription rejects empty, whitespace, and null descriptions', () => {
  assert.equal(hasDescription({ description: null }), false);
  assert.equal(hasDescription({ description: '' }), false);
  assert.equal(hasDescription({ description: '   ' }), false);
  assert.equal(hasDescription({ description: 'Real project description' }), true);
});

test('filterDescribedProjects keeps only repositories with real descriptions', () => {
  const input = [
    { name: 'dummy-1', description: null },
    { name: 'real-1', description: 'Interactive 3D portfolio' },
    { name: 'dummy-2', description: '   ' },
    { name: 'real-2', description: 'ML pipeline' },
  ];
  assert.deepEqual(
    filterDescribedProjects(input).map((r) => r.name),
    ['real-1', 'real-2']
  );
});

test('normalizeGithubRepos filters forks and undescribed repos and trims fields', () => {
  const raw = [
    {
      name: 'forked-repo',
      fork: true,
      description: 'Should be ignored',
      html_url: 'https://github.com/stephenctrl/forked-repo',
    },
    {
      name: 'empty-desc',
      fork: false,
      description: '   ',
      html_url: 'https://github.com/stephenctrl/empty-desc',
    },
    {
      name: 'solo-leveling',
      fork: false,
      description: '  Self progression tracker  ',
      html_url: 'https://github.com/stephenctrl/solo-leveling',
      homepage: '',
      created_at: '2026-12-25T13:19:13Z',
      pushed_at: '2026-12-27T10:47:49Z',
      language: 'TypeScript',
      topics: ['react', 'tracker'],
      stargazers_count: 3,
      forks_count: 1,
      watchers_count: 2,
      open_issues_count: 0,
      default_branch: 'main',
      license: { spdx_id: 'MIT' },
      size: 4885,
      archived: false,
    },
  ];

  const normalized = normalizeGithubRepos(raw, 10);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].name, 'solo-leveling');
  assert.equal(normalized[0].description, 'Self progression tracker');
  assert.equal(normalized[0].homepage, null);
  assert.equal(normalized[0].license, 'MIT');
  assert.equal(normalized[0].stars, 3);
  assert.equal(normalized[0].size_kb, 4885);
});

test('mergeRepoSnapshots preserves local preview metadata and haveReposChanged skips identical arrays', () => {
  const local = [
    {
      name: 'roadmap',
      description: 'Roadmap tracker',
      url: 'https://github.com/stephenctrl/roadmap',
      homepage: 'https://roadmap-one-xi.vercel.app',
      created_at: '2026-12-05T06:42:44Z',
      updated_at: '2026-12-20T13:29:36Z',
      language: 'TypeScript',
      stars: 0,
      forks: 0,
      preview_image: '/previews/roadmap.webp',
      preview_source: 'live_capture' as const,
    },
  ];
  const freshSame = [
    {
      ...local[0],
      preview_image: undefined,
      preview_source: undefined,
    },
  ];
  const merged = mergeRepoSnapshots(local, freshSame);
  assert.equal(merged[0].preview_image, '/previews/roadmap.webp');
  assert.equal(merged[0].preview_source, 'live_capture');
  assert.equal(haveReposChanged(local, merged), false);

  const freshUpdated = [{ ...merged[0], stars: 5 }];
  assert.equal(haveReposChanged(local, freshUpdated), true);
});

