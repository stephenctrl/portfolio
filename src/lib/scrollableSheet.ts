import * as THREE from 'three';
import type { ProfileData } from '../types/portfolio';

export interface SheetContactHit {
  label: string;
  value: string;
  href: string;
  topPx: number;
  bottomPx: number;
  leftPx: number;
  rightPx: number;
}

export interface ScrollableSheetController {
  contentTexture: THREE.CanvasTexture;
  frameTexture: THREE.CanvasTexture;
  overlayGroup: THREE.Group;
  getScrollRatio: () => number;
  getScrollTop: () => number;
  getMaxScroll: () => number;
  isInteractive: () => boolean;
  setInteractive: (active: boolean) => void;
  setHoveredHref: (href: string | null) => boolean;
  scrollBy: (deltaPx: number) => boolean;
  setScrollTop: (y: number) => boolean;
  step: (dt: number) => boolean;
  hitTestContact: (u: number, v: number) => SheetContactHit | null;
  refreshFonts: () => void;
  dispose: () => void;
}

const SHEET_W = 1024;
const VIEW_H = 1338; // Exact aspect ratio matching PlaneGeometry(3.92, 5.12)
const SHEET_TEX_SCALE = 1.5; // 1536x2007 viewport pixels -> razor-sharp typography with zero scroll upload
export const SHEET_WORLD_W = 3.92;
export const SHEET_WORLD_H = 5.12;
const PAD_X = 76;
const CONTENT_W = SHEET_W - PAD_X * 2;
const INNER_TOP = 32;
const INNER_BOTTOM = VIEW_H - 32;
const INNER_LEFT = 32;
const INNER_RIGHT = SHEET_W - 32;

function hash(x: number, y: number, seed = 13): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function paintParchmentBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#e2b268';
  ctx.fillRect(0, 0, w, h);

  // Subtle crisp pixel-mottled grain tile (rendered & uploaded ONCE!)
  const px = 8;
  for (let y = 0; y < h; y += px) {
    const gy = y / px;
    for (let x = 0; x < w; x += px) {
      const gx = x / px;
      const n = hash(gx, gy, 13);
      if (n > 0.8) {
        ctx.fillStyle = '#ebc17b';
        ctx.fillRect(x, y, px, px);
      } else if (n < 0.14) {
        ctx.fillStyle = '#d7a257';
        ctx.fillRect(x, y, px, px);
      } else if ((gx + gy) % 2 === 0 && n > 0.5) {
        ctx.fillStyle = '#e7bc74';
        ctx.fillRect(x, y, px, px);
      }
    }
  }
}

function paintParchmentEdgeFrame(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  const px = 8;

  // Opaque top & bottom parchment clip bands so scrolling ink glides smoothly underneath
  ctx.fillStyle = '#e2b268';
  ctx.fillRect(0, 0, w, INNER_TOP + 12);
  ctx.fillRect(0, INNER_BOTTOM - 52, w, h - (INNER_BOTTOM - 52));
  ctx.fillRect(0, 0, 20, h);
  ctx.fillRect(w - 20, 0, 20, h);

  // Feathered parchment fade (alpha gradient!) below top clip band and above bottom lip margin
  const topFade = ctx.createLinearGradient(0, INNER_TOP + 12, 0, INNER_TOP + 54);
  topFade.addColorStop(0, 'rgba(226, 178, 104, 1)');
  topFade.addColorStop(0.35, 'rgba(226, 178, 104, 0.78)');
  topFade.addColorStop(1, 'rgba(226, 178, 104, 0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(16, INNER_TOP + 12, w - 32, 42);

  const botFade = ctx.createLinearGradient(0, INNER_BOTTOM - 96, 0, INNER_BOTTOM - 52);
  botFade.addColorStop(0, 'rgba(226, 178, 104, 0)');
  botFade.addColorStop(0.65, 'rgba(226, 178, 104, 0.78)');
  botFade.addColorStop(1, 'rgba(226, 178, 104, 1)');
  ctx.fillStyle = botFade;
  ctx.fillRect(16, INNER_BOTTOM - 96, w - 32, 44);

  // Toasted pixel rim along all 4 outer edges (stays pinned on easel while ink scrolls!)
  for (let y = 0; y < h; y += px) {
    const leftEdge = hash(0, y / px, 17);
    ctx.fillStyle = leftEdge > 0.25 ? '#633312' : '#8f4c1e';
    ctx.fillRect(0, y, px, px);
    ctx.fillStyle = leftEdge > 0.5 ? '#b06428' : '#c97e38';
    ctx.fillRect(px, y, px, px);
    if (leftEdge > 0.48) {
      ctx.fillStyle = 'rgba(201, 126, 56, 0.58)';
      ctx.fillRect(px * 2, y, px, px);
    }

    const rightEdge = hash(9, y / px, 19);
    ctx.fillStyle = rightEdge > 0.25 ? '#633312' : '#8f4c1e';
    ctx.fillRect(w - px, y, px, px);
    ctx.fillStyle = rightEdge > 0.5 ? '#b06428' : '#c97e38';
    ctx.fillRect(w - px * 2, y, px, px);
    if (rightEdge > 0.48) {
      ctx.fillStyle = 'rgba(201, 126, 56, 0.58)';
      ctx.fillRect(w - px * 3, y, px, px);
    }

    if (y >= 40 && y < h - 40) {
      if (hash(y, 1, 21) > 0.9) {
        ctx.fillStyle = '#342318';
        ctx.fillRect(0, y, px, px);
        ctx.fillStyle = '#633312';
        ctx.fillRect(px, y, px, px);
      }
      if (hash(y, 2, 23) > 0.9) {
        ctx.fillStyle = '#342318';
        ctx.fillRect(w - px, y, px, px);
        ctx.fillStyle = '#633312';
        ctx.fillRect(w - px * 2, y, px, px);
      }
    }
  }

  for (let x = 0; x < w; x += px) {
    const topEdge = hash(x / px, 0, 25);
    ctx.fillStyle = topEdge > 0.25 ? '#633312' : '#8f4c1e';
    ctx.fillRect(x, 0, px, px);
    ctx.fillStyle = topEdge > 0.5 ? '#b06428' : '#c97e38';
    ctx.fillRect(x, px, px, px);
    if (topEdge > 0.48) {
      ctx.fillStyle = 'rgba(201, 126, 56, 0.58)';
      ctx.fillRect(x, px * 2, px, px);
    }

    const botEdge = hash(x / px, 7, 27);
    ctx.fillStyle = botEdge > 0.25 ? '#633312' : '#8f4c1e';
    ctx.fillRect(x, h - px, px, px);
    ctx.fillStyle = botEdge > 0.5 ? '#b06428' : '#c97e38';
    ctx.fillRect(x, h - px * 2, px, px);
    if (botEdge > 0.48) {
      ctx.fillStyle = 'rgba(201, 126, 56, 0.58)';
      ctx.fillRect(x, h - px * 3, px, px);
    }
  }

  // Soft warm vignette framing top and bottom of the reading window
  const topVignette = ctx.createLinearGradient(0, 16, 0, 68);
  topVignette.addColorStop(0, 'rgba(115, 56, 18, 0.42)');
  topVignette.addColorStop(1, 'rgba(115, 56, 18, 0)');
  ctx.fillStyle = topVignette;
  ctx.fillRect(16, 16, w - 32, 52);

  const botVignette = ctx.createLinearGradient(0, h - 68, 0, h - 16);
  botVignette.addColorStop(0, 'rgba(115, 56, 18, 0)');
  botVignette.addColorStop(1, 'rgba(115, 56, 18, 0.42)');
  ctx.fillStyle = botVignette;
  ctx.fillRect(16, h - 68, w - 32, 52);

  // Crisp double warm-umber ink border
  ctx.strokeStyle = '#6f3a15';
  ctx.lineWidth = 4;
  ctx.strokeRect(INNER_LEFT, INNER_TOP, INNER_RIGHT - INNER_LEFT, INNER_BOTTOM - INNER_TOP);
}

function drawDiamondDivider(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  ctx.fillStyle = '#633312';
  ctx.fillRect(x, y + 4, w, 4);
  for (let cx = x + 16; cx < x + w - 16; cx += 40) {
    ctx.fillStyle = '#8f4c1e';
    ctx.fillRect(cx - 5, y, 10, 12);
    ctx.fillStyle = '#dc994b';
    ctx.fillRect(cx - 2, y + 3, 4, 6);
  }
}

function drawDashedRule(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  for (let cx = x; cx < x + w - 12; cx += 24) {
    ctx.fillStyle = '#8f4c1e';
    ctx.fillRect(cx, y, 14, 3);
  }
}

function measureWrappedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const lines = measureWrappedLines(ctx, text, maxWidth);
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], x, y + i * lineHeight);
  }
  return y + lines.length * lineHeight;
}

export function createScrollableSheetController(
  profile: ProfileData,
  maxAnisotropy = 4
): ScrollableSheetController {
  // 1. Static toasted edge frame + feathered clip bands (uploaded ONCE at 1.5x!)
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = Math.round(SHEET_W * SHEET_TEX_SCALE);
  frameCanvas.height = Math.round(VIEW_H * SHEET_TEX_SCALE);
  const frameCtx = frameCanvas.getContext('2d')!;
  frameCtx.scale(SHEET_TEX_SCALE, SHEET_TEX_SCALE);
  paintParchmentEdgeFrame(frameCtx, SHEET_W, VIEW_H);

  const frameTexture = new THREE.CanvasTexture(frameCanvas);
  frameTexture.colorSpace = THREE.SRGBColorSpace;
  frameTexture.magFilter = THREE.LinearFilter;
  frameTexture.minFilter = THREE.LinearMipmapLinearFilter;
  frameTexture.generateMipmaps = true;
  frameTexture.anisotropy = Math.min(8, maxAnisotropy);

  // 2. Full scrollable parchment canvas (uploaded ONCE at 1.5x; scrolling moves ONLY contentTexture.offset.y!)
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = Math.round(SHEET_W * SHEET_TEX_SCALE);
  fullCanvas.height = Math.round(VIEW_H * SHEET_TEX_SCALE);

  const contentTexture = new THREE.CanvasTexture(fullCanvas);
  contentTexture.colorSpace = THREE.SRGBColorSpace;
  contentTexture.magFilter = THREE.LinearFilter;
  contentTexture.minFilter = THREE.LinearMipmapLinearFilter;
  contentTexture.generateMipmaps = true;
  contentTexture.wrapS = THREE.ClampToEdgeWrapping;
  contentTexture.wrapT = THREE.ClampToEdgeWrapping;
  contentTexture.anisotropy = Math.min(8, maxAnisotropy);

  // 3. Zero-upload 3D overlay quads for scrollbar, hint label, and card hover highlight
  const overlayGroup = new THREE.Group();
  const trackPxTop = INNER_TOP + 22;
  const trackPxH = INNER_BOTTOM - INNER_TOP - 86;
  const trackPxX = INNER_RIGHT - 12;
  const pxToWorldX = SHEET_WORLD_W / SHEET_W;
  const pxToWorldY = SHEET_WORLD_H / VIEW_H;

  const trackW = 8 * pxToWorldX;
  const trackH = trackPxH * pxToWorldY;
  const trackX = (trackPxX / SHEET_W - 0.5) * SHEET_WORLD_W;
  const trackCenterY = (0.5 - (trackPxTop + trackPxH / 2) / VIEW_H) * SHEET_WORLD_H;

  const trackMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(trackW, trackH),
    new THREE.MeshBasicMaterial({
      color: 0x6f3a15,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    })
  );
  trackMesh.position.set(trackX, trackCenterY, 0.008);
  trackMesh.visible = false;
  trackMesh.renderOrder = 3;
  overlayGroup.add(trackMesh);

  const thumbMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(trackW, 0.5),
    new THREE.MeshBasicMaterial({
      color: 0x6f3a15,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  thumbMesh.position.set(trackX, trackCenterY, 0.009);
  thumbMesh.visible = false;
  thumbMesh.renderOrder = 4;
  overlayGroup.add(thumbMesh);

  // Contact-card hover highlight quad (repositioned with floats — ZERO canvas redraw!)
  const hoverCardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xfff0c2,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  hoverCardMesh.visible = false;
  hoverCardMesh.renderOrder = 1;
  overlayGroup.add(hoverCardMesh);

  // Bottom "↓ SCROLL TO READ MORE" tiny static canvas quad (uploaded once at 2x!)
  const hintCanvas = document.createElement('canvas');
  hintCanvas.width = 840;
  hintCanvas.height = 88;
  const hintTexture = new THREE.CanvasTexture(hintCanvas);
  hintTexture.colorSpace = THREE.SRGBColorSpace;
  hintTexture.magFilter = THREE.LinearFilter;
  hintTexture.minFilter = THREE.LinearMipmapLinearFilter;
  hintTexture.generateMipmaps = true;
  hintTexture.anisotropy = Math.min(8, maxAnisotropy);

  const hintMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(420 * pxToWorldX, 44 * pxToWorldY),
    new THREE.MeshBasicMaterial({
      map: hintTexture,
      transparent: true,
      depthWrite: false,
    })
  );
  hintMesh.position.set(0, (0.5 - (INNER_BOTTOM - 26) / VIEW_H) * SHEET_WORLD_H, 0.009);
  hintMesh.visible = false;
  hintMesh.renderOrder = 4;
  overlayGroup.add(hintMesh);

  let contactHits: SheetContactHit[] = [];
  let totalH = VIEW_H;
  let maxScroll = 0;
  let scrollTop = 0;
  let targetScrollTop = 0;
  let interactive = false;
  let hoveredHref: string | null = null;
  let disposed = false;

  const fontDisplay = '"Pixelify Sans", "JetBrains Mono", monospace';
  const fontMono = '"JetBrains Mono", monospace';
  const fontLabel = '"Silkscreen", "JetBrains Mono", monospace';

  function paintHint() {
    const hctx = hintCanvas.getContext('2d')!;
    hctx.setTransform(1, 0, 0, 1, 0, 0);
    hctx.clearRect(0, 0, hintCanvas.width, hintCanvas.height);
    hctx.scale(2, 2);
    hctx.textAlign = 'center';
    hctx.textBaseline = 'middle';
    hctx.fillStyle = '#47150a';
    hctx.font = `700 17px ${fontLabel}`;
    hctx.fillText('↓ SCROLL TO READ MORE', 210, 22);
    hintTexture.needsUpdate = true;
  }

  function applyUvAndOverlays() {
    if (disposed) return;
    // Pure GPU UV shift — 0 CPU drawImage, 0 texture upload, 0 mipmap rebuild!
    const repeatY = Math.min(1, VIEW_H / totalH);
    contentTexture.repeat.set(1, repeatY);
    contentTexture.offset.set(0, Math.max(0, 1 - (scrollTop + VIEW_H) / totalH));

    const showScroll = interactive && maxScroll > 4;
    trackMesh.visible = showScroll;
    thumbMesh.visible = showScroll;
    hintMesh.visible = showScroll && scrollTop < maxScroll - 24;

    if (showScroll) {
      const thumbRatio = Math.max(64 / trackPxH, Math.min(1, VIEW_H / totalH));
      const thumbPxH = Math.round(trackPxH * thumbRatio);
      const scrollRatio = maxScroll > 0 ? scrollTop / maxScroll : 0;
      const thumbTopPx = trackPxTop + (trackPxH - thumbPxH) * scrollRatio;
      const thumbCenterY = (0.5 - (thumbTopPx + thumbPxH / 2) / VIEW_H) * SHEET_WORLD_H;
      thumbMesh.scale.set(1, (thumbPxH * pxToWorldY) / 0.5, 1);
      thumbMesh.position.y = thumbCenterY;
    }

    // Update contact card hover quad in 3D space
    if (interactive && hoveredHref) {
      const hit = contactHits.find((h) => h.href === hoveredHref);
      if (hit) {
        const visTop = Math.max(INNER_TOP + 12, hit.topPx - scrollTop);
        const visBot = Math.min(INNER_BOTTOM - 52, hit.bottomPx - scrollTop);
        if (visBot > visTop + 4) {
          const w = (hit.rightPx - hit.leftPx) * pxToWorldX;
          const h = (visBot - visTop) * pxToWorldY;
          const cx = ((hit.leftPx + hit.rightPx) / 2 / SHEET_W - 0.5) * SHEET_WORLD_W;
          const cy = (0.5 - (visTop + visBot) / 2 / VIEW_H) * SHEET_WORLD_H;
          hoverCardMesh.scale.set(w, h, 1);
          hoverCardMesh.position.set(cx, cy, 0.004);
          hoverCardMesh.visible = true;
        } else {
          hoverCardMesh.visible = false;
        }
      } else {
        hoverCardMesh.visible = false;
      }
    } else {
      hoverCardMesh.visible = false;
    }
  }

  function buildFullSheet() {
    if (disposed) return;
    paintHint();

    const measureCtx = fullCanvas.getContext('2d')!;
    measureCtx.setTransform(1, 0, 0, 1, 0, 0);
    measureCtx.textBaseline = 'top';

    // Pass 1: compute total height accurately
    let y = 84;
    y += 34 + 68 + 36 + 28 + 44 + 46;

    measureCtx.font = `500 28px ${fontDisplay}`;
    y += 56 + measureWrappedLines(measureCtx, profile.bio, CONTENT_W).length * 40 + 34;

    measureCtx.font = `500 28px ${fontDisplay}`;
    y += 56 + measureWrappedLines(measureCtx, profile.focus, CONTENT_W).length * 40 + 38;

    y += 56;
    for (const group of profile.skillGroups) {
      measureCtx.font = `600 25px ${fontDisplay}`;
      const itemLines = measureWrappedLines(measureCtx, group.items.join(' · '), CONTENT_W - 44).length;
      y += 22 + 26 + itemLines * 34 + 20 + 18;
    }

    y += 14 + 30;

    y += 56;
    profile.experience.forEach((exp, idx) => {
      measureCtx.font = `500 25px ${fontDisplay}`;
      const sumLines = measureWrappedLines(measureCtx, exp.summary, CONTENT_W).length;
      y += 36 + 30 + sumLines * 35 + 18;
      if (idx < profile.experience.length - 1) y += 24;
    });

    y += 22 + 30;

    y += 56;
    y += profile.contact.length * (92 + 18);
    y += 164;

    totalH = Math.max(VIEW_H, Math.ceil(y));
    fullCanvas.height = Math.round(totalH * SHEET_TEX_SCALE);
    const ctx = fullCanvas.getContext('2d')!;
    ctx.setTransform(SHEET_TEX_SCALE, 0, 0, SHEET_TEX_SCALE, 0, 0);
    ctx.textBaseline = 'top';
    paintParchmentBackground(ctx, SHEET_W, totalH);

    // Pass 2: crisp ink layout matching the tabletop D&D scroll aesthetic
    contactHits = [];
    y = 84;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#4a150b';
    ctx.font = `700 19px ${fontLabel}`;
    ctx.fillText('CHARACTER RECORD', SHEET_W / 2, y);
    y += 34;

    ctx.fillStyle = '#0e0602';
    ctx.font = `700 62px ${fontDisplay}`;
    ctx.fillText(profile.name.toUpperCase(), SHEET_W / 2, y);
    y += 68;

    ctx.fillStyle = '#2d1607';
    ctx.font = `700 26px ${fontDisplay}`;
    ctx.fillText(profile.fullName, SHEET_W / 2, y);
    y += 36;

    ctx.fillStyle = '#3a1604';
    ctx.font = `700 18px ${fontLabel}`;
    ctx.fillText(profile.title.toUpperCase(), SHEET_W / 2, y);
    y += 28;

    ctx.fillStyle = '#45280d';
    ctx.font = `700 16px ${fontLabel}`;
    ctx.fillText(`${profile.location} · ${profile.availability}`.toUpperCase(), SHEET_W / 2, y);
    y += 44;

    drawDiamondDivider(ctx, PAD_X, y, CONTENT_W);
    y += 46;

    ctx.textAlign = 'left';

    const drawSectionHeading = (title: string) => {
      ctx.fillStyle = '#451209';
      ctx.font = `700 31px ${fontDisplay}`;
      ctx.fillText(title, PAD_X, y);
      y += 36;
      ctx.fillStyle = '#5e2e0f';
      ctx.fillRect(PAD_X, y, CONTENT_W, 4);
      ctx.fillStyle = 'rgba(248, 218, 156, 0.58)';
      ctx.fillRect(PAD_X, y + 4, CONTENT_W, 2);
      y += 20;
    };

    drawSectionHeading('BACKGROUND');
    ctx.fillStyle = '#120802';
    ctx.font = `600 28px ${fontDisplay}`;
    y = drawWrappedText(ctx, profile.bio, PAD_X, y, CONTENT_W, 40) + 34;

    drawSectionHeading('CURRENT FOCUS');
    ctx.fillStyle = '#120802';
    ctx.font = `600 28px ${fontDisplay}`;
    y = drawWrappedText(ctx, profile.focus, PAD_X, y, CONTENT_W, 40) + 38;

    drawSectionHeading('SKILLS & PROFICIENCIES');
    for (const group of profile.skillGroups) {
      ctx.font = `600 25px ${fontDisplay}`;
      const lines = measureWrappedLines(ctx, group.items.join(' · '), CONTENT_W - 44);
      const cardH = 22 + 26 + lines.length * 34 + 20;

      ctx.fillStyle = 'rgba(235, 193, 123, 0.78)';
      ctx.fillRect(PAD_X, y, CONTENT_W, cardH);
      ctx.strokeStyle = '#5e2e0f';
      ctx.lineWidth = 3.2;
      ctx.strokeRect(PAD_X, y, CONTENT_W, cardH);
      ctx.fillStyle = 'rgba(248, 218, 156, 0.65)';
      ctx.fillRect(PAD_X + 3, y + 3, CONTENT_W - 6, 3);

      ctx.fillStyle = '#520e09';
      ctx.font = `700 17px ${fontLabel}`;
      ctx.fillText(group.category.toUpperCase(), PAD_X + 22, y + 18);

      ctx.fillStyle = '#120802';
      ctx.font = `600 25px ${fontDisplay}`;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], PAD_X + 22, y + 48 + i * 34);
      }
      y += cardH + 18;
    }

    y += 14;
    drawDashedRule(ctx, PAD_X, y, CONTENT_W);
    y += 30;

    drawSectionHeading('CHRONICLE & EXPERIENCE');
    profile.experience.forEach((exp, idx) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0e0602';
      ctx.font = `700 29px ${fontDisplay}`;
      ctx.fillText(exp.role, PAD_X, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#520e09';
      ctx.font = `700 16px ${fontLabel}`;
      ctx.fillText(exp.period.toUpperCase(), PAD_X + CONTENT_W, y + 6);

      ctx.textAlign = 'left';
      y += 36;
      ctx.fillStyle = '#3a1604';
      ctx.font = `700 22px ${fontDisplay}`;
      ctx.fillText(exp.org, PAD_X, y);
      y += 30;

      ctx.fillStyle = '#120802';
      ctx.font = `600 25px ${fontDisplay}`;
      y = drawWrappedText(ctx, exp.summary, PAD_X, y, CONTENT_W, 35) + 18;

      if (idx < profile.experience.length - 1) {
        drawDashedRule(ctx, PAD_X, y, CONTENT_W);
        y += 24;
      }
    });

    y += 22;
    drawDashedRule(ctx, PAD_X, y, CONTENT_W);
    y += 30;

    drawSectionHeading('SEND A RAVEN · CONTACT');
    for (const link of profile.contact) {
      const cardH = 92;
      ctx.fillStyle = 'rgba(235, 193, 123, 0.82)';
      ctx.fillRect(PAD_X, y, CONTENT_W, cardH);
      ctx.strokeStyle = '#5e2e0f';
      ctx.lineWidth = 3.2;
      ctx.strokeRect(PAD_X, y, CONTENT_W, cardH);
      ctx.fillStyle = 'rgba(248, 218, 156, 0.72)';
      ctx.fillRect(PAD_X + 3, y + 3, CONTENT_W - 6, 3);

      ctx.fillStyle = '#520e09';
      ctx.font = `700 17px ${fontLabel}`;
      ctx.fillText(link.label.toUpperCase(), PAD_X + 24, y + 18);

      ctx.fillStyle = '#0e0602';
      ctx.font = `700 24px ${fontMono}`;
      ctx.fillText(link.value, PAD_X + 24, y + 48);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#520e09';
      ctx.font = `700 16px ${fontLabel}`;
      ctx.fillText('OPEN ↗', PAD_X + CONTENT_W - 22, y + 20);
      ctx.textAlign = 'left';

      contactHits.push({
        label: link.label,
        value: link.value,
        href: link.href,
        topPx: y,
        bottomPx: y + cardH,
        leftPx: PAD_X,
        rightPx: PAD_X + CONTENT_W,
      });

      y += cardH + 18;
    }

    maxScroll = Math.max(0, totalH - VIEW_H);
    scrollTop = THREE.MathUtils.clamp(scrollTop, 0, maxScroll);
    targetScrollTop = THREE.MathUtils.clamp(targetScrollTop, 0, maxScroll);
    contentTexture.needsUpdate = true;
    applyUvAndOverlays();
  }

  buildFullSheet();

  return {
    contentTexture,
    frameTexture,
    overlayGroup,
    getScrollRatio: () => (maxScroll > 0 ? scrollTop / maxScroll : 0),
    getScrollTop: () => scrollTop,
    getMaxScroll: () => maxScroll,
    isInteractive: () => interactive,
    setInteractive: (active: boolean) => {
      if (interactive === active) return;
      interactive = active;
      if (!active) {
        hoveredHref = null;
        targetScrollTop = 0;
      }
      applyUvAndOverlays();
    },
    setHoveredHref: (href: string | null) => {
      if (hoveredHref === href) return false;
      hoveredHref = href;
      applyUvAndOverlays();
      return true;
    },
    scrollBy: (deltaPx: number) => {
      const next = THREE.MathUtils.clamp(targetScrollTop + deltaPx, 0, maxScroll);
      if (Math.abs(next - targetScrollTop) < 0.1) return false;
      targetScrollTop = next;
      return true;
    },
    setScrollTop: (y: number) => {
      const next = THREE.MathUtils.clamp(y, 0, maxScroll);
      if (Math.abs(next - scrollTop) < 0.5 && Math.abs(next - targetScrollTop) < 0.5) return false;
      scrollTop = next;
      targetScrollTop = next;
      applyUvAndOverlays();
      return true;
    },
    step: (dt: number) => {
      const diff = targetScrollTop - scrollTop;
      if (Math.abs(diff) < 0.4) {
        if (scrollTop !== targetScrollTop) {
          scrollTop = targetScrollTop;
          applyUvAndOverlays();
        }
        return false;
      }
      scrollTop = THREE.MathUtils.damp(scrollTop, targetScrollTop, 18, dt);
      applyUvAndOverlays();
      return true;
    },
    hitTestContact: (u: number, v: number) => {
      // Because sheetFront uses contentTexture with repeat/offset, raycaster UV.y on PlaneGeometry
      // returns local plane UV if we use the static frame/hitbox OR compute from world/local point!
      const xPx = u * SHEET_W;
      const viewY = (1 - v) * VIEW_H;
      if (viewY < INNER_TOP + 12 || viewY > INNER_BOTTOM - 52) return null;
      const yPx = viewY + scrollTop;
      for (const hit of contactHits) {
        if (xPx >= hit.leftPx && xPx <= hit.rightPx && yPx >= hit.topPx && yPx <= hit.bottomPx) {
          return hit;
        }
      }
      return null;
    },
    refreshFonts: () => {
      buildFullSheet();
    },
    dispose: () => {
      disposed = true;
      contentTexture.dispose();
      frameTexture.dispose();
      hintTexture.dispose();
      overlayGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      });
    },
  };
}
