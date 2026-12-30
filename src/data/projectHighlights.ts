export interface ProjectHighlight {
  stack: string[];
  bullets: string[];
}

/**
 * Optional local curator notes layered onto live GitHub repository metadata.
 * Kept strictly factual and derived from each repository's real scope and live deployment.
 */
export const PROJECT_HIGHLIGHTS: Record<string, ProjectHighlight> = {
  roadmap: {
    stack: ['TypeScript', 'Interactive Graph', 'Vercel'],
    bullets: [
      'Visual node-graph tracker for Backend, Full-Stack, Cloud, and Applied AI/ML study paths.',
      'Deployed live on Vercel as a unified curriculum hub with curated resource links.',
    ],
  },
  biyahero: {
    stack: ['TypeScript', 'Web App', 'Vercel'],
    bullets: [
      'Post-commute mental health and decompression companion designed for Filipino commuters.',
      'Deployed live on Vercel with a calm, focused experience tailored to everyday transit stress.',
    ],
  },
  portfolio: {
    stack: ['Astro', 'Three.js', 'Interactive 3D'],
    bullets: [
      'Interactive 3D tabletop diorama uniting project previews, CV book, badge chest, and dice tray.',
      'Includes local WebP preview caching, live GitHub sync, and instant downloadable PDF CV.',
    ],
  },
  hireme: {
    stack: ['TypeScript', 'AI-Assisted', 'Apache-2.0'],
    bullets: [
      'Helps job applicants draft, structure, and refine tailored resumes and CVs.',
      'Built as an open-source Apache-2.0 TypeScript tool focused on practical hiring workflows.',
    ],
  },
  'solo-leveling': {
    stack: ['TypeScript', 'Gamification', 'Tracker'],
    bullets: [
      'Self-progression app inspired by Solo Leveling for balancing daily habits and goals.',
      'Applies game-inspired progression loops to keep personal routines clear and motivating.',
    ],
  },
  picasso: {
    stack: ['TypeScript', 'UI Design', 'Apache-2.0'],
    bullets: [
      'Workspace where designers drive layout direction while an assistant suggests targeted refinements.',
      'Open-source Apache-2.0 TypeScript project bridging hands-on UI iteration with fast feedback.',
    ],
  },
};

export function getProjectHighlight(repoName: string): ProjectHighlight | undefined {
  return PROJECT_HIGHLIGHTS[repoName.toLowerCase()];
}
