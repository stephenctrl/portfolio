import type { ProfileData } from '../types/portfolio';

export const PROFILE: ProfileData = {
  name: 'Stephen Pangan',
  fullName: 'Marc Stephen Pangan',
  monogram: 'MSP',
  title: 'Computer Science Student · ML & Software Engineer',
  classLabel: 'Machine Learning · Software Engineering',
  location: 'University of Santo Tomas',
  availability: 'Available for work — 2026',
  bio: 'I build software that thinks, scales, and stays out of the way. Computer Science student at the University of Santo Tomas turning complex ideas into fast, dependable products.',
  focus:
    'Training practical Machine Learning models and engineering the systems that power them—from clean data pipelines and resilient backends to thoughtful production software.',
  skillGroups: [
    {
      category: 'Languages',
      items: ['Python', 'TypeScript', 'Java', 'SQL / PLpgSQL'],
    },
    {
      category: 'ML & Data',
      items: ['Machine Learning', 'ETL Pipelines', 'Data Warehousing'],
    },
    {
      category: 'Web & Systems',
      items: ['React', 'Astro', 'REST APIs', 'Git & CI/CD'],
    },
  ],
  experience: [
    {
      period: 'Present — 2026',
      role: 'B.S. Computer Science',
      org: 'University of Santo Tomas',
      summary:
        'Focused on algorithms, database architecture, data warehousing, systems programming, and applied computing.',
    },
    {
      period: 'Ongoing',
      role: 'Machine Learning & Software Engineering',
      org: 'Independent Projects',
      summary:
        'Designing end-to-end ML workflows, ETL data pipelines, full-stack web apps, and automated CI/CD deployments.',
    },
  ],
  contact: [
    {
      label: 'Email',
      value: 'mstephenpangan@gmail.com',
      href: 'mailto:mstephenpangan@gmail.com',
    },
    {
      label: 'GitHub',
      value: 'github.com/stephenctrl',
      href: 'https://github.com/stephenctrl',
    },
    {
      label: 'LinkedIn',
      value: 'linkedin.com/in/stephenpangan/',
      href: 'https://linkedin.com/in/stephenpangan/',
    },
  ],
};
