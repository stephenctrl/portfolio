import type { CertificationBadge } from '../types/portfolio';

// Grounded milestones & credential slots for Stephen Pangan's Certification Chest.
// Replace or append official certificate entries (e.g., AWS, Google Cloud, Coursera)
// with your credentialUrl whenever you earn new certifications.
export const CERTIFICATIONS: CertificationBadge[] = [
  {
    id: 'ust-bscs',
    title: 'B.S. Computer Science Track',
    issuer: 'University of Santo Tomas',
    date: 'Present — 2026',
    status: 'in_progress',
    shape: 'shield',
    primaryColor: '#2d5a43',
    accentColor: '#e8c063',
    summary:
      'Core undergraduate curriculum covering algorithms, database architecture, data warehousing, systems programming, and applied computing.',
    skills: ['Algorithms', 'Databases', 'Systems', 'CS Fundamentals'],
    credentialUrl: null,
  },
  {
    id: 'ml-engineering-track',
    title: 'Applied Machine Learning & AI',
    issuer: 'Independent Curriculum · SWE v8',
    date: 'Ongoing',
    status: 'in_progress',
    shape: 'gem',
    primaryColor: '#3a4a82',
    accentColor: '#67e8f9',
    summary:
      'Hands-on focus on training practical machine learning models, evaluation pipelines, and integrating AI capabilities into production software.',
    skills: ['Python', 'Machine Learning', 'Applied AI', 'Model Pipelines'],
    credentialUrl: 'https://roadmap-one-xi.vercel.app',
  },
  {
    id: 'data-etl-systems',
    title: 'Data Warehousing & ETL',
    issuer: 'GitHub Portfolio Projects',
    date: '2026',
    status: 'verified',
    shape: 'compass',
    primaryColor: '#6b3e22',
    accentColor: '#f2c15b',
    summary:
      'Built structured ETL workflows and relational warehousing schemas using Python, SQL, and PLpgSQL across academic and lab repositories.',
    skills: ['Python', 'SQL / PLpgSQL', 'ETL Pipelines', 'Data Warehousing'],
    credentialUrl: 'https://github.com/stephenctrl',
  },
  {
    id: 'fullstack-ts',
    title: 'Full-Stack TypeScript & Web',
    issuer: 'Live Shipped Applications',
    date: '2026',
    status: 'verified',
    shape: 'star',
    primaryColor: '#7c2420',
    accentColor: '#f5ce6b',
    summary:
      'Shipped responsive web apps including Biyahero, Roadmap, HireMe, Picasso, and Solo Leveling using React, TypeScript, and modern CI/CD.',
    skills: ['TypeScript', 'React', 'REST APIs', 'Git & CI/CD'],
    credentialUrl: 'https://github.com/stephenctrl',
  },
  {
    id: 'cloud-cert-slot',
    title: 'Cloud & Certification Slot',
    issuer: 'Upcoming Credential',
    date: 'Planned',
    status: 'planned',
    shape: 'seal',
    primaryColor: '#4c4642',
    accentColor: '#d9b56c',
    summary:
      'Reserved badge pedestal inside the chest for your next official certification (such as AWS, Google Cloud, or DeepLearning.AI).',
    skills: ['Cloud', 'MLOps', 'Add Your Badge'],
    credentialUrl: null,
  },
];
