import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_NORM_SPOTS,
  computeMapMetrics,
  sampleRiver,
  sampleSteps,
} from './tabletopProps';

test('computeMapMetrics expands baseline map and scales smoothly for larger repo counts', () => {
  const m6 = computeMapMetrics(6);
  const m8 = computeMapMetrics(8);
  const m12 = computeMapMetrics(12);
  const m16 = computeMapMetrics(16);

  // Expanded significantly over previous 11.0 x 8.4 footprint
  assert.ok(m6.width >= 14.5, `expected width >= 14.5, got ${m6.width}`);
  assert.ok(m6.depth >= 10.5, `expected depth >= 10.5, got ${m6.depth}`);
  assert.equal(m6.width, m8.width, 'stays roomy and stable for 6..8 repos');
  assert.ok(m12.width > m8.width, 'scales wider for 12 repos');
  assert.ok(m16.width > m12.width, 'scales wider for 16 repos');
  assert.ok(m16.scale <= 1.45, 'caps scale cleanly so props stay reachable');
});

test('table props sit inside table bounds and outside basin border', () => {
  for (const count of [6, 10, 16]) {
    const m = computeMapMetrics(count);
    const tableCenterX = m.centerX - 0.6;
    const tableMinX = tableCenterX - m.tableW / 2;
    const tableMaxX = tableCenterX + m.tableW / 2;
    const tableMinZ = 0.2 - m.tableD / 2;
    const tableMaxZ = 0.2 + m.tableD / 2;
    const basinMinX = m.centerX - m.width / 2 - 0.52;
    const basinMaxX = m.centerX + m.width / 2 + 0.52;

    assert.ok(m.sheetX < basinMinX - 1.5, 'sheet easel clears basin west edge');
    assert.ok(m.chestX < basinMinX - 1.0, 'chest clears basin west edge');
    assert.ok(m.diceX > basinMaxX + 1.0, 'dice tray clears basin east edge');
    assert.ok(m.bookX > basinMaxX + 1.2, 'cv book clears basin east edge');

    assert.ok(m.sheetX - 1.8 > tableMinX, 'sheet stays on table');
    assert.ok(m.chestX - 1.0 > tableMinX, 'chest stays on table');
    assert.ok(m.bookX + 1.4 < tableMaxX, 'book stays on table');
    assert.ok(m.diceX + 1.4 < tableMaxX, 'dice stays on table');
    assert.ok(m.chestZ + 0.9 < tableMaxZ, 'chest stays within table south edge');
    assert.ok(m.bookZ - 1.5 > tableMinZ, 'book stays within table north edge');
  }
});

test('all default miniature spots stay on dry land, clear of river and citadel, and spaced cleanly', () => {
  const m = computeMapMetrics(6);
  const worldSpots = DEFAULT_NORM_SPOTS.map(([nx, nz]) => ({
    nx,
    nz,
    x: m.centerX + nx * m.width,
    z: m.centerZ + nz * m.depth,
  }));

  for (let i = 0; i < worldSpots.length; i++) {
    const s = worldSpots[i];
    const steps = sampleSteps(s.nx, s.nz);
    const river = sampleRiver(s.nx, s.nz);
    assert.ok(steps >= 3, `spot ${i + 1} (${s.nx}, ${s.nz}) should be on dry land (steps=${steps})`);
    assert.ok(river < 0.35, `spot ${i + 1} (${s.nx}, ${s.nz}) should be clear of river (river=${river.toFixed(2)})`);

    // Must be clear of central citadel keep walls
    const inKeep = Math.abs(s.nx - 0.01) < 0.095 && Math.abs(s.nz + 0.02) < 0.1;
    assert.equal(inKeep, false, `spot ${i + 1} (${s.nx}, ${s.nz}) overlaps citadel keep`);
  }

  let minDist = Infinity;
  let pair = [-1, -1];
  for (let i = 0; i < worldSpots.length; i++) {
    for (let j = i + 1; j < worldSpots.length; j++) {
      const d = Math.hypot(worldSpots[i].x - worldSpots[j].x, worldSpots[i].z - worldSpots[j].z);
      if (d < minDist) {
        minDist = d;
        pair = [i + 1, j + 1];
      }
    }
  }
  assert.ok(
    minDist >= 1.45,
    `closest default spot pair #${pair[0]} & #${pair[1]} is only ${minDist.toFixed(2)} units apart`
  );
});
