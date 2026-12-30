export type PieceArchetype =
  | 'amethyst_knight'
  | 'arcane_cartographer'
  | 'crimson_wyrmling'
  | 'bronze_halberdier'
  | 'moss_troll'
  | 'obsidian_gargoyle'
  | 'clockwork_golem'
  | 'painter_mimic'
  | 'alchemist_owl'
  | 'shadow_ranger';

export interface ProjectRepo {
  name: string;
  description: string | null;
  url: string;
  homepage?: string | null;
  created_at: string;
  updated_at?: string;
  language: string | null;
  topics?: string[];
  stars?: number;
  forks?: number;
  watchers?: number;
  open_issues?: number;
  default_branch?: string;
  license?: string | null;
  size_kb?: number;
  archived?: boolean;
  preview_image?: string | null;
  preview_source?: 'repo_file' | 'homepage_og' | 'live_capture' | 'github_og' | 'none';
}

export interface VectorCoord {
  x: number;
  z: number;
}

export interface ScreenOrigin {
  x: number;
  y: number;
}

export interface ProfileLink {
  label: string;
  value: string;
  href: string;
}

export interface ExperienceItem {
  period: string;
  role: string;
  org: string;
  summary: string;
}

export interface SkillGroup {
  category: string;
  items: string[];
}

export interface ProfileData {
  name: string;
  fullName: string;
  monogram: string;
  title: string;
  classLabel: string;
  location: string;
  availability: string;
  bio: string;
  focus: string;
  skillGroups: SkillGroup[];
  experience: ExperienceItem[];
  contact: ProfileLink[];
}

export type CameraPreset = 'board' | 'sheet' | 'chest' | 'dice' | 'book';

export type DieType = 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20';

export interface DiceRollResult {
  id: number;
  die: DieType;
  value: number;
  timestamp: string;
  critical?: 'nat20' | 'nat1';
}

export type BadgeShape = 'shield' | 'star' | 'gem' | 'seal' | 'compass';

export interface CertificationBadge {
  id: string;
  title: string;
  issuer: string;
  date: string;
  status: 'verified' | 'in_progress' | 'planned';
  shape: BadgeShape;
  primaryColor: string;
  accentColor: string;
  summary: string;
  skills: string[];
  credentialUrl?: string | null;
}
