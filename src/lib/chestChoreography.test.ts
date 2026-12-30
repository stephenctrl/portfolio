import test from 'node:test';
import assert from 'node:assert/strict';
import { computeChestBadgeOffsets, evaluateChestCameraStage } from './chestChoreography.ts';

test('evaluateChestCameraStage starts at origin, passes overhead while opening lid, then settles inside chest', () => {
  const startPos = { x: 0, y: 8, z: 14 };
  const startTarget = { x: 0, y: 1, z: 0 };
  const abovePos = { x: -4, y: 5, z: 5 };
  const aboveTarget = { x: -4, y: 0.8, z: 3 };
  const insidePos = { x: -4, y: 2.1, z: 4.5 };
  const insideTarget = { x: -4, y: 1.05, z: 3.1 };

  const s0 = evaluateChestCameraStage(startPos, startTarget, abovePos, aboveTarget, insidePos, insideTarget, 0);
  assert.deepEqual(s0.pos, startPos);
  assert.equal(s0.lidFactor, 0);
  assert.equal(s0.badgeFloatFactor, 0);

  const sMid = evaluateChestCameraStage(startPos, startTarget, abovePos, aboveTarget, insidePos, insideTarget, 0.48);
  assert.ok(Math.abs(sMid.pos.y - abovePos.y) < 0.01);
  assert.ok(sMid.lidFactor > 0.75);
  assert.ok(sMid.glowFactor > 0.5);

  const sEnd = evaluateChestCameraStage(startPos, startTarget, abovePos, aboveTarget, insidePos, insideTarget, 1);
  assert.deepEqual(sEnd.pos, insidePos);
  assert.deepEqual(sEnd.target, insideTarget);
  assert.equal(sEnd.lidFactor, 1);
  assert.equal(sEnd.badgeFloatFactor, 1);
  assert.equal(sEnd.glowFactor, 1);
});

test('computeChestBadgeOffsets spaces gems symmetrically inside the chest', () => {
  assert.deepEqual(computeChestBadgeOffsets(0), []);
  const pair = computeChestBadgeOffsets(2);
  assert.equal(pair.length, 2);
  assert.ok(pair[0].x < 0 && pair[1].x > 0);
  assert.ok(Math.abs(pair[0].x + pair[1].x) < 1e-6);
  assert.ok(Math.abs(pair[0].yaw + pair[1].yaw) < 1e-6);
});
