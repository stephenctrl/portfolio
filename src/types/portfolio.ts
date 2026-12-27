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
}

export interface VectorCoord {
  x: number;
  z: number;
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

export type CameraPreset = 'board' | 'sheet' | 'overview';
