// Procedural crisp 9-slice pixel-art parchment scroll sprite generator.
// Inspired by classic hand-pixeled RPG scrolls: coiled paper spirals, chipped/notched
// torn edges with transparent cutouts, toasted amber speckle shading, and dark umber outlines.

export interface ScrollSprite {
  url: string;
  slice: string;
  width: string;
  pad: string;
}

const OUTLINE = '#633312';
const SHADOW_DEEP = '#8f4c1e';
const EDGE_DARK = '#b06428';
const EDGE_MID = '#c97e38';
const EDGE_WARM = '#dc994b';
const PAPER_DARK = '#e3b063';
const PAPER_MID = '#ecbe75';
const PAPER_LIGHT = '#f2ca83';
const PAPER_BRIGHT = '#f8da9c';

function h2(x: number, y: number, s = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function fillPaperBase(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  seed: number
) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const n = h2(x, y, seed);
      const checker = (x + y) % 2 === 0;
      let col = PAPER_MID;
      if (n > 0.8) col = PAPER_LIGHT;
      else if (n < 0.12) col = PAPER_DARK;
      else if (checker && n > 0.48) col = PAPER_LIGHT;
      px(ctx, x, y, col);
    }
  }
}

// Draw a horizontal coiled parchment scroll roller (top or bottom edge) with spiral ends
function drawHorizCurl(
  ctx: CanvasRenderingContext2D,
  w: number,
  yStart: number,
  isTop: boolean
) {
  const dir = isTop ? 1 : -1;
  const y = (row: number) => (isTop ? yStart + row : yStart + 7 - row);

  // Full coiled cylinder body (rows 0..6, leaving row 7 as shadow cast on sheet)
  for (let x = 0; x < w; x++) {
    const isEndL = x < 6;
    const isEndR = x >= w - 6;
    const isLeftCap = x === 0;
    const isRightCap = x === w - 1;

    if (isLeftCap || isRightCap) {
      // Rounded stepped spiral cap outline
      for (let r = 1; r <= 5; r++) px(ctx, x, y(r), OUTLINE);
      continue;
    }

    // Outer top & bottom outline
    px(ctx, x, y(0), OUTLINE);
    px(ctx, x, y(6), OUTLINE);

    if (isEndL || isEndR) {
      // Coiled paper spiral end caps!
      const lx = isEndL ? x : w - 1 - x; // 1..5 from outer edge
      if (lx === 1) {
        px(ctx, x, y(1), EDGE_WARM);
        px(ctx, x, y(2), PAPER_LIGHT);
        px(ctx, x, y(3), PAPER_MID);
        px(ctx, x, y(4), EDGE_MID);
        px(ctx, x, y(5), SHADOW_DEEP);
      } else if (lx === 2) {
        px(ctx, x, y(1), PAPER_BRIGHT);
        px(ctx, x, y(2), EDGE_DARK);
        px(ctx, x, y(3), SHADOW_DEEP);
        px(ctx, x, y(4), EDGE_DARK);
        px(ctx, x, y(5), SHADOW_DEEP);
      } else if (lx === 3) {
        px(ctx, x, y(1), PAPER_BRIGHT);
        px(ctx, x, y(2), PAPER_MID);
        px(ctx, x, y(3), OUTLINE); // tiny hollow center dot!
        px(ctx, x, y(4), EDGE_MID);
        px(ctx, x, y(5), EDGE_DARK);
      } else if (lx === 4) {
        px(ctx, x, y(1), PAPER_LIGHT);
        px(ctx, x, y(2), PAPER_MID);
        px(ctx, x, y(3), EDGE_DARK);
        px(ctx, x, y(4), EDGE_DARK);
        px(ctx, x, y(5), SHADOW_DEEP);
      } else {
        // Vertical crease line separating cap from main cylinder
        px(ctx, x, y(1), SHADOW_DEEP);
        px(ctx, x, y(2), OUTLINE);
        px(ctx, x, y(3), OUTLINE);
        px(ctx, x, y(4), OUTLINE);
        px(ctx, x, y(5), OUTLINE);
      }
    } else {
      // Sunlit horizontal rolled paper cylinder with realistic pixel speckle
      const n = h2(x, yStart, 17);
      px(ctx, x, y(1), n > 0.72 ? PAPER_LIGHT : PAPER_BRIGHT);
      px(ctx, x, y(2), n > 0.65 ? PAPER_BRIGHT : PAPER_LIGHT);
      px(ctx, x, y(3), n < 0.2 ? EDGE_WARM : PAPER_MID);
      px(ctx, x, y(4), n > 0.78 ? PAPER_DARK : EDGE_WARM);
      px(ctx, x, y(5), n < 0.28 ? SHADOW_DEEP : EDGE_DARK);
    }
  }

  // Soft stepped cast shadow directly beneath top curl (or above bottom curl)
  const shY = isTop ? yStart + 7 : yStart - 1;
  for (let x = 5; x < w - 5; x++) {
    const n = h2(x, shY, 33);
    px(ctx, x, shY, n > 0.35 ? EDGE_DARK : EDGE_MID);
    if (isTop && n > 0.45) {
      px(ctx, x, shY + dir, EDGE_WARM);
    }
  }
  // Dark corner notches tucking under spiral caps
  for (let i = 0; i < 4; i++) {
    if (shY >= 0 && shY < ctx.canvas.height) {
      ctx.clearRect(i, shY, 1, 1);
      ctx.clearRect(w - 1 - i, shY, 1, 1);
    }
  }
}

// Draw vertical chipped/torn pixel edge with warm mottled amber speckles fading inward
function drawNotchedVerticalEdge(
  ctx: CanvasRenderingContext2D,
  xEdge: number,
  y0: number,
  y1: number,
  isLeft: boolean,
  offsetX = 0,
  seed = 7
) {
  const dir = isLeft ? 1 : -1;
  for (let y = y0; y < y1; y++) {
    const r = h2(y, isLeft ? 1 : 2, seed);
    // Authentic irregular torn notches biting 1–2px into the paper edge!
    let indent = 0;
    if (r > 0.88) indent = 2;
    else if (r > 0.76) indent = 1;

    const ex = xEdge + dir * (offsetX + indent);

    // Clear transparent pixels outside the torn notch
    for (let k = 0; k < offsetX + indent; k++) {
      ctx.clearRect(xEdge + dir * k, y, 1, 1);
    }

    // Crisp warm umber outline
    px(ctx, ex, y, OUTLINE);

    // Toasted amber worn inner edge bleeding speckles into paper
    const sp1 = h2(y, 11, seed);
    px(ctx, ex + dir, y, sp1 > 0.5 ? EDGE_DARK : EDGE_MID);
    const sp2 = h2(y, 19, seed);
    if (sp2 > 0.3) px(ctx, ex + dir * 2, y, sp2 > 0.7 ? EDGE_MID : EDGE_WARM);
    const sp3 = h2(y, 27, seed);
    if (sp3 > 0.55) px(ctx, ex + dir * 3, y, sp3 > 0.82 ? EDGE_WARM : PAPER_DARK);
    if (h2(y, 41, seed) > 0.8) px(ctx, ex + dir * 4, y, EDGE_WARM);
  }
}

function drawNotchedHorizEdge(
  ctx: CanvasRenderingContext2D,
  yEdge: number,
  x0: number,
  x1: number,
  isTop: boolean,
  offsetY = 0,
  seed = 13
) {
  const dir = isTop ? 1 : -1;
  for (let x = x0; x < x1; x++) {
    const r = h2(x, isTop ? 3 : 4, seed);
    let indent = 0;
    if (r > 0.89) indent = 2;
    else if (r > 0.76) indent = 1;

    const ey = yEdge + dir * (offsetY + indent);
    for (let k = 0; k < offsetY + indent; k++) {
      ctx.clearRect(x, yEdge + dir * k, 1, 1);
    }

    px(ctx, x, ey, OUTLINE);
    const sp1 = h2(x, 11, seed);
    px(ctx, x, ey + dir, sp1 > 0.5 ? EDGE_DARK : EDGE_MID);
    const sp2 = h2(x, 23, seed);
    if (sp2 > 0.32) px(ctx, x, ey + dir * 2, sp2 > 0.72 ? EDGE_MID : EDGE_WARM);
    const sp3 = h2(x, 31, seed);
    if (sp3 > 0.58) px(ctx, x, ey + dir * 3, sp3 > 0.82 ? EDGE_WARM : PAPER_DARK);
    if (h2(x, 47, seed) > 0.82) px(ctx, x, ey + dir * 4, EDGE_WARM);
  }
}

function drawVerticalCurl(
  ctx: CanvasRenderingContext2D,
  h: number,
  xStart: number,
  isLeft: boolean
) {
  const x = (col: number) => (isLeft ? xStart + col : xStart + 7 - col);

  for (let y = 0; y < h; y++) {
    const isEndT = y < 6;
    const isEndB = y >= h - 6;
    if (y === 0 || y === h - 1) {
      for (let c = 1; c <= 5; c++) px(ctx, x(c), y, OUTLINE);
      continue;
    }

    px(ctx, x(0), y, OUTLINE);
    px(ctx, x(6), y, OUTLINE);

    if (isEndT || isEndB) {
      const ly = isEndT ? y : h - 1 - y;
      if (ly === 1) {
        px(ctx, x(1), y, EDGE_WARM);
        px(ctx, x(2), y, PAPER_LIGHT);
        px(ctx, x(3), y, PAPER_MID);
        px(ctx, x(4), y, EDGE_MID);
        px(ctx, x(5), y, SHADOW_DEEP);
      } else if (ly === 2) {
        px(ctx, x(1), y, PAPER_BRIGHT);
        px(ctx, x(2), y, EDGE_DARK);
        px(ctx, x(3), y, SHADOW_DEEP);
        px(ctx, x(4), y, EDGE_DARK);
        px(ctx, x(5), y, SHADOW_DEEP);
      } else if (ly === 3) {
        px(ctx, x(1), y, PAPER_BRIGHT);
        px(ctx, x(2), y, PAPER_MID);
        px(ctx, x(3), y, OUTLINE);
        px(ctx, x(4), y, EDGE_MID);
        px(ctx, x(5), y, EDGE_DARK);
      } else if (ly === 4) {
        px(ctx, x(1), y, PAPER_LIGHT);
        px(ctx, x(2), y, PAPER_MID);
        px(ctx, x(3), y, EDGE_DARK);
        px(ctx, x(4), y, EDGE_DARK);
        px(ctx, x(5), y, SHADOW_DEEP);
      } else {
        px(ctx, x(1), y, SHADOW_DEEP);
        px(ctx, x(2), y, OUTLINE);
        px(ctx, x(3), y, OUTLINE);
        px(ctx, x(4), y, OUTLINE);
        px(ctx, x(5), y, OUTLINE);
      }
    } else {
      const n = h2(xStart, y, 29);
      px(ctx, x(1), y, n > 0.7 ? PAPER_LIGHT : PAPER_BRIGHT);
      px(ctx, x(2), y, n > 0.62 ? PAPER_BRIGHT : PAPER_LIGHT);
      px(ctx, x(3), y, n < 0.2 ? EDGE_WARM : PAPER_MID);
      px(ctx, x(4), y, n > 0.78 ? PAPER_DARK : EDGE_WARM);
      px(ctx, x(5), y, n < 0.28 ? SHADOW_DEEP : EDGE_DARK);
    }
  }

  const shX = isLeft ? xStart + 7 : xStart - 1;
  for (let y = 5; y < h - 5; y++) {
    const n = h2(shX, y, 51);
    px(ctx, shX, y, n > 0.35 ? EDGE_DARK : EDGE_MID);
    if (isLeft && n > 0.48) px(ctx, shX + 1, y, EDGE_WARM);
  }
  for (let i = 0; i < 4; i++) {
    ctx.clearRect(shX, i, 1, 1);
    ctx.clearRect(shX, h - 1 - i, 1, 1);
  }
}

function buildVerticalScrollSprite(): ScrollSprite {
  const W = 64;
  const H = 64;
  const [c, ctx] = makeCanvas(W, H);
  // Paper interior slightly inset under left/right spiral caps
  fillPaperBase(ctx, 4, 8, W - 8, H - 16, 11);
  drawNotchedVerticalEdge(ctx, 0, 8, H - 8, true, 3, 19);
  drawNotchedVerticalEdge(ctx, W - 1, 8, H - 8, false, 3, 23);
  drawHorizCurl(ctx, W, 0, true);
  drawHorizCurl(ctx, W, H - 8, false);
  // Small worn speckles inside body
  for (let i = 0; i < 24; i++) {
    const sx = 10 + Math.floor(h2(i, 1, 88) * (W - 20));
    const sy = 12 + Math.floor(h2(i, 2, 88) * (H - 24));
    px(ctx, sx, sy, i % 3 === 0 ? EDGE_WARM : PAPER_DARK);
  }
  return {
    url: c.toDataURL('image/png'),
    slice: '10 10 10 10 fill',
    width: '30px 30px 30px 30px',
    pad: '28px 34px 28px 34px',
  };
}

function buildHorizontalScrollSprite(): ScrollSprite {
  const W = 64;
  const H = 56;
  const [c, ctx] = makeCanvas(W, H);
  fillPaperBase(ctx, 8, 2, W - 16, H - 4, 17);
  drawNotchedHorizEdge(ctx, 0, 8, W - 8, true, 2, 31);
  drawNotchedHorizEdge(ctx, H - 1, 8, W - 8, false, 2, 37);
  drawVerticalCurl(ctx, H, 0, true);
  drawVerticalCurl(ctx, H, W - 8, false);
  return {
    url: c.toDataURL('image/png'),
    slice: '9 10 9 10 fill',
    width: '27px 30px 27px 30px',
    pad: '24px 36px 24px 36px',
  };
}

function buildFlatSheetSprite(): ScrollSprite {
  const W = 56;
  const H = 56;
  const [c, ctx] = makeCanvas(W, H);
  fillPaperBase(ctx, 0, 0, W, H, 43);
  drawNotchedVerticalEdge(ctx, 0, 0, H, true, 0, 53);
  drawNotchedVerticalEdge(ctx, W - 1, 0, H, false, 0, 59);
  drawNotchedHorizEdge(ctx, 0, 0, W, true, 0, 61);
  drawNotchedHorizEdge(ctx, H - 1, 0, W, false, 0, 67);
  // Crisp toasted rounded pixel corners
  const clearCorner = (cx: number, cy: number) => {
    ctx.clearRect(cx, cy, 1, 1);
  };
  clearCorner(0, 0);
  clearCorner(W - 1, 0);
  clearCorner(0, H - 1);
  clearCorner(W - 1, H - 1);
  px(ctx, 1, 1, OUTLINE);
  px(ctx, W - 2, 1, OUTLINE);
  px(ctx, 1, H - 2, OUTLINE);
  px(ctx, W - 2, H - 2, OUTLINE);
  return {
    url: c.toDataURL('image/png'),
    slice: '7 7 7 7 fill',
    width: '18px 18px 18px 18px',
    pad: '10px 14px 10px 14px',
  };
}

function buildLedgerCardSprite(): ScrollSprite {
  const W = 40;
  const H = 40;
  const [c, ctx] = makeCanvas(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = h2(x, y, 91);
      px(ctx, x, y, n > 0.65 ? PAPER_BRIGHT : n < 0.2 ? PAPER_MID : PAPER_LIGHT);
    }
  }
  drawNotchedVerticalEdge(ctx, 0, 0, H, true, 0, 71);
  drawNotchedVerticalEdge(ctx, W - 1, 0, H, false, 0, 73);
  drawNotchedHorizEdge(ctx, 0, 0, W, true, 0, 79);
  drawNotchedHorizEdge(ctx, H - 1, 0, W, false, 0, 83);
  return {
    url: c.toDataURL('image/png'),
    slice: '6 6 6 6 fill',
    width: '12px 12px 12px 12px',
    pad: '12px 14px 12px 14px',
  };
}

export type ScrollVariant = 'vertical' | 'horizontal' | 'sheet' | 'card';

const cache: Partial<Record<ScrollVariant, ScrollSprite>> = {};

export function getScrollSprite(variant: ScrollVariant): ScrollSprite {
  if (typeof document === 'undefined') {
    return { url: '', slice: '10 fill', width: '20px', pad: '16px' };
  }
  if (!cache[variant]) {
    if (variant === 'vertical') cache[variant] = buildVerticalScrollSprite();
    else if (variant === 'horizontal') cache[variant] = buildHorizontalScrollSprite();
    else if (variant === 'sheet') cache[variant] = buildFlatSheetSprite();
    else cache[variant] = buildLedgerCardSprite();
  }
  return cache[variant]!;
}
