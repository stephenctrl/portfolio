export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface ChestStageResult {
  pos: Vec3Tuple;
  target: Vec3Tuple;
  lidFactor: number;
  badgeFloatFactor: number;
  glowFactor: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Evaluates a two-stage cinematic glide into the treasure chest:
 *   Stage 1 (t in 0..0.48): Rise to an overhead view looking down while the lid swings open.
 *   Stage 2 (t in 0.48..1.0): Descend forward right over/inside the open chest rim to frame
 *                             the floating gems/badges hovering above the velvet interior.
 */
export function evaluateChestCameraStage(
  startPos: Vec3Tuple,
  startTarget: Vec3Tuple,
  abovePos: Vec3Tuple,
  aboveTarget: Vec3Tuple,
  insidePos: Vec3Tuple,
  insideTarget: Vec3Tuple,
  rawT: number
): ChestStageResult {
  const t = clamp01(rawT);
  const split = 0.48;

  if (t <= split) {
    const u = easeInOutCubic(t / split);
    return {
      pos: {
        x: lerp(startPos.x, abovePos.x, u),
        y: lerp(startPos.y, abovePos.y, u),
        z: lerp(startPos.z, abovePos.z, u),
      },
      target: {
        x: lerp(startTarget.x, aboveTarget.x, u),
        y: lerp(startTarget.y, aboveTarget.y, u),
        z: lerp(startTarget.z, aboveTarget.z, u),
      },
      lidFactor: smoothstep(0.1, 0.56, t),
      badgeFloatFactor: smoothstep(0.32, 0.92, t),
      glowFactor: smoothstep(0.12, 0.72, t),
    };
  }

  const u = easeOutCubic((t - split) / (1 - split));
  return {
    pos: {
      x: lerp(abovePos.x, insidePos.x, u),
      y: lerp(abovePos.y, insidePos.y, u),
      z: lerp(abovePos.z, insidePos.z, u),
    },
    target: {
      x: lerp(aboveTarget.x, insideTarget.x, u),
      y: lerp(aboveTarget.y, insideTarget.y, u),
      z: lerp(aboveTarget.z, insideTarget.z, u),
    },
    lidFactor: smoothstep(0.1, 0.56, t),
    badgeFloatFactor: smoothstep(0.32, 0.92, t),
    glowFactor: smoothstep(0.12, 0.72, t),
  };
}

/**
 * Computes evenly spaced arc offsets inside the chest interior for floating badge gems.
 */
export function computeChestBadgeOffsets(count: number): Array<{ x: number; y: number; z: number; yaw: number }> {
  if (count <= 0) return [];
  if (count === 1) return [{ x: 0, y: 0.08, z: 0.06, yaw: 0 }];
  const span = count === 2 ? 1.04 : Math.min(1.56, (count - 1) * 0.72);
  return Array.from({ length: count }, (_, i) => {
    const frac = i / (count - 1) - 0.5;
    return {
      x: frac * span,
      y: (0.5 - Math.abs(frac)) * 0.14,
      z: Math.abs(frac) * 0.12,
      yaw: -frac * 0.28,
    };
  });
}
