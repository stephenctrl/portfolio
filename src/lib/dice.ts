import type { DiceRollResult, DieType } from '../types/portfolio';

export const DIE_SIDES: Record<DieType, number> = {
  d4: 4,
  d6: 6,
  d8: 8,
  d10: 10,
  d12: 12,
  d20: 20,
};

export const DIE_LIST: DieType[] = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];

export function computeCritState(
  die: DieType,
  value: number
): 'nat20' | 'nat1' | undefined {
  if (die === 'd20' && value === 20) return 'nat20';
  if (die === 'd20' && value === 1) return 'nat1';
  return undefined;
}

export function rollDieValue(die: DieType, rng: () => number = Math.random): number {
  const sides = DIE_SIDES[die];
  const raw = Math.floor(rng() * sides) + 1;
  return Math.min(sides, Math.max(1, raw));
}

export function createRollResult(
  id: number,
  die: DieType,
  value: number = rollDieValue(die)
): DiceRollResult {
  return {
    id,
    die,
    value,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    critical: computeCritState(die, value),
  };
}

export function formatRollFlavor(die: DieType, value: number): string {
  const sides = DIE_SIDES[die];
  if (die === 'd20' && value === 20) return 'Natural 20! Critical success across the tavern.';
  if (die === 'd20' && value === 1) return 'Natural 1! The dice gods demand a reroll.';
  if (value === sides) return `Maximum roll on ${die.toUpperCase()}!`;
  if (value >= Math.ceil(sides * 0.75)) return 'A strong cast — fortune favors this quest.';
  if (value <= Math.floor(sides * 0.25)) return 'A humble roll — tread carefully.';
  return 'A steady roll across the oak table.';
}

export interface RollGlowPalette {
  lightHex: number;
  ringHex: number;
  bodyHex: number;
  accentHex: string;
  badgeText: string;
}

export function getRollGlowPalette(die: DieType, value: number): RollGlowPalette {
  const sides = DIE_SIDES[die];
  if (die === 'd20' && value === 20) {
    return {
      lightHex: 0xffd15c,
      ringHex: 0xffe484,
      bodyHex: 0xd99b26,
      accentHex: '#ffe484',
      badgeText: 'CRITICAL 20',
    };
  }
  if (die === 'd20' && value === 1) {
    return {
      lightHex: 0xff4d42,
      ringHex: 0xff6b5e,
      bodyHex: 0x991f1a,
      accentHex: '#ff8a80',
      badgeText: 'CRITICAL MISS',
    };
  }
  if (value === sides) {
    return {
      lightHex: 0x56f0b2,
      ringHex: 0x7efcd0,
      bodyHex: 0x1b7a58,
      accentHex: '#7efcd0',
      badgeText: `MAX ${die.toUpperCase()}`,
    };
  }
  return {
    lightHex: 0x67d8f5,
    ringHex: 0x99e9fc,
    bodyHex: 0x2c4b85,
    accentHex: '#ffe08a',
    badgeText: `${die.toUpperCase()} ROLLED`,
  };
}

