export type FairyWingFrame = 'up' | 'mid' | 'down';

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
}

export interface TinkerSpriteData {
  width: number;
  height: number;
  rects: PixelRect[];
}

export const TINKER_SPRITE_WIDTH = 44;
export const TINKER_SPRITE_HEIGHT = 48;

// Warm storybook RPG pixel palette (espresso outlines, sunlit blonde hair, emerald leaf dress, sky-cyan gossamer wings)
export const TINKER_PALETTE = {
  outline: '#2b180c',
  hairHi: '#fff3a8',
  hair: '#f7cf47',
  hairMid: '#e0a526',
  hairShade: '#b37317',
  ribbon: '#2f8c44',
  ribbonHi: '#7ee05a',
  skinHi: '#ffe8d1',
  skin: '#f7cba1',
  skinShade: '#dc9f72',
  blush: '#f28fa3',
  eyeDark: '#173628',
  eyeIris: '#2da868',
  eyeWhite: '#ffffff',
  mouth: '#a34636',
  dressHi: '#b4f056',
  dress: '#4bbf46',
  dressMid: '#2b8a36',
  dressShade: '#195c24',
  shoe: '#2d8c37',
  shoeShade: '#195c24',
  pom: '#fffdf2',
  pomShade: '#ded1b4',
  wandWood: '#7a4722',
  wandGold: '#ffd54d',
  wandCore: '#fff9cc',
  wingRim: 'rgba(130, 224, 255, 0.88)',
  wingMain: 'rgba(194, 244, 255, 0.72)',
  wingHi: 'rgba(240, 253, 255, 0.86)',
  wingVein: 'rgba(72, 186, 232, 0.62)',
  sparkGold: '#ffe47a',
  sparkWhite: '#fffbe0',
  sparkCyan: '#b8f4ff',
} as const;

type LayerGrid = (string | null)[];

function makeGrid(w: number, h: number): LayerGrid {
  return new Array<string | null>(w * h).fill(null);
}

function setPx(grid: LayerGrid, w: number, h: number, x: number, y: number, color: string | null) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
  grid[iy * w + ix] = color;
}

function getPx(grid: LayerGrid, w: number, h: number, x: number, y: number): string | null {
  if (x < 0 || x >= w || y < 0 || y >= h) return null;
  return grid[y * w + x];
}

function fillEllipse(
  grid: LayerGrid,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  colorFn: (x: number, y: number, nx: number, ny: number) => string | null
) {
  const minX = Math.floor(cx - rx - 1);
  const maxX = Math.ceil(cx + rx + 1);
  const minY = Math.floor(cy - ry - 1);
  const maxY = Math.ceil(cy + ry + 1);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1.0) {
        const c = colorFn(x, y, nx, ny);
        if (c) setPx(grid, w, h, x, y, c);
      }
    }
  }
}

function drawLine(
  grid: LayerGrid,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string
) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    setPx(grid, w, h, ix0, iy0, color);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function fillWingLobe(
  wingGrid: LayerGrid,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angleRad: number
) {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const bound = Math.ceil(Math.max(rx, ry) + 2);
  for (let y = Math.floor(cy - bound); y <= Math.ceil(cy + bound); y++) {
    for (let x = Math.floor(cx - bound); x <= Math.ceil(cx + bound); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const lx = (dx * cos + dy * sin) / rx;
      const ly = (-dx * sin + dy * cos) / ry;
      const d2 = lx * lx + ly * ly;
      if (d2 <= 1.0) {
        let color: string = TINKER_PALETTE.wingMain;
        if (d2 > 0.72) {
          color = TINKER_PALETTE.wingRim;
        } else if (ly < -0.18 && lx > -0.2) {
          color = TINKER_PALETTE.wingHi;
        } else if (Math.abs(ly - 0.12) < 0.16 && lx > -0.6 && lx < 0.65) {
          color = TINKER_PALETTE.wingVein;
        }
        setPx(wingGrid, w, h, x, y, color);
      }
    }
  }
}

function mergeHorizontalRuns(grid: LayerGrid, w: number, h: number): PixelRect[] {
  const rects: PixelRect[] = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const color = getPx(grid, w, h, x, y);
      if (!color) {
        x++;
        continue;
      }
      let span = 1;
      while (x + span < w && getPx(grid, w, h, x + span, y) === color) {
        span++;
      }
      rects.push({ x, y, w: span, h: 1, fill: color });
      x += span;
    }
  }
  return rects;
}

/**
 * Generates a crisp, high-definition 44×48 pixel Tinker Bell fairy sprite
 * with selective espresso outlines on the solid body, gossamer cyan wings,
 * emerald leaf dress, golden bun & bangs, rosy face, star wand, and fluffy pom-poms.
 */
export function buildTinkerSprite(
  wingFrame: FairyWingFrame = 'mid',
  options?: { blink?: boolean; sparkleStep?: number; includeSparkles?: boolean }
): InternalSpriteResult {
  const w = TINKER_SPRITE_WIDTH;
  const h = TINKER_SPRITE_HEIGHT;
  const blink = options?.blink ?? false;
  const sparkleStep = options?.sparkleStep ?? 0;
  const includeSparkles = options?.includeSparkles ?? true;

  const wingGrid = makeGrid(w, h);
  const bodyGrid = makeGrid(w, h);

  // --- 1. Gossamer Translucent Double Fairy Wings (3 distinct flap angles!) ---
  if (wingFrame === 'up') {
    // Swept high & bright for upward beat
    fillWingLobe(wingGrid, w, h, 31.5, 13.5, 8.8, 4.4, -0.78);
    fillWingLobe(wingGrid, w, h, 31.0, 22.8, 6.4, 3.0, -0.18);
    fillWingLobe(wingGrid, w, h, 14.2, 14.0, 4.6, 2.7, 0.72);
    fillWingLobe(wingGrid, w, h, 13.5, 22.2, 3.8, 2.1, 0.25);
  } else if (wingFrame === 'down') {
    // Tucked lower & sleeker for downward beat
    fillWingLobe(wingGrid, w, h, 32.0, 19.5, 8.0, 3.6, -0.16);
    fillWingLobe(wingGrid, w, h, 29.8, 27.6, 5.8, 2.8, 0.56);
    fillWingLobe(wingGrid, w, h, 14.5, 18.8, 4.2, 2.2, 0.14);
    fillWingLobe(wingGrid, w, h, 14.2, 26.2, 3.2, 1.8, -0.45);
  } else {
    // Classic graceful mid-glide silhouette
    fillWingLobe(wingGrid, w, h, 32.2, 16.0, 9.0, 4.1, -0.5);
    fillWingLobe(wingGrid, w, h, 30.8, 25.0, 6.6, 3.1, 0.26);
    fillWingLobe(wingGrid, w, h, 14.0, 16.0, 4.6, 2.4, 0.44);
    fillWingLobe(wingGrid, w, h, 13.6, 24.4, 3.6, 1.9, -0.22);
  }

  // Subtle rim polish around outer edge of gossamer wings
  const wingEdgeOverlay = makeGrid(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!getPx(wingGrid, w, h, x, y)) continue;
      const onEdge =
        !getPx(wingGrid, w, h, x - 1, y) ||
        !getPx(wingGrid, w, h, x + 1, y) ||
        !getPx(wingGrid, w, h, x, y - 1) ||
        !getPx(wingGrid, w, h, x, y + 1);
      if (onEdge) setPx(wingEdgeOverlay, w, h, x, y, TINKER_PALETTE.wingRim);
    }
  }
  for (let i = 0; i < wingGrid.length; i++) {
    if (wingEdgeOverlay[i]) wingGrid[i] = wingEdgeOverlay[i];
  }

  // --- 2. Solid Body Silhouette (later receives crisp selective espresso outline!) ---
  const P = TINKER_PALETTE;

  // Back golden hair fullness (behind shoulders/ear)
  fillEllipse(bodyGrid, w, h, 23.0, 13.8, 4.8, 4.8, (_x, _y, nx, ny) => {
    if (ny < -0.3) return P.hair;
    if (nx > 0.35 || ny > 0.35) return P.hairShade;
    return P.hairMid;
  });

  // Back arm reaching gracefully outward/down behind waist
  drawLine(bodyGrid, w, h, 24, 21, 27, 25, P.skinShade);
  drawLine(bodyGrid, w, h, 24, 22, 27, 26, P.skin);
  setPx(bodyGrid, w, h, 28, 26, P.skinHi);

  // Back leg (playfully kicked back & slightly bent)
  drawLine(bodyGrid, w, h, 24, 30, 26, 34, P.skinShade);
  drawLine(bodyGrid, w, h, 25, 30, 27, 34, P.skin);
  drawLine(bodyGrid, w, h, 26, 34, 29, 36, P.skinShade);
  drawLine(bodyGrid, w, h, 26, 35, 29, 37, P.skin);
  setPx(bodyGrid, w, h, 27, 35, P.skinHi);
  // Back emerald slipper + fluffy white pom-pom
  setPx(bodyGrid, w, h, 28, 36, P.shoe);
  setPx(bodyGrid, w, h, 29, 36, P.shoe);
  setPx(bodyGrid, w, h, 30, 36, P.shoe);
  setPx(bodyGrid, w, h, 28, 37, P.shoeShade);
  setPx(bodyGrid, w, h, 29, 37, P.shoeShade);
  setPx(bodyGrid, w, h, 30, 37, P.shoe);
  setPx(bodyGrid, w, h, 31, 36, P.shoe);
  setPx(bodyGrid, w, h, 29, 34, P.pom);
  setPx(bodyGrid, w, h, 30, 34, P.pom);
  setPx(bodyGrid, w, h, 29, 35, P.pomShade);
  setPx(bodyGrid, w, h, 30, 35, P.pom);
  setPx(bodyGrid, w, h, 31, 35, P.pomShade);

  // Front leg (gracefully pointed downward-left in mid-air hover!)
  drawLine(bodyGrid, w, h, 19, 30, 18, 35, P.skin);
  drawLine(bodyGrid, w, h, 20, 30, 19, 35, P.skinHi);
  drawLine(bodyGrid, w, h, 21, 30, 20, 35, P.skinShade);
  drawLine(bodyGrid, w, h, 18, 35, 17, 40, P.skin);
  drawLine(bodyGrid, w, h, 19, 35, 18, 40, P.skinHi);
  setPx(bodyGrid, w, h, 20, 36, P.skinShade);
  // Front emerald slipper + fluffy white pom-pom
  setPx(bodyGrid, w, h, 15, 40, P.shoe);
  setPx(bodyGrid, w, h, 16, 40, P.shoe);
  setPx(bodyGrid, w, h, 17, 40, P.shoe);
  setPx(bodyGrid, w, h, 18, 40, P.shoe);
  setPx(bodyGrid, w, h, 14, 41, P.shoeShade);
  setPx(bodyGrid, w, h, 15, 41, P.shoe);
  setPx(bodyGrid, w, h, 16, 41, P.shoe);
  setPx(bodyGrid, w, h, 17, 41, P.shoeShade);
  setPx(bodyGrid, w, h, 18, 41, P.shoeShade);
  setPx(bodyGrid, w, h, 14, 38, P.pom);
  setPx(bodyGrid, w, h, 15, 38, P.pom);
  setPx(bodyGrid, w, h, 13, 39, P.pomShade);
  setPx(bodyGrid, w, h, 14, 39, P.pom);
  setPx(bodyGrid, w, h, 15, 39, P.pom);
  setPx(bodyGrid, w, h, 16, 39, P.pomShade);

  // Classic Tinker Bell emerald leaf dress (tapered bodice + flared jagged leaf-petal skirt!)
  const skirtRows: Array<[number, number, number]> = [
    // [y, xStart, xEnd]
    [20, 19, 24],
    [21, 18, 24],
    [22, 18, 24],
    [23, 18, 24],
    [24, 17, 25],
    [25, 16, 26],
    [26, 15, 27],
    [27, 14, 28],
    [28, 14, 28],
  ];
  for (const [y, x0, x1] of skirtRows) {
    for (let x = x0; x <= x1; x++) {
      // Sweetheart neckline notch at top edge
      if (y === 20 && (x === 21 || x === 22)) continue;
      // Jagged leaf petals along hem
      let c: string = P.dress;
      if (y === 20 || (y === 21 && x <= 20)) c = P.dressHi;
      else if (x <= x0 + 1 && y >= 24) c = P.dressHi;
      else if (x >= x1 - 1) c = P.dressShade;
      else if (x >= x1 - 3 && y >= 23) c = P.dressMid;
      // Subtle leaf-rib shadow pleats
      if (y >= 24 && (x === 19 || x === 23)) c = P.dressShade;
      if (y === 24 && x === 21) c = P.dressHi;
      // Waist contour shadow
      if (y === 23 && x >= 19 && x <= 23) c = P.dressMid;
      setPx(bodyGrid, w, h, x, y, c);
    }
  }
  // Distinct pointed leaf tips hanging at bottom hem!
  const petalTips = [
    [14, 29, P.dressHi],
    [15, 29, P.dress],
    [15, 30, P.dressMid],
    [17, 29, P.dress],
    [18, 29, P.dress],
    [18, 30, P.dressMid],
    [19, 30, P.dressShade],
    [21, 29, P.dress],
    [22, 29, P.dress],
    [22, 30, P.dressMid],
    [25, 29, P.dressMid],
    [26, 29, P.dressShade],
    [26, 30, P.dressShade],
    [28, 29, P.dressShade],
  ] as const;
  for (const [x, y, c] of petalTips) setPx(bodyGrid, w, h, x, y, c);

  // Neck & shoulder bridge
  setPx(bodyGrid, w, h, 20, 18, P.skin);
  setPx(bodyGrid, w, h, 21, 18, P.skin);
  setPx(bodyGrid, w, h, 22, 18, P.skinShade);
  setPx(bodyGrid, w, h, 19, 19, P.skinHi);
  setPx(bodyGrid, w, h, 20, 19, P.skin);
  setPx(bodyGrid, w, h, 21, 19, P.skin);
  setPx(bodyGrid, w, h, 22, 19, P.skin);
  setPx(bodyGrid, w, h, 23, 19, P.skinShade);
  setPx(bodyGrid, w, h, 20, 20, P.skinHi);
  setPx(bodyGrid, w, h, 21, 20, P.skin);
  setPx(bodyGrid, w, h, 22, 20, P.skin);

  // Front arm extending gracefully up-left toward her glowing star wand!
  drawLine(bodyGrid, w, h, 18, 20, 14, 18, P.skinHi);
  drawLine(bodyGrid, w, h, 18, 21, 14, 19, P.skin);
  drawLine(bodyGrid, w, h, 14, 18, 11, 16, P.skinHi);
  drawLine(bodyGrid, w, h, 14, 19, 11, 17, P.skin);
  // Hand gripping wand handle
  setPx(bodyGrid, w, h, 10, 16, P.skinHi);
  setPx(bodyGrid, w, h, 11, 15, P.skinHi);

  // Slender wand angled left-upward + bright golden fairy star tip!
  drawLine(bodyGrid, w, h, 11, 17, 7, 11, P.wandWood);
  // Golden star at wand tip (centered at 6, 9)
  const starPts: Array<[number, number, string]> = [
    [6, 6, P.wandGold],
    [6, 7, P.wandCore],
    [6, 8, P.wandCore],
    [3, 9, P.wandGold],
    [4, 9, P.wandGold],
    [5, 9, P.wandCore],
    [6, 9, P.eyeWhite],
    [7, 9, P.wandCore],
    [8, 9, P.wandGold],
    [9, 9, P.wandGold],
    [5, 8, P.wandGold],
    [7, 8, P.wandGold],
    [5, 10, P.wandGold],
    [6, 10, P.wandCore],
    [7, 10, P.wandGold],
    [6, 11, P.wandGold],
    [4, 11, P.wandGold],
    [8, 11, P.wandGold],
    [6, 12, P.wandGold],
  ];
  for (const [x, y, c] of starPts) setPx(bodyGrid, w, h, x, y, c);

  // Rounded charming face (facing 3/4 left!)
  fillEllipse(bodyGrid, w, h, 20.6, 14.0, 4.3, 4.0, (_x, _y, nx, ny) => {
    if (nx < -0.25 && ny < 0.1) return P.skinHi;
    if (nx > 0.45 || ny > 0.55) return P.skinShade;
    return P.skin;
  });

  // Cute pointed elf ear peeking out behind right cheek
  setPx(bodyGrid, w, h, 25, 13, P.skin);
  setPx(bodyGrid, w, h, 26, 13, P.skinHi);
  setPx(bodyGrid, w, h, 27, 12, P.skinHi);
  setPx(bodyGrid, w, h, 26, 14, P.skinShade);

  // Golden-blonde swept bangs & rounded crown hair!
  fillEllipse(bodyGrid, w, h, 21.8, 10.6, 5.2, 3.3, (_x, _y, nx, ny) => {
    if (ny < -0.25 && nx < 0.35) return P.hairHi;
    if (ny > 0.45 || nx > 0.55) return P.hairMid;
    return P.hair;
  });
  // Swept side bangs curving gently down over brow & temple
  const bangs: Array<[number, number, string]> = [
    [16, 11, P.hairMid],
    [16, 12, P.hair],
    [16, 13, P.hairMid],
    [17, 10, P.hairHi],
    [17, 11, P.hair],
    [17, 12, P.hair],
    [18, 10, P.hairHi],
    [18, 11, P.hairHi],
    [19, 10, P.hairHi],
    [19, 11, P.hair],
    [20, 11, P.hair],
    [21, 11, P.hairMid],
    [22, 11, P.hair],
    [23, 11, P.hair],
    [24, 11, P.hairMid],
    [24, 12, P.hair],
    [24, 13, P.hairMid],
    [24, 14, P.hairShade],
    [25, 11, P.hairShade],
    [25, 12, P.hairMid],
    // Side hair framing ear & neck
    [23, 15, P.hairMid],
    [24, 15, P.hairShade],
    [24, 16, P.hairShade],
  ];
  for (const [x, y, c] of bangs) setPx(bodyGrid, w, h, x, y, c);

  // Iconic Tinker Bell high top bun!
  fillEllipse(bodyGrid, w, h, 24.4, 5.8, 3.8, 3.1, (_x, _y, nx, ny) => {
    if (ny < -0.25 && nx < 0.2) return P.hairHi;
    if (ny > 0.4 || nx > 0.45) return P.hairShade;
    if (ny > 0.1 || nx > 0.15) return P.hairMid;
    return P.hair;
  });
  // Cute emerald-green ribbon band tying her bun!
  drawLine(bodyGrid, w, h, 21, 8, 26, 8, P.ribbon);
  setPx(bodyGrid, w, h, 22, 8, P.ribbonHi);
  setPx(bodyGrid, w, h, 23, 8, P.ribbonHi);
  setPx(bodyGrid, w, h, 24, 7, P.ribbonHi);

  // Expressive eyes (warm emerald-teal iris + crisp white catchlight, or brief gentle blink)
  if (blink) {
    // Happy curved blink eyelashes
    setPx(bodyGrid, w, h, 17, 14, P.outline);
    setPx(bodyGrid, w, h, 18, 14, P.outline);
    setPx(bodyGrid, w, h, 21, 14, P.outline);
    setPx(bodyGrid, w, h, 22, 14, P.outline);
  } else {
    // Left eye
    setPx(bodyGrid, w, h, 17, 13, P.eyeWhite);
    setPx(bodyGrid, w, h, 18, 13, P.eyeDark);
    setPx(bodyGrid, w, h, 17, 14, P.eyeIris);
    setPx(bodyGrid, w, h, 18, 14, P.eyeDark);
    // Right eye
    setPx(bodyGrid, w, h, 21, 13, P.eyeWhite);
    setPx(bodyGrid, w, h, 22, 13, P.eyeDark);
    setPx(bodyGrid, w, h, 21, 14, P.eyeIris);
    setPx(bodyGrid, w, h, 22, 14, P.eyeDark);
  }
  // Rosy cheeks & gentle playful smile!
  setPx(bodyGrid, w, h, 17, 15, P.blush);
  setPx(bodyGrid, w, h, 22, 15, P.blush);
  setPx(bodyGrid, w, h, 19, 16, P.mouth);
  setPx(bodyGrid, w, h, 20, 16, P.mouth);

function darkenHex(hex: string, factor: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * factor)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

// --- 3. Build crisp outlined body & split sculpted semi-3D depth layers ---
  const finalGrid = makeGrid(w, h);
  const bodyOutlinedGrid = makeGrid(w, h);
  const bodyDepthGrid = makeGrid(w, h);
  const bodyBackDepthGrid = makeGrid(w, h);
  const bodyReliefFrontGrid = makeGrid(w, h);
  const wandStarGrid = makeGrid(w, h);
  const leftWingGrid = makeGrid(w, h);
  const rightWingGrid = makeGrid(w, h);

  // Separate left and right gossamer wing planes for independent 3D hinging
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = getPx(wingGrid, w, h, x, y);
      if (!c) continue;
      finalGrid[y * w + x] = c;
      if (x < 21) leftWingGrid[y * w + x] = c;
      else rightWingGrid[y * w + x] = c;
    }
  }

  // Stamp crisp dark-espresso outline strictly hugging solid body pixels
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (getPx(bodyGrid, w, h, x, y)) continue;
      // Keep wand star glowing brightly without heavy dark box around it
      const nearWandStar = x <= 10 && y <= 13;
      if (nearWandStar) continue;
      const adjSolid =
        (getPx(bodyGrid, w, h, x - 1, y) && !(x - 1 <= 10 && y <= 13)) ||
        (getPx(bodyGrid, w, h, x + 1, y) && !(x + 1 <= 10 && y <= 13)) ||
        (getPx(bodyGrid, w, h, x, y - 1) && !(x <= 10 && y - 1 <= 13)) ||
        (getPx(bodyGrid, w, h, x, y + 1) && !(x <= 10 && y + 1 <= 13));
      if (adjSolid) {
        setPx(finalGrid, w, h, x, y, P.outline);
        setPx(bodyOutlinedGrid, w, h, x, y, P.outline);
      }
    }
  }

  // Helper: identify sculpted forward-facing rounded features for subtle 3D relief pop
  const isSculptedFrontPixel = (x: number, y: number, c: string): boolean => {
    // Bun crown roundness
    if (x >= 22 && x <= 26 && y >= 4 && y <= 7) return true;
    // Bangs / forehead fullness
    if (x >= 18 && x <= 23 && y >= 9 && y <= 11) return true;
    // Face center (eyes, cheeks, nose, smile) — gives real rounded doll depth
    if (x >= 18 && x <= 23 && y >= 13 && y <= 16) return true;
    // Emerald leaf dress center ridge & front bodice
    if (x >= 18 && x <= 23 && y >= 21 && y <= 27) return true;
    // Fluffy front slipper pom-pom
    if (c === P.pom && x <= 17 && y >= 37) return true;
    return false;
  };

  // Paint solid body pixels cleanly on top & populate part-matched sculpted 3D depth shells
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = getPx(bodyGrid, w, h, x, y);
      if (!c) continue;
      const idx = y * w + x;
      finalGrid[idx] = c;
      const isWandStar = x <= 9 && y <= 12;
      if (isWandStar) {
        wandStarGrid[idx] = c;
        bodyOutlinedGrid[idx] = c;
      } else {
        bodyOutlinedGrid[idx] = c;
        // Part-matched semantic shading: blonde bun stays warm amber, dress stays rich emerald!
        bodyDepthGrid[idx] = darkenHex(c, 0.8);
        bodyBackDepthGrid[idx] = darkenHex(c, 0.58);
        if (isSculptedFrontPixel(x, y, c)) {
          bodyReliefFrontGrid[idx] = c;
        }
      }
    }
  }
  // Include espresso outline pixels in depth extrusion for solid rounded sides
  for (let i = 0; i < bodyOutlinedGrid.length; i++) {
    if (bodyOutlinedGrid[i] === P.outline) {
      bodyDepthGrid[i] = P.outline;
      bodyBackDepthGrid[i] = darkenHex(P.outline, 0.72);
    }
  }

  // --- 4. Delicate Twinkling Pixie-Dust Sparkles around Wand & Wings ---
  if (includeSparkles) {
    const step = ((sparkleStep % 4) + 4) % 4;
    const drawCross = (cx: number, cy: number, core: string, ray: string) => {
      setPx(finalGrid, w, h, cx, cy, core);
      setPx(finalGrid, w, h, cx - 1, cy, ray);
      setPx(finalGrid, w, h, cx + 1, cy, ray);
      setPx(finalGrid, w, h, cx, cy - 1, ray);
      setPx(finalGrid, w, h, cx, cy + 1, ray);
    };

    if (step === 0) {
      drawCross(12, 5, P.sparkWhite, P.sparkGold);
      setPx(finalGrid, w, h, 38, 10, P.sparkCyan);
      setPx(finalGrid, w, h, 34, 32, P.sparkGold);
      setPx(finalGrid, w, h, 7, 24, P.sparkGold);
    } else if (step === 1) {
      setPx(finalGrid, w, h, 11, 5, P.sparkGold);
      drawCross(37, 9, P.sparkWhite, P.sparkCyan);
      setPx(finalGrid, w, h, 32, 34, P.sparkWhite);
      setPx(finalGrid, w, h, 9, 27, P.sparkGold);
    } else if (step === 2) {
      setPx(finalGrid, w, h, 13, 4, P.sparkWhite);
      setPx(finalGrid, w, h, 39, 12, P.sparkCyan);
      drawCross(33, 33, P.sparkWhite, P.sparkGold);
      setPx(finalGrid, w, h, 8, 22, P.sparkGold);
    } else {
      setPx(finalGrid, w, h, 2, 16, P.sparkGold);
      setPx(finalGrid, w, h, 36, 12, P.sparkCyan);
      setPx(finalGrid, w, h, 35, 31, P.sparkGold);
      drawCross(8, 25, P.sparkWhite, P.sparkGold);
    }
  }

  return {
    width: w,
    height: h,
    rects: mergeHorizontalRuns(finalGrid, w, h),
    layers: {
      width: w,
      height: h,
      leftWing: mergeHorizontalRuns(leftWingGrid, w, h),
      rightWing: mergeHorizontalRuns(rightWingGrid, w, h),
      bodyBackDepth: mergeHorizontalRuns(bodyBackDepthGrid, w, h),
      bodyDepth: mergeHorizontalRuns(bodyDepthGrid, w, h),
      bodyFront: mergeHorizontalRuns(bodyOutlinedGrid, w, h),
      bodyReliefFront: mergeHorizontalRuns(bodyReliefFrontGrid, w, h),
      wandStarFront: mergeHorizontalRuns(wandStarGrid, w, h),
    },
  };
}

export interface TinkerLayersData {
  width: number;
  height: number;
  leftWing: PixelRect[];
  rightWing: PixelRect[];
  bodyBackDepth: PixelRect[];
  bodyDepth: PixelRect[];
  bodyFront: PixelRect[];
  bodyReliefFront: PixelRect[];
  wandStarFront: PixelRect[];
}

interface InternalSpriteResult extends TinkerSpriteData {
  layers?: TinkerLayersData;
}

/**
 * Returns separated sculpted semi-3D depth planes for CSS preserve-3d rendering:
 * independently hinged gossamer cyan wings, part-colored extruded depth shells,
 * crisp 44×48 front Tinker Bell art, raised sculpted relief, and forward glowing wand star.
 */
export function buildTinkerLayers(options?: { blink?: boolean }): TinkerLayersData {
  const full = buildTinkerSprite('mid', {
    blink: options?.blink ?? false,
    includeSparkles: false,
  }) as InternalSpriteResult & { layers: TinkerLayersData };
  return {
    width: full.width,
    height: full.height,
    leftWing: full.layers.leftWing,
    rightWing: full.layers.rightWing,
    bodyBackDepth: full.layers.bodyBackDepth,
    bodyDepth: full.layers.bodyDepth,
    bodyFront: full.layers.bodyFront,
    bodyReliefFront: full.layers.bodyReliefFront,
    wandStarFront: full.layers.wandStarFront,
  };
}

export type TinkerFlightMood = 'idle' | 'hover' | 'thinking' | 'open';

export interface TinkerSparkle3D {
  x: number;
  y: number;
  z: number;
  scale: number;
  color: string;
}

export interface TinkerFlightSample {
  x: number;
  y: number;
  rotateY: number;
  rotateX: number;
  rotateZ: number;
  wingAngleDeg: number;
  scale: number;
  sparkles: TinkerSparkle3D[];
}

/**
 * Pure deterministic semi-3D flight path and wing-beat kinematics for the
 * top-right Tinker Bell companion. Zero DOM access — safe to test in Node.
 */
export function evaluateTinkerFlightPath(
  elapsedSec: number,
  mood: TinkerFlightMood,
  isMobile = false,
  reducedMotion = false
): TinkerFlightSample {
  const t = reducedMotion ? 0 : elapsedSec;

  // Safe patrol envelope staying cleanly inside the top-right corner
  let driftX = 0;
  let driftY = 0;

  if (mood === 'idle') {
    const ampX = isMobile ? 10 : 54;
    const ampY = isMobile ? 5 : 17;
    const centerX = isMobile ? -4 : -48;
    const centerY = isMobile ? 2 : 12;
    driftX = centerX + Math.sin(t * 0.62) * ampX;
    driftY = centerY + Math.sin(t * 1.24 + 0.35) * ampY;
  } else if (mood === 'open') {
    // Settle calmly above the open dialogue speech-bubble tail
    driftX = Math.sin(t * 0.95) * (isMobile ? 4 : 9);
    driftY = Math.sin(t * 1.9) * (isMobile ? 3 : 5);
  } else if (mood === 'hover') {
    driftX = Math.sin(t * 1.35) * (isMobile ? 4 : 8);
    driftY = -4 + Math.sin(t * 2.5) * 4;
  } else {
    // Thinking: lively excited hovering flutter right above the chat box
    driftX = Math.sin(t * 2.2) * (isMobile ? 6 : 12);
    driftY = -3 + Math.sin(t * 4.4) * 5;
  }

  // Derivative of driftX guides playful 3D banking & heading turn when idle!
  // On hover/open, Tinker Bell turns squarely to face the user (0deg yaw/pitch/roll).
  const velX = mood === 'idle' ? Math.cos(t * 0.62) : Math.cos(t * 1.1) * 0.45;
  const rotateY =
    mood === 'open' || mood === 'hover'
      ? 0
      : mood === 'thinking'
        ? reducedMotion
          ? 0
          : Math.sin(t * 2.1) * 5
        : reducedMotion
          ? -18
          : Math.max(-32, Math.min(32, -8 + velX * 24));
  const rotateX =
    mood === 'open' || mood === 'hover'
      ? 0
      : mood === 'thinking'
        ? reducedMotion
          ? 0
          : Math.sin(t * 3.1) * 3
        : reducedMotion
          ? 6
          : 5 + Math.sin(t * 1.9) * 8;
  const rotateZ =
    mood === 'open' || mood === 'hover' || mood === 'thinking'
      ? 0
      : reducedMotion
        ? -2
        : Math.max(-11, Math.min(11, velX * 7));

  // Crisp double-beat 3D wing hinge oscillation (foreshortens wings realistically!)
  const wingFreq =
    mood === 'thinking' ? 20 : mood === 'hover' ? 16 : mood === 'open' ? 11.5 : 9.2;
  const wingSwing = mood === 'thinking' ? 28 : mood === 'hover' ? 25 : 21;
  const wingAngleDeg = reducedMotion
    ? 32
    : 34 + (Math.sin(t * wingFreq) * 0.8 + Math.sin(t * wingFreq * 2 + 0.5) * 0.2) * wingSwing;

  const scale = mood === 'hover' ? 1.07 : mood === 'thinking' ? 1.04 : mood === 'open' ? 1.02 : 1.0;

  const orbitR = isMobile ? 36 : 56;
  const orbitSpeed = mood === 'thinking' ? 2.6 : 1.15;
  const palette = [
    TINKER_PALETTE.sparkWhite,
    TINKER_PALETTE.sparkGold,
    TINKER_PALETTE.sparkCyan,
    TINKER_PALETTE.sparkGold,
  ];
  const sparkles: TinkerSparkle3D[] = [0, 1, 2, 3].map((i) => {
    const a = t * orbitSpeed + (i / 4) * Math.PI * 2;
    const z = Math.sin(a) * (isMobile ? 16 : 24);
    const pulse = 0.72 + 0.36 * (0.5 + 0.5 * Math.sin(t * 5.2 + i * 1.7));
    return {
      x: Math.cos(a) * orbitR * (i % 2 === 0 ? 1 : 0.78),
      y: Math.sin(a * 2 + i) * (isMobile ? 18 : 26),
      z,
      scale: reducedMotion ? 0.9 : pulse,
      color: palette[i],
    };
  });

  return {
    x: driftX,
    y: driftY,
    rotateY,
    rotateX,
    rotateZ,
    wingAngleDeg,
    scale,
    sparkles,
  };
}

/**
 * Extracts a crisp cropped 18×18 bust portrait of Tinker Bell for RPG dialogue bubbles
 * directly from the main sprite grid (single source of truth).
 */
export function buildTinkerPortraitData(): TinkerSpriteData {
  const full = buildTinkerSprite('mid', { blink: false, includeSparkles: false });
  const cropX = 14;
  const cropY = 1;
  const cropW = 18;
  const cropH = 18;
  const rects: PixelRect[] = [];

  for (const r of full.rects) {
    const x0 = Math.max(cropX, r.x);
    const x1 = Math.min(cropX + cropW, r.x + r.w);
    const y0 = Math.max(cropY, r.y);
    const y1 = Math.min(cropY + cropH, r.y + r.h);
    if (x1 > x0 && y1 > y0) {
      const lx = x0 - cropX;
      const ly = y0 - cropY;
      // Clip stray lower-left arm/wand corner pixels out of head-portrait square
      if (lx < 3 && ly >= 14) continue;
      rects.push({
        x: lx,
        y: ly,
        w: x1 - x0,
        h: y1 - y0,
        fill: r.fill,
      });
    }
  }

  return { width: cropW, height: cropH, rects };
}
