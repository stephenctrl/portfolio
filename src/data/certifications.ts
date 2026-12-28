import type { CertificationBadge } from '../types/portfolio';

// Only planned certification slots are kept here until official credentials are earned.
// Replace the placeholder badge look and add credentialUrl once completed.
export const CERTIFICATIONS: CertificationBadge[] = [
  {
    id: 'ai-ml-cert',
    title: 'AI / ML Certification',
    issuer: 'Planned Credential',
    date: 'Planned',
    status: 'planned',
    shape: 'gem',
    primaryColor: '#3a4a82',
    accentColor: '#67e8f9',
    summary:
      'Placeholder badge slot reserved for a future AI / Machine Learning certification. Official badge artwork and credential details will be added once earned.',
    skills: ['AI / ML', 'Planned'],
    credentialUrl: null,
  },
  {
    id: 'cloud-cert',
    title: 'Cloud Certification',
    issuer: 'Planned Credential',
    date: 'Planned',
    status: 'planned',
    shape: 'shield',
    primaryColor: '#4c4642',
    accentColor: '#d9b56c',
    summary:
      'Placeholder badge slot reserved for a future Cloud certification. Official badge artwork and credential details will be added once earned.',
    skills: ['Cloud', 'Planned'],
    credentialUrl: null,
  },
];
