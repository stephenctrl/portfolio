import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCritState,
  createRollResult,
  DIE_SIDES,
  formatRollFlavor,
  getRollGlowPalette,
  rollDieValue,
} from './dice';

test('rollDieValue stays within valid bounds for every die', () => {
  for (const [die, sides] of Object.entries(DIE_SIDES)) {
    const k = die as keyof typeof DIE_SIDES;
    assert.equal(rollDieValue(k, () => 0), 1);
    assert.equal(rollDieValue(k, () => 0.999999), sides);
  }
});

test('computeCritState only marks natural 20 and natural 1 on d20', () => {
  assert.equal(computeCritState('d20', 20), 'nat20');
  assert.equal(computeCritState('d20', 1), 'nat1');
  assert.equal(computeCritState('d20', 14), undefined);
  assert.equal(computeCritState('d6', 1), undefined);
  assert.equal(computeCritState('d12', 12), undefined);
});

test('createRollResult and formatRollFlavor handle critical rolls', () => {
  const nat20 = createRollResult(1, 'd20', 20);
  assert.equal(nat20.critical, 'nat20');
  assert.match(formatRollFlavor('d20', 20), /Natural 20/i);

  const nat1 = createRollResult(2, 'd20', 1);
  assert.equal(nat1.critical, 'nat1');
  assert.match(formatRollFlavor('d20', 1), /Natural 1/i);
});

test('getRollGlowPalette returns distinct glow accents for nat20, nat1, max, and standard rolls', () => {
  const nat20 = getRollGlowPalette('d20', 20);
  const nat1 = getRollGlowPalette('d20', 1);
  const maxD6 = getRollGlowPalette('d6', 6);
  const normal = getRollGlowPalette('d12', 5);

  assert.match(nat20.badgeText, /20|CRITICAL/i);
  assert.match(nat1.badgeText, /MISS|1/i);
  assert.notEqual(nat20.accentHex, nat1.accentHex);
  assert.notEqual(maxD6.accentHex, normal.accentHex);
  assert.notEqual(nat20.accentHex, normal.accentHex);
});
