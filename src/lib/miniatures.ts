import * as THREE from 'three';
import type { PieceArchetype, ProjectRepo } from '../types/portfolio';
import { createDetailedNameplateTexture } from './textures';
import { VoxelGrid } from './voxelBuilder';

export const ARCHETYPE_META: Record<
  PieceArchetype,
  { label: string; title: string; colorHex: string; baseTint: number }
> = {
  amethyst_knight: {
    label: 'Amethyst Knight',
    title: 'Citadel Champion',
    colorHex: '#a78bfa',
    baseTint: 0x624099,
  },
  arcane_cartographer: {
    label: 'Astral Mage',
    title: 'Star Cartographer',
    colorHex: '#67c8e0',
    baseTint: 0x2c688a,
  },
  obsidian_gargoyle: {
    label: 'Obsidian Gargoyle',
    title: 'Keep Sentinel',
    colorHex: '#94a3b8',
    baseTint: 0x454f5c,
  },
  moss_troll: {
    label: 'Verdant Guardian',
    title: 'Highland Warden',
    colorHex: '#6da667',
    baseTint: 0x39663c,
  },
  clockwork_golem: {
    label: 'Runic Automaton',
    title: 'Forge Construct',
    colorHex: '#4ec4b8',
    baseTint: 0x286b65,
  },
  crimson_wyrmling: {
    label: 'Cinder Wyrm',
    title: 'Ridge Drake',
    colorHex: '#d96b52',
    baseTint: 0x8f3327,
  },
  painter_mimic: {
    label: 'Gilded Mimic',
    title: 'Relic Trickster',
    colorHex: '#d49a48',
    baseTint: 0x8c5625,
  },
  alchemist_owl: {
    label: 'Bronze Sage',
    title: 'Pipeline Scholar',
    colorHex: '#c9a65b',
    baseTint: 0x7a5c24,
  },
  shadow_ranger: {
    label: 'Night Ranger',
    title: 'Trail Scout',
    colorHex: '#5fa881',
    baseTint: 0x2d5940,
  },
  bronze_halberdier: {
    label: 'Bastion Halberdier',
    title: 'Iron Guard',
    colorHex: '#cf9b4a',
    baseTint: 0x8c5e23,
  },
};

export function getArchetypeForRepo(repo: ProjectRepo, index: number): PieceArchetype {
  const name = repo.name.toLowerCase();
  if (name.includes('solo')) return 'amethyst_knight';
  if (name.includes('roadmap')) return 'arcane_cartographer';
  if (name.includes('hireme')) return 'obsidian_gargoyle';
  if (name.includes('biyahero')) return 'moss_troll';
  if (name.includes('dwh')) return 'clockwork_golem';
  if (name.includes('job')) return 'crimson_wyrmling';
  if (name.includes('picasso')) return 'painter_mimic';
  if (name.includes('etl')) return 'alchemist_owl';
  if (name.includes('portfolio')) return 'shadow_ranger';
  if (name.includes('ics2609')) return 'bronze_halberdier';

  const cycle: PieceArchetype[] = [
    'amethyst_knight',
    'arcane_cartographer',
    'obsidian_gargoyle',
    'moss_troll',
    'clockwork_golem',
    'crimson_wyrmling',
    'painter_mimic',
    'alchemist_owl',
    'shadow_ranger',
    'bronze_halberdier',
  ];
  return cycle[index % cycle.length];
}

// Fine voxel size for crisp realistic tabletop miniature detail (roughly 14x14x24 voxel volume)
const VOX = 0.068;

// Shared stepped pixel plinth stamped straight into every miniature's VoxelGrid!
function stampVoxelPlinth(vg: VoxelGrid, rimTint: number): void {
  const slate = 0x272320;
  const darkSlate = 0x1a1715;
  for (let x = -7; x <= 7; x++) {
    for (let z = -7; z <= 7; z++) {
      const dist = Math.abs(x) + Math.abs(z);
      if (dist <= 11 && Math.abs(x) <= 7 && Math.abs(z) <= 7) {
        const isEdge = dist >= 10 || Math.abs(x) === 7 || Math.abs(z) === 7;
        vg.set(x, 0, z, isEdge ? rimTint : darkSlate, isEdge ? 'metal' : 'matte', 0.03);
      }
      if (dist <= 9 && Math.abs(x) <= 6 && Math.abs(z) <= 6) {
        vg.set(x, 1, z, slate, 'matte', 0.05);
      }
    }
  }
}

// 1. Amethyst Knight — voxel iron paladin with violet velvet tabard, cape, greatsword & heater shield
function buildAmethystKnight(vg: VoxelGrid): void {
  const iron = 0x737882;
  const darkIron = 0x454952;
  const velvet = 0x523182;
  const velvetDark = 0x38205c;
  const brass = 0xc99c4a;
  const visorGlow = 0xffd166;
  const blade = 0xc2b2ff;

  // Armored boots & legs
  vg.fillBoxSymX(2, 2, -1, 3, 7, 1, darkIron, 'metal', 0.04);
  vg.fillBoxSymX(2, 2, 1, 3, 3, 2, iron, 'metal', 0.03); // sabatons
  vg.fillBoxSymX(2, 6, 1, 3, 7, 2, iron, 'metal', 0.03); // knee cops

  // Torso armor & royal violet tabard
  vg.fillBox(-3, 8, -2, 3, 14, 2, iron, 'metal', 0.04);
  vg.fillBox(-2, 4, 2, 2, 13, 2, velvet, 'matte', 0.05);
  vg.fillBox(-2, 4, -2, 2, 8, -2, velvetDark, 'matte', 0.04);
  vg.fillBox(-3, 9, -2, 3, 9, 2, brass, 'metal', 0.02); // belt
  vg.set(0, 9, 2, visorGlow, 'emissive'); // belt buckle jewel

  // Layered Pauldrons
  vg.fillBoxSymX(4, 12, -2, 5, 14, 2, iron, 'metal', 0.04);
  vg.fillBoxSymX(4, 14, -1, 5, 15, 1, brass, 'metal', 0.02);

  // Arms
  vg.fillBoxSymX(4, 9, -1, 5, 11, 1, darkIron, 'metal', 0.03);

  // Flowing stepped voxel cape
  for (let y = 13; y >= 3; y--) {
    const zBack = -3 - Math.floor((13 - y) / 4);
    const halfW = 3 + (y < 6 ? 1 : 0);
    vg.fillBox(-halfW, y, zBack, halfW, y, zBack, y % 2 === 0 ? velvet : velvetDark, 'matte', 0.04);
  }

  // Greathelm & crown plume
  vg.fillBox(-2, 15, -2, 2, 19, 2, iron, 'metal', 0.04);
  vg.fillBox(-1, 17, 2, 1, 17, 2, visorGlow, 'emissive'); // visor slit glow
  vg.fillBox(-2, 20, -2, 2, 20, 2, brass, 'metal', 0.02); // crown band
  vg.setSymX(2, 21, 2, brass, 'metal');
  vg.set(0, 21, 2, brass, 'metal');
  vg.setSymX(2, 21, -2, brass, 'metal');
  vg.fillBox(0, 20, -1, 0, 22, -4, velvet, 'matte', 0.04); // violet plume

  // Crested heater shield on left arm
  vg.fillBox(-6, 7, 1, -6, 12, 4, velvet, 'matte', 0.04);
  vg.fillBox(-6, 6, 2, -6, 6, 3, velvet, 'matte', 0.04);
  vg.fillBox(-7, 7, 2, -7, 12, 3, brass, 'metal', 0.02); // cross trim vertical
  vg.fillBox(-7, 9, 1, -7, 10, 4, brass, 'metal', 0.02); // cross trim horizontal

  // Raised Greatsword on right hand
  vg.fillBox(5, 8, 2, 5, 10, 2, 0x3b2618, 'matte'); // hilt
  vg.fillBox(4, 11, 2, 7, 11, 2, brass, 'metal'); // crossguard
  vg.fillBox(5, 12, 2, 6, 21, 2, blade, 'metal', 0.03); // thick steel edge
  vg.set(5, 22, 2, blade, 'emissive'); // enchanted tip glint
}

// 2. Astral Mage — layered indigo robes, crooked voxel wizard hat, cyan crystal staff
function buildArcaneCartographer(vg: VoxelGrid): void {
  const robe = 0x223b59;
  const robeDark = 0x16263a;
  const trim = 0xcfa24e;
  const wood = 0x4f3522;
  const crystal = 0x67e8f9;
  const eyes = 0x7dd3fc;

  // Stepped wide robe skirt
  vg.fillBox(-4, 2, -3, 4, 4, 3, robeDark, 'matte', 0.04);
  vg.fillBox(-3, 5, -2, 3, 9, 2, robe, 'matte', 0.04);
  vg.fillBox(-1, 2, 3, 1, 9, 3, trim, 'metal', 0.02); // front gold stole
  vg.fillBox(-3, 8, -2, 3, 8, 2, trim, 'metal', 0.02); // gold belt
  vg.fillBox(-3, 10, -2, 3, 13, 2, robe, 'matte', 0.04);
  vg.fillBox(-4, 11, -1, 4, 13, 1, robeDark, 'matte', 0.04); // draped sleeves

  // Shadowed face with glowing arcane eyes
  vg.fillBox(-2, 14, -2, 2, 17, 2, 0x181520, 'matte', 0.02);
  vg.set(-1, 15, 2, eyes, 'emissive');
  vg.set(1, 15, 2, eyes, 'emissive');

  // Broad voxel wizard hat brim & crooked spire
  vg.fillBox(-4, 18, -4, 4, 18, 4, robeDark, 'matte', 0.04);
  vg.fillBox(-3, 19, -3, 3, 19, 3, trim, 'metal', 0.02);
  vg.fillBox(-2, 20, -2, 2, 21, 2, robe, 'matte', 0.04);
  vg.fillBox(-2, 22, -3, 1, 23, 0, robe, 'matte', 0.04);
  vg.fillBox(-1, 24, -4, 0, 25, -2, robeDark, 'matte', 0.04);

  // Scroll pack on back
  vg.fillBox(-2, 8, -4, 2, 12, -3, 0xc7af80, 'matte', 0.05);
  vg.setSymX(3, 10, -3, trim, 'metal');

  // Astrolabe staff & glowing voxel crystal
  vg.fillBox(5, 2, 2, 5, 19, 2, wood, 'matte', 0.04);
  vg.fillBox(4, 19, 2, 6, 19, 2, trim, 'metal');
  vg.fillBox(4, 22, 2, 6, 22, 2, trim, 'metal');
  vg.set(4, 20, 2, trim, 'metal');
  vg.set(6, 20, 2, trim, 'metal');
  vg.set(4, 21, 2, trim, 'metal');
  vg.set(6, 21, 2, trim, 'metal');
  vg.fillBox(5, 20, 2, 5, 21, 2, crystal, 'emissive');
}

// 3. Cinder Wyrmling — sculpted winged voxel dragon with curved tail, horns & ember glow
function buildCrimsonWyrmling(vg: VoxelGrid): void {
  const scales = 0x822c23;
  const darkScales = 0x541b16;
  const belly = 0xb3784d;
  const horn = 0x2a201b;
  const ember = 0xffa630;

  // Rear haunches & claws
  vg.fillBoxSymX(2, 2, -2, 4, 4, 1, darkScales, 'matte', 0.04);
  vg.fillBoxSymX(2, 2, 2, 3, 2, 3, horn, 'matte');
  // Plump torso & armored belly plates
  vg.fillBox(-3, 4, -3, 3, 10, 2, scales, 'matte', 0.05);
  vg.fillBox(-2, 5, 3, 2, 9, 3, belly, 'matte', 0.04);
  // Spine ridge spikes
  for (let y = 5; y <= 14; y += 2) {
    vg.set(0, y, -3 + Math.floor((y - 5) / 5), horn, 'matte');
  }

  // Arched voxel dragon neck & snarling head
  vg.fillBox(-2, 11, -1, 2, 15, 2, scales, 'matte', 0.05);
  vg.fillBox(-2, 16, 0, 2, 19, 5, scales, 'matte', 0.04);
  vg.fillBox(-1, 15, 2, 1, 16, 6, darkScales, 'matte', 0.03); // snout
  vg.set(-1, 18, 3, ember, 'emissive'); // glowing eyes
  vg.set(1, 18, 3, ember, 'emissive');
  vg.setSymX(1, 16, 6, ember, 'emissive'); // nostrils

  // Swept horns
  vg.fillBoxSymX(2, 20, 0, 2, 21, -1, horn, 'matte');
  vg.fillBoxSymX(2, 22, -2, 2, 22, -3, horn, 'matte');

  // Sweeping jagged voxel bat wings
  for (let x = 4; x <= 9; x++) {
    const baseY = 9 + Math.floor((x - 4) * 1.1);
    const span = Math.max(2, 7 - Math.floor((x - 4) * 0.7));
    vg.fillBoxSymX(x, baseY - span, -2, x, baseY, -2, x === 4 || x === 9 ? horn : darkScales, 'matte', 0.04);
    vg.setSymX(x, baseY + 1, -2, horn, 'matte');
  }

  // Curled voxel tail wrapping around base
  vg.fillLine(0, 4, -4, 3, 2, -6, scales, 'matte', 0.04);
  vg.fillLine(3, 2, -6, 6, 2, -3, darkScales, 'matte', 0.04);
  vg.fillBox(6, 2, -2, 6, 3, -1, horn, 'matte');
}

// 4. Bastion Halberdier — weathered bronze plate, towering voxel halberd & shield
function buildBronzeHalberdier(vg: VoxelGrid): void {
  const bronze = 0x996d2f;
  const iron = 0x4b4f56;
  const steel = 0xc5ccd4;
  const wood = 0x4a311e;
  const plume = 0x8f2820;

  vg.fillBoxSymX(2, 2, -1, 3, 7, 1, iron, 'metal', 0.04);
  vg.fillBox(-3, 8, -2, 3, 14, 2, bronze, 'metal', 0.04);
  vg.fillBoxSymX(4, 10, -1, 5, 14, 1, bronze, 'metal', 0.04);
  vg.fillBox(-2, 15, -2, 2, 19, 2, bronze, 'metal', 0.04);
  vg.fillBox(-1, 17, 2, 1, 17, 2, 0x161412, 'matte'); // eye slit
  vg.fillBox(0, 20, -2, 0, 22, 2, plume, 'matte', 0.04); // crimson crest

  // Tall pixel halberd
  vg.fillBox(6, 2, 1, 6, 22, 1, wood, 'matte', 0.03);
  vg.fillBox(6, 23, 1, 6, 25, 1, steel, 'metal', 0.02); // spear tip
  vg.fillBox(7, 18, 1, 9, 21, 1, steel, 'metal', 0.03); // crescent axe head
  vg.set(10, 19, 1, steel, 'metal');
  vg.set(10, 20, 1, steel, 'metal');
  vg.set(5, 20, 1, steel, 'metal'); // rear hook

  // Tower shield
  vg.fillBox(-6, 4, 0, -6, 13, 3, iron, 'metal', 0.04);
  vg.fillBox(-7, 6, 1, -7, 11, 2, bronze, 'metal', 0.02);
}

// 5. Verdant Guardian / Wayfarer Troll — mossy pixel giant with glowing lantern staff
function buildMossTroll(vg: VoxelGrid): void {
  const hide = 0x3e5e3a;
  const moss = 0x5c8248;
  const leather = 0x543a24;
  const lantern = 0xffd166;
  const iron = 0x383430;

  vg.fillBoxSymX(2, 2, -1, 4, 6, 2, hide, 'matte', 0.05);
  vg.fillBox(-4, 7, -3, 4, 14, 3, hide, 'matte', 0.05);
  vg.fillBox(-4, 13, -3, 4, 14, 2, moss, 'matte', 0.06); // mossy shoulders
  vg.fillBox(-2, 15, -1, 2, 19, 3, hide, 'matte', 0.05);
  vg.set(-1, 17, 3, lantern, 'emissive');
  vg.set(1, 17, 3, lantern, 'emissive');

  // Heavy traveler pack
  vg.fillBox(-3, 7, -5, 3, 14, -4, leather, 'matte', 0.05);
  vg.fillBox(-2, 15, -5, 2, 15, -4, 0x99805a, 'matte', 0.04); // bedroll

  // Crooked wooden lantern staff
  vg.fillBox(6, 2, 2, 6, 17, 2, leather, 'matte', 0.04);
  vg.fillBox(6, 17, 2, 6, 17, 4, iron, 'metal');
  vg.fillBox(6, 14, 4, 6, 16, 4, lantern, 'emissive');
  vg.set(6, 13, 4, iron, 'metal');
}

// 6. Obsidian Gargoyle — crouched gothic pixel stone beast
function buildObsidianGargoyle(vg: VoxelGrid): void {
  const stone = 0x424750;
  const darkStone = 0x262930;
  const eyes = 0xf5c451;

  // Stepped gothic perch block
  vg.fillBox(-4, 2, -4, 4, 4, 4, darkStone, 'matte', 0.05);
  vg.fillBox(-3, 5, -3, 3, 5, 3, stone, 'matte', 0.04);

  // Crouched stone body & claws
  vg.fillBoxSymX(2, 6, 0, 3, 8, 3, stone, 'matte', 0.04);
  vg.fillBox(-3, 7, -2, 3, 12, 2, stone, 'matte', 0.05);
  vg.fillBox(-2, 13, 0, 2, 16, 4, stone, 'matte', 0.05);
  vg.set(-1, 15, 4, eyes, 'emissive');
  vg.set(1, 15, 4, eyes, 'emissive');

  // Swept stone horns
  vg.fillBoxSymX(2, 17, 1, 2, 19, 0, darkStone, 'matte');
  vg.setSymX(3, 20, -1, darkStone, 'matte');

  // Jagged stone wings
  for (let x = 4; x <= 8; x++) {
    const h = 11 + Math.floor((x - 4) * 1.4);
    vg.fillBoxSymX(x, Math.max(7, h - 6), -2, x, h, -2, darkStone, 'matte', 0.04);
    vg.setSymX(x, h + 1, -2, stone, 'matte');
  }
}

// 7. Runic Automaton — slate & brass construct with teal reactor core
function buildClockworkGolem(vg: VoxelGrid): void {
  const slate = 0x3f5e5c;
  const brass = 0xc29342;
  const core = 0x5de6d6;

  vg.fillBoxSymX(2, 2, -2, 4, 7, 2, slate, 'metal', 0.04);
  vg.fillBox(-4, 8, -3, 4, 15, 3, slate, 'metal', 0.04);
  vg.fillBox(-2, 10, 3, 2, 13, 3, brass, 'metal', 0.02); // chest frame
  vg.fillBox(-1, 11, 3, 1, 12, 3, core, 'emissive'); // glowing teal core

  // Heavy gauntlets
  vg.fillBoxSymX(5, 6, -1, 7, 13, 2, brass, 'metal', 0.04);
  // Head & glowing eye bar
  vg.fillBox(-2, 16, -2, 2, 19, 2, slate, 'metal', 0.04);
  vg.fillBox(-1, 17, 2, 1, 17, 2, core, 'emissive');
  // Twin smokestacks
  vg.fillBoxSymX(3, 16, -2, 3, 20, -2, brass, 'metal', 0.03);
}

// 8. Gilded Relic Mimic — voxel treasure chest with teeth, tongue & cyan brush
function buildPainterMimic(vg: VoxelGrid): void {
  const wood = 0x633c22;
  const brass = 0xcfa046;
  const teeth = 0xede0c2;
  const tongue = 0xa82e3f;
  const paint = 0x4fc3d9;

  vg.fillBox(-5, 2, -4, 5, 7, 3, wood, 'matte', 0.05);
  vg.fillBox(-5, 2, -4, -5, 7, 3, brass, 'metal');
  vg.fillBox(5, 2, -4, 5, 7, 3, brass, 'metal');
  vg.fillBox(-5, 7, -4, 5, 7, 3, brass, 'metal');

  // Open pitched lid angled back
  for (let y = 8; y <= 14; y++) {
    const zBack = -4 - Math.floor((y - 8) / 3);
    vg.fillBox(-5, y, zBack, 5, y, zBack + 2, y === 14 ? brass : wood, 'matte', 0.04);
  }
  // Sharp ivory pixel teeth
  for (let x = -4; x <= 4; x += 2) {
    vg.set(x, 8, 3, teeth, 'matte');
    vg.set(x, 9, -2, teeth, 'matte');
  }
  // Lolling crimson tongue
  vg.fillLine(0, 7, 3, 2, 4, 6, tongue, 'matte', 0.04);
  vg.fillLine(0, 7, 2, 1, 4, 5, tongue, 'matte', 0.04);

  // Stolen arcane paintbrush poking out
  vg.fillLine(4, 7, -1, 7, 17, 1, wood, 'matte');
  vg.fillBox(7, 17, 1, 8, 19, 2, paint, 'emissive');
}

// 9. Bronze Alchemist Owl — voxel scholar owl with monocle & glowing potion flask
function buildAlchemistOwl(vg: VoxelGrid): void {
  const plumage = 0x5f4733;
  const belly = 0xc7b189;
  const brass = 0xcfa046;
  const vial = 0x4bd4b0;

  vg.fillBox(-4, 2, -3, 4, 11, 3, plumage, 'matte', 0.05);
  vg.fillBox(-2, 3, 3, 2, 10, 3, belly, 'matte', 0.04);
  vg.fillBox(-5, 4, -2, -5, 10, 2, plumage, 'matte', 0.04);
  vg.fillBox(5, 4, -2, 5, 10, 2, plumage, 'matte', 0.04);
  vg.fillBox(-3, 12, -3, 3, 17, 3, plumage, 'matte', 0.05);
  vg.setSymX(3, 18, 0, plumage, 'matte'); // ear tufts
  vg.set(0, 14, 4, brass, 'metal'); // beak
  vg.set(-2, 15, 3, 0xffd166, 'emissive');
  vg.fillBox(1, 14, 3, 3, 16, 3, brass, 'metal'); // monocle ring
  vg.set(2, 15, 3, 0x7dd3fc, 'emissive');

  // Glowing emerald vial held under wing
  vg.fillBox(-5, 5, 3, -4, 7, 4, vial, 'emissive');
  vg.set(-4, 8, 3, 0x8a6d4b, 'matte'); // cork
}

// 10. Night Shadow Ranger — hooded voxel scout with flowing cloak & twin steel daggers
function buildShadowRanger(vg: VoxelGrid): void {
  const cloak = 0x264232;
  const cloakDark = 0x192b21;
  const leather = 0x422e20;
  const steel = 0xc5d0db;

  vg.fillBoxSymX(2, 2, -1, 3, 7, 1, leather, 'matte', 0.04);
  vg.fillBox(-3, 8, -2, 3, 13, 2, leather, 'matte', 0.04);
  vg.fillBox(-3, 10, -2, 3, 13, 2, cloak, 'matte', 0.04);
  // Swept hood
  vg.fillBox(-3, 14, -3, 3, 19, 2, cloak, 'matte', 0.04);
  vg.fillBox(-2, 15, -2, 2, 18, 2, 0x111214, 'matte'); // shadowed face
  vg.set(-1, 16, 2, 0x86efac, 'emissive');
  vg.set(1, 16, 2, 0x86efac, 'emissive');
  vg.fillBox(-1, 19, -4, 1, 20, -3, cloakDark, 'matte'); // hood tail

  // Cloak cape behind
  for (let y = 13; y >= 3; y--) {
    vg.fillBox(-3, y, -3 - Math.floor((13 - y) / 4), 3, y, -3 - Math.floor((13 - y) / 4), cloakDark, 'matte', 0.04);
  }

  // Dual steel daggers
  vg.fillLine(-5, 9, 2, -7, 13, 4, steel, 'metal');
  vg.fillLine(5, 9, 2, 7, 13, 4, steel, 'metal');

  // Arrow quiver on back
  vg.fillBox(-2, 10, -4, -1, 15, -4, leather, 'matte');
  vg.set(-2, 16, -4, 0xd9d2c5, 'matte'); // fletching
}

export interface BuiltMiniature {
  group: THREE.Group;
  hitBox: THREE.Mesh;
  archetype: PieceArchetype;
  baseRing: THREE.Mesh;
  nameplate: THREE.Sprite;
}

export function createMiniaturePiece(
  repo: ProjectRepo,
  index: number
): BuiltMiniature {
  const archetype = getArchetypeForRepo(repo, index);
  const meta = ARCHETYPE_META[archetype];

  const group = new THREE.Group();
  group.name = `piece_${repo.name}`;

  const vg = new VoxelGrid();
  stampVoxelPlinth(vg, meta.baseTint);

  switch (archetype) {
    case 'amethyst_knight':
      buildAmethystKnight(vg);
      break;
    case 'arcane_cartographer':
      buildArcaneCartographer(vg);
      break;
    case 'crimson_wyrmling':
      buildCrimsonWyrmling(vg);
      break;
    case 'bronze_halberdier':
      buildBronzeHalberdier(vg);
      break;
    case 'moss_troll':
      buildMossTroll(vg);
      break;
    case 'obsidian_gargoyle':
      buildObsidianGargoyle(vg);
      break;
    case 'clockwork_golem':
      buildClockworkGolem(vg);
      break;
    case 'painter_mimic':
      buildPainterMimic(vg);
      break;
    case 'alchemist_owl':
      buildAlchemistOwl(vg);
      break;
    case 'shadow_ranger':
    default:
      buildShadowRanger(vg);
      break;
  }

  const voxelModel = vg.buildGroup({
    voxelSize: VOX,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    castShadow: true,
    receiveShadow: true,
    useSharedMaterials: true,
  });
  group.add(voxelModel);

  // Elevated camera-facing nameplate sprite floating clearly above head & trees!
  const modelBounds = new THREE.Box3().setFromObject(voxelModel);
  const topY = Number.isFinite(modelBounds.max.y) ? modelBounds.max.y : 1.5;
  const isLive = Boolean(repo.homepage && /^https?:\/\//i.test(repo.homepage));
  const nameplateTex = createDetailedNameplateTexture(repo.name, meta.colorHex, isLive);
  const nameplateMat = new THREE.SpriteMaterial({
    map: nameplateTex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const nameplate = new THREE.Sprite(nameplateMat);
  nameplate.position.set(0, topY + 0.34, 0);
  nameplate.scale.set(1.26, 0.25, 1);
  nameplate.renderOrder = 14;
  group.add(nameplate);

  // Square pixelated selection frame (NO smooth circle!)
  const ringShape = new THREE.Shape();
  ringShape.moveTo(-0.62, -0.62);
  ringShape.lineTo(0.62, -0.62);
  ringShape.lineTo(0.62, 0.62);
  ringShape.lineTo(-0.62, 0.62);
  ringShape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-0.53, -0.53);
  hole.lineTo(-0.53, 0.53);
  hole.lineTo(0.53, 0.53);
  hole.lineTo(0.53, -0.53);
  hole.closePath();
  ringShape.holes.push(hole);

  const baseRing = new THREE.Mesh(
    new THREE.ShapeGeometry(ringShape),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.02;
  group.add(baseRing);

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, Math.max(1.85, topY + 0.25), 1.18),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = Math.max(0.92, topY * 0.5);
  hitBox.layers.set(1);
  hitBox.userData = { type: 'piece', repoName: repo.name };
  group.add(hitBox);

  return { group, hitBox, archetype, baseRing, nameplate };
}
