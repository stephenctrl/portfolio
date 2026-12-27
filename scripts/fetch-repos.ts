import fs from 'node:fs';
import path from 'node:path';

const TOKEN = process.env.GH_PAT;
const ENDPOINT = 'https://api.github.com/graphql';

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

async function fetchProjects() {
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

  const formattedProjects = payload.data.viewer.repositories.nodes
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

  const dataDir = path.resolve('src/data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  fs.writeFileSync(
    path.join(dataDir, 'projects.json'),
    JSON.stringify(formattedProjects, null, 2)
  );

  console.log(`Successfully fetched and saved ${formattedProjects.length} repositories with descriptions`);
}

fetchProjects().catch((err) => {
  console.error(err);
  process.exit(1);
});