import type { ProjectRepo } from '../types/portfolio';

export type TabletopPropKind = 'piece' | 'sheet' | 'chest' | 'dice' | 'book';

export interface ContextualHoverTarget {
  kind: TabletopPropKind;
  label?: string;
  repo?: Pick<ProjectRepo, 'name' | 'homepage'>;
}

/**
 * Produces a concise, charming 1-line greeting for Tinker Bell's speech bubble
 * when the visitor hovers over interactive props on the 3D tabletop.
 */
export function buildContextualFairyGreeting(
  target: ContextualHoverTarget | null | undefined
): string | null {
  if (!target) return null;

  switch (target.kind) {
    case 'sheet':
      return "That's Stephen's character sheet — click to read his profile!";
    case 'chest':
      return 'Peek inside the chest for planned certification slots.';
    case 'book':
      return "Stephen's CV Book! Flip through pages or grab a PDF.";
    case 'dice':
      return 'Feeling lucky? Give the polyhedral dice a roll!';
    case 'piece': {
      const name = target.repo?.name?.trim();
      if (!name) return 'Click a miniature to inspect its 3D quest card!';
      const hasLive = Boolean(target.repo?.homepage && /^https?:\/\//i.test(target.repo.homepage));
      return hasLive
        ? `Ooh, ${name} has a live site! Click to view its card.`
        : `Click ${name} to inspect its 3D quest card!`;
    }
    default:
      return null;
  }
}
