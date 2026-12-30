import * as THREE from 'three';
import type { ProfileData } from '../types/portfolio';

// Strict NearestFilter on EVERY texture so pixel art stays razor-sharp at all angles & distances!
function makeStrictPixelTex(
  canvas: HTMLCanvasElement,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function hash(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

// Weathered dark-walnut pixel-art table planks (crisp blocky pixel grain)
export function createDetailedWoodTexture(
  baseR = 44,
  baseG = 28,
  baseB = 18,
  repeatX = 4,
  repeatY = 3
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 96;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const planks = 6;
  const ph = size / planks;
  for (let y = 0; y < size; y++) {
    const p = Math.floor(y / ph);
    const ly = y % ph;
    const baseShift = ((p * 13) % 9) - 4;
    for (let x = 0; x < size; x++) {
      if (ly === 0 || (x + p * 31) % 48 === 0) {
        ctx.fillStyle = '#0e0805';
        rCtx.fillStyle = '#efefef';
      } else {
        const wave = Math.round(Math.sin(x * 0.14 + p * 2.1 + Math.floor(y / 2) * 0.4) * 3);
        const n = Math.round((hash(Math.floor(x / 2), y, 19 + p * 5) - 0.5) * 12);
        const dither = (x + y) % 2 === 0 ? 1 : -1;
        const v = wave + n + baseShift + dither;
        const r = THREE.MathUtils.clamp(baseR + v, 10, 96);
        const g = THREE.MathUtils.clamp(baseG + Math.round(v * 0.72), 8, 72);
        const b = THREE.MathUtils.clamp(baseB + Math.round(v * 0.52), 5, 52);
        ctx.fillStyle = `rgb(${r},${g},${b})`;

        const rv = THREE.MathUtils.clamp(175 + Math.round((hash(x, y, 3) - 0.5) * 50), 125, 230);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      }
      ctx.fillRect(x, y, 1, 1);
      rCtx.fillRect(x, y, 1, 1);
    }
  }

  const map = makeStrictPixelTex(cCanvas, true);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);

  const roughnessMap = makeStrictPixelTex(rCanvas, false);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);

  return { map, roughnessMap };
}

// Tavern floor pixel-art cobblestone / aged slate flagstones
export function createTavernFloorTexture(): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#171311';
  ctx.fillRect(0, 0, size, size);

  const tile = 24;
  for (let ty = 0; ty < size / tile; ty++) {
    const off = ty % 2 === 0 ? 0 : tile / 2;
    for (let tx = -1; tx <= size / tile; tx++) {
      const shade = Math.round((hash(tx + 9, ty, 33) - 0.5) * 18);
      for (let py = 1; py < tile - 1; py++) {
        for (let px = 1; px < tile - 1; px++) {
          const x = tx * tile + off + px;
          if (x < 0 || x >= size) continue;
          const speck = Math.round((hash(x, ty * tile + py, 11) - 0.5) * 16);
          const bevel = py === 1 || px === 1 ? 8 : py === tile - 2 || px === tile - 2 ? -9 : 0;
          const warm = hash(tx, ty, 41) > 0.65 ? 5 : 0;
          const r = THREE.MathUtils.clamp(54 + shade + speck + bevel + warm, 18, 92);
          const g = THREE.MathUtils.clamp(46 + shade + speck + bevel, 16, 80);
          const b = THREE.MathUtils.clamp(40 + shade + speck + bevel - warm, 14, 72);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(x, ty * tile + py, 1, 1);
        }
      }
    }
  }

  const tex = makeStrictPixelTex(canvas, true);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 6);
  return tex;
}

// Tavern half-timbered plaster & dark stone wall texture
export function createTavernWallTexture(repeatX = 5, repeatY = 2): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Bottom half dark stone masonry, top half aged warm tavern plaster
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = (hash(x, y, 71) - 0.5) * 18;
      if (y >= 56) {
        const row = Math.floor((y - 56) / 10);
        const ly = (y - 56) % 10;
        const off = row % 2 === 0 ? 0 : 12;
        const lx = (x + off) % 24;
        if (ly === 0 || lx === 0) {
          ctx.fillStyle = '#1b1613';
        } else {
          const brickTone = Math.round((hash(Math.floor((x + off) / 24), row, 88) - 0.5) * 16);
          const r = THREE.MathUtils.clamp(Math.round(58 + brickTone + n), 24, 96);
          const g = THREE.MathUtils.clamp(Math.round(50 + brickTone + n), 20, 84);
          const b = THREE.MathUtils.clamp(Math.round(44 + brickTone + n), 18, 76);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
        }
      } else {
        // Warm aged cream-ochre tavern plaster with subtle pixel grime
        const dirt = Math.max(0, y - 34) * 0.8;
        const dither = (x + y) % 2 === 0 ? 2 : -2;
        const r = THREE.MathUtils.clamp(Math.round(108 - dirt + n * 0.7 + dither), 48, 138);
        const g = THREE.MathUtils.clamp(Math.round(90 - dirt * 0.9 + n * 0.65 + dither), 40, 118);
        const b = THREE.MathUtils.clamp(Math.round(68 - dirt * 0.8 + n * 0.5), 30, 92);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Dark horizontal timber rail
  ctx.fillStyle = '#24170f';
  ctx.fillRect(0, 52, size, 6);
  ctx.fillStyle = '#382417';
  ctx.fillRect(0, 53, size, 2);

  const tex = makeStrictPixelTex(canvas, true);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

// Starry pixel night tavern leaded window pane
export function createNightWindowTexture(): THREE.CanvasTexture {
  const w = 48;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < h; y++) {
    const t = y / h;
    for (let x = 0; x < w; x++) {
      const r = Math.round(14 + t * 24);
      const g = Math.round(24 + t * 34);
      const b = Math.round(48 + t * 44);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Pixel crescent moon & stars
  ctx.fillStyle = '#e8e2be';
  ctx.fillRect(32, 10, 6, 8);
  ctx.fillRect(30, 12, 8, 4);
  ctx.fillStyle = '#182848';
  ctx.fillRect(34, 11, 5, 5);

  ctx.fillStyle = '#d4e6ff';
  const stars = [
    [8, 8],
    [18, 14],
    [12, 26],
    [26, 22],
    [40, 28],
    [6, 40],
    [22, 36],
  ];
  for (const [sx, sy] of stars) ctx.fillRect(sx, sy, 2, 2);

  // Subtle moonlight glow sill
  ctx.fillStyle = 'rgba(130, 180, 230, 0.16)';
  ctx.fillRect(0, 48, w, 16);

  // Dark leaded wood window mullions
  ctx.fillStyle = '#1b130e';
  ctx.fillRect(0, 0, w, 4);
  ctx.fillRect(0, h - 4, w, 4);
  ctx.fillRect(0, 0, 4, h);
  ctx.fillRect(w - 4, 0, 4, h);
  ctx.fillRect(w / 2 - 2, 0, 4, h);
  ctx.fillRect(0, 20, w, 3);
  ctx.fillRect(0, 42, w, 3);

  return makeStrictPixelTex(canvas, true);
}

// Heraldic guild tapestry pixel-art banner
export function createBannerTexture(primary: string, emblem: string): THREE.CanvasTexture {
  const w = 24;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven pixel texture
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Gold woven border
  ctx.fillStyle = emblem;
  ctx.fillRect(2, 2, w - 4, 2);
  ctx.fillRect(2, 2, 2, h - 6);
  ctx.fillRect(w - 4, 2, 2, h - 6);
  ctx.fillRect(2, h - 8, w - 4, 2);

  // Pixel sword/diamond crest in center
  ctx.fillRect(10, 14, 4, 18);
  ctx.fillRect(7, 20, 10, 3);
  ctx.fillRect(9, 12, 6, 3);
  ctx.fillRect(11, 32, 2, 4);

  return makeStrictPixelTex(canvas, true);
}

// Pixel-art surface patina texture (used on walnut easel backing etc.)
export function createMicroSurfaceTexture(
  hexBase: string,
  grainAmount = 18,
  seed = 1
): THREE.CanvasTexture {
  const size = 24;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const base = new THREE.Color(hexBase);
  const br = Math.round(base.r * 255);
  const bg = Math.round(base.g * 255);
  const bb = Math.round(base.b * 255);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = hash(x, y, seed) - 0.5;
      const d = Math.round(n * grainAmount * 2);
      const r = THREE.MathUtils.clamp(br + d, 0, 255);
      const g = THREE.MathUtils.clamp(bg + d, 0, 255);
      const b = THREE.MathUtils.clamp(bb + d, 0, 255);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return makeStrictPixelTex(canvas, true);
}

// Crisp pixel-art 3D Character Stat Sheet (NO ability scores or technical skills!)
export function createDetailedCharacterSheetTexture(
  profile: ProfileData
): THREE.CanvasTexture {
  const w = 368;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Rich warm mottled pixel-art parchment (matches reference scroll palette 1:1)
  const px = 4;
  for (let y = 0; y < h; y += px) {
    for (let x = 0; x < w; x += px) {
      const gx = x / px;
      const gy = y / px;
      const edgeDist = Math.min(x, w - px - x, y, h - px - y);
      const n = hash(gx, gy, 13);
      let col = '#ecbe75';
      if (edgeDist <= px) {
        // Irregular toasted outline rim
        col = n > 0.25 ? '#633312' : '#8f4c1e';
      } else if (edgeDist <= px * 2) {
        col = n > 0.5 ? '#b06428' : '#c97e38';
      } else if (edgeDist <= px * 4 && n > 0.45) {
        col = n > 0.78 ? '#c97e38' : '#dc994b';
      } else if (edgeDist <= px * 6 && n > 0.72) {
        col = '#dc994b';
      } else if (n > 0.82) {
        col = '#f2ca83';
      } else if (n < 0.14) {
        col = '#e3b063';
      } else if ((gx + gy) % 2 === 0 && n > 0.48) {
        col = '#f2ca83';
      }
      ctx.fillStyle = col;
      ctx.fillRect(x, y, px, px);
    }
  }

  // Torn pixel notch cutouts along edges (dark walnut backing tint shows through)
  for (let y = 16; y < h - 16; y += px) {
    if (hash(y, 1, 21) > 0.88) {
      ctx.fillStyle = '#342318';
      ctx.fillRect(0, y, px, px);
      ctx.fillStyle = '#633312';
      ctx.fillRect(px, y, px, px);
    }
    if (hash(y, 2, 23) > 0.88) {
      ctx.fillStyle = '#342318';
      ctx.fillRect(w - px, y, px, px);
      ctx.fillStyle = '#633312';
      ctx.fillRect(w - px * 2, y, px, px);
    }
  }
  for (let x = 16; x < w - 16; x += px) {
    if (hash(x, 3, 29) > 0.89) {
      ctx.fillStyle = '#342318';
      ctx.fillRect(x, 0, px, px);
      ctx.fillStyle = '#633312';
      ctx.fillRect(x, px, px, px);
    }
    if (hash(x, 4, 31) > 0.89) {
      ctx.fillStyle = '#342318';
      ctx.fillRect(x, h - px, px, px);
      ctx.fillStyle = '#633312';
      ctx.fillRect(x, h - px * 2, px, px);
    }
  }

  // Warm double ink inset rule
  ctx.fillStyle = '#8f4c1e';
  ctx.fillRect(16, 16, w - 32, 2);
  ctx.fillRect(16, h - 18, w - 32, 2);
  ctx.fillRect(16, 16, 2, h - 32);
  ctx.fillRect(w - 18, 16, 2, h - 32);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#6b2c1d';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('CHARACTER RECORD', w / 2, 39);

  ctx.fillStyle = '#1b1109';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(profile.name.toUpperCase(), w / 2, 70);

  ctx.fillStyle = '#5c391c';
  ctx.font = 'bold 10px monospace';
  ctx.fillText(profile.classLabel, w / 2, 89);

  ctx.fillStyle = '#78572f';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(`${profile.location} · ${profile.availability}`, w / 2, 105);

  ctx.fillStyle = '#4a2e18';
  ctx.fillRect(28, 116, w - 56, 3);
  ctx.fillStyle = '#a67932';
  ctx.fillRect(w / 2 - 10, 114, 20, 7);

  // Flowing sections with guaranteed breathing room
  let y = 138;
  const contentW = w - 56;
  ctx.textAlign = 'left';

  // Background
  ctx.fillStyle = '#6b2c1d';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('BACKGROUND', 28, y);
  ctx.fillStyle = '#8b683e';
  ctx.fillRect(28, y + 4, contentW, 2);
  ctx.fillStyle = '#24170c';
  ctx.font = 'bold 10px monospace';
  y = wrapText(ctx, profile.bio, 28, y + 19, contentW, 14) + 22;

  // Current Focus (ML & SWE)
  ctx.fillStyle = '#6b2c1d';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('FOCUS · ML & SWE', 28, y);
  ctx.fillStyle = '#8b683e';
  ctx.fillRect(28, y + 4, contentW, 2);
  ctx.fillStyle = '#24170c';
  ctx.font = 'bold 10px monospace';
  y = wrapText(ctx, profile.focus, 28, y + 19, contentW, 14) + 22;

  // Skills section (Python, TypeScript, Java, SQL, etc.)
  ctx.fillStyle = '#6b2c1d';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('SKILLS', 28, y);
  ctx.fillStyle = '#8b683e';
  ctx.fillRect(28, y + 4, contentW, 2);
  y += 19;

  profile.skillGroups.forEach((grp) => {
    ctx.fillStyle = '#5c391c';
    ctx.font = 'bold 9px monospace';
    const prefix = `${grp.category.toUpperCase()}: `;
    ctx.fillText(prefix, 28, y);
    const prefixW = ctx.measureText(prefix).width;
    ctx.fillStyle = '#1f130a';
    const line = grp.items.join(' · ');
    if (28 + prefixW + ctx.measureText(line).width <= w - 28) {
      ctx.fillText(line, 28 + prefixW, y);
      y += 15;
    } else {
      y = wrapText(ctx, line, 28, y + 12, contentW, 12) + 14;
    }
  });

  // Chronicle
  y += 10;
  ctx.fillStyle = '#6b2c1d';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('CHRONICLE', 28, y);
  ctx.fillStyle = '#8b683e';
  ctx.fillRect(28, y + 4, contentW, 2);
  y += 19;

  profile.experience.forEach((exp) => {
    ctx.fillStyle = '#1f130a';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(`${exp.role}`, 28, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6e4c2a';
    ctx.fillText(exp.period, w - 28, y);
    ctx.textAlign = 'left';
    y += 15;
  });

  ctx.fillStyle = '#4a2e18';
  ctx.fillRect(28, h - 38, contentW, 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2c1b0e';
  ctx.font = 'bold 9px monospace';
  ctx.fillText('mstephenpangan@gmail.com · stephenctrl', w / 2, h - 25);

  return makeStrictPixelTex(canvas, true);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (let i = 0; i < words.length; i++) {
    const test = line + words[i] + ' ';
    if (ctx.measureText(test).width > maxWidth && i > 0) {
      ctx.fillText(line.trim(), x, cy);
      line = words[i] + ' ';
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line.trim(), x, cy);
  return cy;
}

// Crisp pixel nameplate plaque
export function createDetailedNameplateTexture(
  name: string,
  accentHex: string,
  isLive = false
): THREE.CanvasTexture {
  const w = 384;
  const h = 76;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle drop shadow band
  ctx.fillStyle = 'rgba(8, 5, 3, 0.55)';
  ctx.fillRect(6, 8, w - 6, h - 8);

  // Deep espresso plaque body
  ctx.fillStyle = '#180f0a';
  ctx.fillRect(2, 2, w - 8, h - 8);

  // Brass outer frame + archetype accent inner top/left edge
  ctx.strokeStyle = '#c89b4f';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 12, h - 12);

  ctx.fillStyle = accentHex;
  ctx.fillRect(6, 6, 12, h - 16);

  const clean = name.replace(/[_-]+/g, ' ').toUpperCase();
  const label = clean.length > 16 ? clean.slice(0, 15) + '…' : clean;

  ctx.fillStyle = '#f8ecd0';
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textX = isLive ? w / 2 - 10 : w / 2 + 4;
  ctx.fillText(label, textX, h / 2 - 1);

  if (isLive) {
    // Crisp emerald live indicator dot for deployed apps
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(w - 30, h / 2 - 2, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Pixelated dithered contact shadow (blocky 16x16 shadow grid!)
export function createDetailedContactShadowTexture(): THREE.CanvasTexture {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2 - 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot((x - half) / (size / 2), (y - half) / (size / 2));
      if (d < 0.55) {
        ctx.fillStyle = 'rgba(5, 4, 3, 0.78)';
        ctx.fillRect(x, y, 1, 1);
      } else if (d < 0.85 && (x + y) % 2 === 0) {
        ctx.fillStyle = 'rgba(6, 5, 4, 0.48)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return makeStrictPixelTex(canvas, true);
}
