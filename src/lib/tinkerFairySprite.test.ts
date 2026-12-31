import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTinkerLayers,
  buildTinkerPortraitData,
  buildTinkerSprite,
  evaluateTinkerFlightPath,
  TINKER_PALETTE,
  TINKER_SPRITE_HEIGHT,
  TINKER_SPRITE_WIDTH,
} from './tinkerFairySprite';

test('buildTinkerSprite produces bounded high-definition pixel rects across all wing frames', () => {
  const up = buildTinkerSprite('up');
  const mid = buildTinkerSprite('mid');
  const down = buildTinkerSprite('down');

  for (const frame of [up, mid, down]) {
    assert.equal(frame.width, TINKER_SPRITE_WIDTH);
    assert.equal(frame.height, TINKER_SPRITE_HEIGHT);
    assert.ok(frame.rects.length > 140, `expected rich pixel definition, got ${frame.rects.length} rects`);
    for (const r of frame.rects) {
      assert.ok(r.x >= 0 && r.x + r.w <= frame.width, `rect x out of bounds: ${JSON.stringify(r)}`);
      assert.ok(r.y >= 0 && r.y + r.h <= frame.height, `rect y out of bounds: ${JSON.stringify(r)}`);
      assert.ok(r.w >= 1 && r.h >= 1);
    }
  }

  // Ensure wing flap animation actually shifts the silhouette
  const upSig = JSON.stringify(up.rects.filter((r) => r.fill === TINKER_PALETTE.wingMain));
  const downSig = JSON.stringify(down.rects.filter((r) => r.fill === TINKER_PALETTE.wingMain));
  assert.notEqual(upSig, downSig, 'wing flap frames must render distinct gossamer wing positions');
});

test('buildTinkerSprite includes Tinker Bell hallmark palette (emerald leaf dress, golden hair, white pom-poms, star wand)', () => {
  const sprite = buildTinkerSprite('mid', { blink: false, includeSparkles: false });
  const fills = new Set(sprite.rects.map((r) => r.fill));

  assert.ok(fills.has(TINKER_PALETTE.dress), 'must include emerald leaf dress');
  assert.ok(fills.has(TINKER_PALETTE.hair), 'must include sunlit blonde hair');
  assert.ok(fills.has(TINKER_PALETTE.pom), 'must include white fluffy slipper pom-poms');
  assert.ok(fills.has(TINKER_PALETTE.wandGold), 'must include golden fairy wand star');
  assert.ok(fills.has(TINKER_PALETTE.wingRim), 'must include translucent cyan fairy wings');
  assert.ok(fills.has(TINKER_PALETTE.outline), 'must include selective espresso body outline');
});

test('buildTinkerPortraitData returns a compact cropped head portrait inside valid bounds', () => {
  const portrait = buildTinkerPortraitData();
  assert.equal(portrait.width, 18);
  assert.equal(portrait.height, 18);
  assert.ok(portrait.rects.length > 40, 'portrait crop should retain rich head/face/bun pixels');
  for (const r of portrait.rects) {
    assert.ok(r.x >= 0 && r.x + r.w <= portrait.width);
    assert.ok(r.y >= 0 && r.y + r.h <= portrait.height);
  }
});

test('buildTinkerLayers separates semi-3D wings, part-shaded depth shells, sculpted relief, body, and glowing wand star', () => {
  const layers = buildTinkerLayers();
  assert.ok(layers.leftWing.length > 0, 'left wing plane must be populated');
  assert.ok(layers.rightWing.length > 0, 'right wing plane must be populated');
  assert.ok(layers.bodyBackDepth.length > 40, 'back depth shell must be populated');
  assert.ok(layers.bodyDepth.length > 40, 'mid depth shell must be populated');
  assert.ok(layers.bodyFront.length > 100, 'front body plane must keep full pixel detail');
  assert.ok(layers.bodyReliefFront.length > 15, 'sculpted front relief layer must be populated');
  assert.ok(layers.wandStarFront.length > 0, 'forward wand star layer must be populated');

  // Verify semantic part-matched colors instead of a single flat silhouette color
  const depthColors = new Set(layers.bodyDepth.map((r) => r.fill));
  assert.ok(depthColors.size >= 6, `expected rich part-matched depth colors, got ${depthColors.size}`);
});

test('evaluateTinkerFlightPath glides across top-right corner safely, banks in 3D, faces user when clicked/hovered, and respects reduced motion', () => {
  const a = evaluateTinkerFlightPath(0.2, 'idle', false, false);
  const b = evaluateTinkerFlightPath(2.4, 'idle', false, false);

  assert.notEqual(a.x, b.x, 'fairy glides horizontally across top-right corner when idle');
  assert.notEqual(a.y, b.y, 'fairy floats vertically in figure-8 when idle');
  assert.notEqual(a.wingAngleDeg, b.wingAngleDeg, '3D wings oscillate continuously');
  assert.ok(a.sparkles.length === 4, 'renders 4 orbiting 3D sparkle specks');

  // Open & hover smoothly face straight at the user
  const openPose = evaluateTinkerFlightPath(1.7, 'open', false, false);
  const hoverPose = evaluateTinkerFlightPath(3.2, 'hover', false, false);
  assert.equal(openPose.rotateY, 0, 'open fairy must face straight forward at user');
  assert.equal(openPose.rotateX, 0, 'open fairy pitch should level out');
  assert.equal(openPose.rotateZ, 0, 'open fairy roll should level out');
  assert.equal(hoverPose.rotateY, 0, 'hovered fairy must turn to face user');

  // Mobile patrol envelope stays compact beside header scroll
  const m = evaluateTinkerFlightPath(1.1, 'idle', true, false);
  assert.ok(Math.abs(m.x) <= 20, `mobile horizontal patrol must stay tight, got ${m.x}`);
  assert.ok(Math.abs(m.y) <= 12, `mobile vertical patrol must stay tight, got ${m.y}`);

  // Reduced motion holds a crisp angled semi-3D resting pose still (and faces user when open)
  const r1 = evaluateTinkerFlightPath(0.5, 'idle', false, true);
  const r2 = evaluateTinkerFlightPath(7.8, 'idle', false, true);
  assert.deepEqual(r1, r2);
  assert.notEqual(r1.rotateY, 0, 'resting reduced-motion pose still displays semi-3D depth');
  assert.equal(evaluateTinkerFlightPath(0.5, 'open', false, true).rotateY, 0);
});
