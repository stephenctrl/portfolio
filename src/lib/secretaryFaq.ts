import type { CertificationBadge, ProfileData, ProjectRepo } from '../types/portfolio';

export function buildLocalSecretaryReply(
  question: string,
  profile: ProfileData,
  projects: ProjectRepo[],
  certifications: CertificationBadge[]
): string {
  const q = question.toLowerCase().trim();
  const email = profile.contact.find((c) => c.label.toLowerCase() === 'email')?.value ?? '';
  const github = profile.contact.find((c) => c.label.toLowerCase() === 'github')?.value ?? '';
  const linkedin = profile.contact.find((c) => c.label.toLowerCase() === 'linkedin')?.value ?? '';
  const liveProjects = projects.filter((p) => p.homepage && /^https?:\/\//i.test(p.homepage));

  if (!q) {
    return `${profile.fullName} is a ${profile.title} at ${profile.location} (${profile.availability}). Ask about his projects, tech stack, certifications, or contact info.`;
  }

  // Contact / email / hire reachout
  if (/(contact|email|reach|linkedin|github|connect|message|talk)/.test(q)) {
    const parts = [
      email ? `Email: ${email}` : '',
      linkedin ? `LinkedIn: ${linkedin}` : '',
      github ? `GitHub: ${github}` : '',
    ].filter(Boolean);
    return `You can reach ${profile.name} directly here:\n${parts.join('\n')}\nYou can also copy his email straight from the bottom dock or download his CV PDF from the CV Book.`;
  }

  // Resume / CV download
  if (/(cv|resume|pdf|download)/.test(q)) {
    return `Open the CV Book on the right side of the tabletop (or click "CV Book" in the dock) to read page by page and download ${profile.name}'s formatted CV PDF.`;
  }

  // Certifications / badges
  if (/(cert|badge|credential|aws|cloud|ml cert)/.test(q)) {
    if (certifications.length === 0) {
      return `No completed certifications are listed yet.`;
    }
    const list = certifications
      .map((c) => {
        const label =
          c.status === 'verified' ? 'Verified' : c.status === 'in_progress' ? 'In Progress' : 'Planned';
        return `• ${c.title} (${label})`;
      })
      .join('\n');
    return `Certifications in ${profile.name}'s badge chest:\n${list}\nBoth are currently planned milestones—open the Badges Chest on the left to inspect them.`;
  }

  // Tech stack / skills / languages
  if (/(stack|skill|language|tech|framework|python|typescript|sql|astro|react|java)/.test(q)) {
    const groups = profile.skillGroups
      .map((g) => `• ${g.category}: ${g.items.join(', ')}`)
      .join('\n');
    return `${profile.name}'s core skills:\n${groups}`;
  }

  // Best / featured projects
  if (/(project|portfolio|repo|work|build|app|roadmap|biyahero|hireme|picasso|solo)/.test(q)) {
    if (projects.length === 0) {
      return `Check ${github || 'GitHub'} for ${profile.name}'s latest repositories.`;
    }
    const prioritized = [...liveProjects, ...projects.filter((p) => !liveProjects.includes(p))].slice(0, 4);
    const lines = prioritized.map((p) => {
      const tag = p.homepage ? ' (Live)' : p.language ? ` (${p.language})` : '';
      return `• ${p.name}${tag}: ${p.description || 'GitHub repository'}`;
    });
    return `Highlights from ${profile.name}'s ${projects.length} featured quests:\n${lines.join('\n')}\nClick any miniature on the board to open its 3D Quest Card.`;
  }

  // Why hire / availability / strengths
  if (/(why hire|hire|strength|available|availability|intern|job|role|work with)/.test(q)) {
    return `${profile.name} is ${profile.availability.toLowerCase()}. ${profile.focus} He combines CS fundamentals from ${profile.location} with shipped full-stack apps (${liveProjects.map((p) => p.name).join(', ') || 'multiple GitHub projects'}) and practical ML/data systems.`;
  }

  // Who is Stephen / bio / school / education
  if (/(who|about|bio|ust|santo tomas|school|student|education|degree|study|background)/.test(q)) {
    return `${profile.fullName} is a ${profile.title} at ${profile.location}. ${profile.bio} Currently: ${profile.availability}.`;
  }

  // Honest general fallback with actionable options
  return `Live AI chat is offline right now, so I'm answering from ${profile.name}'s local profile. Try asking about "Best projects", "Tech stack", "Certifications", "Why hire Stephen?", or "How to contact him?"—or open the Profile Sheet and CV Book directly.`;
}
