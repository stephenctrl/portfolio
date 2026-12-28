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
