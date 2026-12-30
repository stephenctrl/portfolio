import * as THREE from 'three';
import type { PieceArchetype, ProjectRepo } from '../types/portfolio';
import { getProjectHighlight } from '../data/projectHighlights';
import { ARCHETYPE_META } from './miniatures';
import {
  getPreviewSourceLabel,
  resolveLocalPreviewPath,
  shouldDisplayPreviewImage,
} from './repoPreviews';

export const QUEST_CARD_W = 2.72;
export const QUEST_CARD_H = 3.24;
const CARD_DEPTH = 0.095;
const TEX_W = 1088;
const TEX_H = 1296;

export interface QuestCard3DController {
  root: THREE.Group;
  hitMesh: THREE.Mesh;
  isOpen: () => boolean;
  open: (
    repo: ProjectRepo,
    archetype: PieceArchetype,
    index: number,
    total: number,
    fromWorldPos: THREE.Vector3,
    targetPos: THREE.Vector3,
    targetQuat: THREE.Quaternion,
    onImageReady?: () => void
  ) => void;
  updateTarget: (targetPos: THREE.Vector3, targetQuat: THREE.Quaternion) => void;
  close: () => void;
  step: (dt: number) => boolean;
  dispose: () => void;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short' });
}

function formatSize(kb?: number): string {
  if (!kb || kb <= 0) return '—';
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  const consumed = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const remaining = words.slice(consumed).join(' ');
  if (remaining) {
    let last = remaining;
    while (ctx.measureText(last).width > maxWidth && last.length > 3) {
      last = last.slice(0, -2).trimEnd() + '…';
    }
    lines.push(last);
  } else if (line) {
    lines.push(line);
  }
  return lines.slice(0, maxLines);
}

function drawBrassDivider(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  ctx.fillStyle = '#8b5e2d';
  ctx.fillRect(x, y + 3, w, 3);
  ctx.fillStyle = '#c89a49';
  ctx.fillRect(x + w / 2 - 14, y, 28, 9);
  ctx.fillStyle = '#f8e6bd';
  ctx.fillRect(x + w / 2 - 6, y + 2, 12, 5);
}

function drawFallbackStage(
  ctx: CanvasRenderingContext2D,
  repo: ProjectRepo,
  archetype: PieceArchetype,
  sx: number,
  sy: number,
  sw: number,
  sh: number
) {
  const meta = ARCHETYPE_META[archetype];
  ctx.fillStyle = '#1e140e';
  ctx.fillRect(sx, sy, sw, sh);

  // Subtle recessed inner brass frame
  ctx.strokeStyle = '#6f4a24';
  ctx.lineWidth = 4;
  ctx.strokeRect(sx + 20, sy + 20, sw - 40, sh - 40);

  // Accent corner bar
  ctx.fillStyle = meta.colorHex;
  ctx.fillRect(sx + 20, sy + 20, 14, sh - 40);

  // Top meta row
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#f2ca83';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(meta.label.toUpperCase(), sx + 58, sy + 46);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#cbb796';
  ctx.fillText((repo.language || 'SOURCE').toUpperCase(), sx + sw - 44, sy + 46);

  // Center repo name
  ctx.textAlign = 'left';
  ctx.font = '700 66px "Pixelify Sans", "JetBrains Mono", monospace';
  ctx.fillStyle = '#faf0da';
  const title = repo.name.length > 18 ? repo.name.slice(0, 17) + '…' : repo.name;
  ctx.fillText(title, sx + 58, sy + 186);

  // Recruiter-friendly metadata line (avoids repeating the full Quest Brief printed below)
  const createdYear = repo.created_at ? new Date(repo.created_at).getFullYear() : '';
  const metaParts = [
    repo.language || 'Source Code',
    createdYear && !Number.isNaN(createdYear) ? String(createdYear) : '',
    repo.license ? `${repo.license} License` : '',
  ].filter(Boolean);
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#cbb796';
  ctx.fillText(metaParts.join('  ·  '), sx + 58, sy + 274);

  // Bottom tag
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#c89b4f';
  ctx.textAlign = 'left';
  ctx.fillText('SCREENSHOT COMING SOON', sx + 58, sy + sh - 66);
}

function drawQuestCardCanvas(
  canvas: HTMLCanvasElement,
  repo: ProjectRepo,
  archetype: PieceArchetype,
  index: number,
  total: number,
  loadedImage: HTMLImageElement | null
) {
  const ctx = canvas.getContext('2d')!;
  const meta = ARCHETYPE_META[archetype];
  const isLive = Boolean(repo.homepage && /^https?:\/\//i.test(repo.homepage));
  const showRealImage = Boolean(loadedImage && shouldDisplayPreviewImage(repo));

  // Warm crisp printed parchment surface
  ctx.fillStyle = '#f3e8d2';
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Crisp subtle double-ink border framing the card face
  ctx.strokeStyle = '#6d441f';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, TEX_W - 36, TEX_H - 36);
  ctx.strokeStyle = '#b9904c';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, TEX_W - 64, TEX_H - 64);

  const padX = 64;
  const contentW = TEX_W - padX * 2;

  // Eyebrow meta bar
  ctx.fillStyle = meta.colorHex;
  ctx.fillRect(padX, 66, 20, 20);
  ctx.strokeStyle = '#2c1507';
  ctx.lineWidth = 3;
  ctx.strokeRect(padX, 66, 20, 20);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#6e1e19';
  const eyebrow = `${meta.label.toUpperCase()}${repo.language ? ' · ' + repo.language.toUpperCase() : ''}`;
  ctx.fillText(eyebrow, padX + 34, 77);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#4e2f16';
  ctx.fillText(`QUEST ${index + 1} / ${total}`, TEX_W - padX, 77);

  // Main repository title
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '700 62px "Pixelify Sans", "JetBrains Mono", monospace';
  ctx.fillStyle = '#140c07';
  const titleText = repo.name.length > 21 ? repo.name.slice(0, 20) + '…' : repo.name;
  ctx.fillText(titleText, padX, 108);

  if (isLive) {
    ctx.textAlign = 'right';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#166534';
    ctx.fillText('● LIVE APP', TEX_W - padX, 128);
  }

  drawBrassDivider(ctx, padX, 188, contentW);

  // Framed 16:9 preview stage (sized slightly compact so optional highlights breathe cleanly above the ledger)
  const stageW = 840;
  const stageH = Math.round((stageW * 9) / 16);
  const stageX = Math.round(padX + (contentW - stageW) / 2);
  const stageY = 212;

  ctx.fillStyle = '#1b110b';
  ctx.fillRect(stageX - 6, stageY - 6, stageW + 12, stageH + 12);

  if (showRealImage && loadedImage) {
    // Cover-crop cleanly anchored to top edge so headers/nav stay crisp
    const srcRatio = loadedImage.naturalWidth / Math.max(1, loadedImage.naturalHeight);
    const dstRatio = stageW / stageH;
    let sx = 0;
    let sy = 0;
    let sw = loadedImage.naturalWidth;
    let sh = loadedImage.naturalHeight;
    if (srcRatio > dstRatio) {
      sw = sh * dstRatio;
      sx = (loadedImage.naturalWidth - sw) / 2;
    } else if (srcRatio < dstRatio) {
      sh = sw / dstRatio;
      sy = 0;
    }
    ctx.drawImage(loadedImage, sx, sy, sw, sh, stageX, stageY, stageW, stageH);
  } else {
    drawFallbackStage(ctx, repo, archetype, stageX, stageY, stageW, stageH);
  }

  ctx.strokeStyle = '#9b6c30';
  ctx.lineWidth = 4;
  ctx.strokeRect(stageX - 2, stageY - 2, stageW + 4, stageH + 4);

  // Preview source caption right below image (never overlaps UI!)
  const captionY = stageY + stageH + 18;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#6e2815';
  const sourceLabel = showRealImage
    ? getPreviewSourceLabel(repo.preview_source)
    : 'SOURCE REPO';
  ctx.fillText(sourceLabel, TEX_W - padX, captionY);

  // Description section
  ctx.textAlign = 'left';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#6e1e19';
  ctx.fillText('QUEST BRIEF', padX, captionY);

  const highlight = getProjectHighlight(repo.name);

  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillStyle = '#18100a';
  const desc = repo.description || 'Repository artifact stored on GitHub.';
  const lines = wrapText(ctx, desc, contentW, highlight ? 2 : 4);
  const descStartY = captionY + 30;
  lines.forEach((line, i) => {
    ctx.fillText(line, padX, descStartY + i * 31);
  });

  // Optional local curator highlights & stack chips (layered onto live GitHub data)
  if (highlight) {
    let curY = descStartY + lines.length * 31 + 14;

    if (highlight.stack.length > 0) {
      let chipX = padX;
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      for (const tag of highlight.stack.slice(0, 4)) {
        const text = tag.toUpperCase();
        const tw = Math.ceil(ctx.measureText(text).width) + 22;
        if (chipX + tw > TEX_W - padX) break;
        ctx.fillStyle = '#e4cfa6';
        ctx.fillRect(chipX, curY, tw, 28);
        ctx.strokeStyle = '#9b6c30';
        ctx.lineWidth = 2;
        ctx.strokeRect(chipX, curY, tw, 28);
        ctx.fillStyle = '#4e2610';
        ctx.fillText(text, chipX + 11, curY + 14);
        chipX += tw + 10;
      }
      curY += 44;
    }

    ctx.textBaseline = 'top';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#2d1c10';
    for (const bullet of highlight.bullets.slice(0, 2)) {
      const bLines = wrapText(ctx, bullet, contentW - 28, 2);
      if (curY + bLines.length * 25 > 992) break;
      ctx.fillStyle = '#8f261c';
      ctx.fillRect(padX + 2, curY + 9, 8, 8);
      ctx.fillStyle = '#2d1c10';
      bLines.forEach((bl, bi) => {
        ctx.fillText(bl, padX + 22, curY + bi * 25);
      });
      curY += bLines.length * 25 + 10;
    }
  }

  // Ledger divider
  const ledgerTop = 1004;
  drawBrassDivider(ctx, padX, ledgerTop, contentW);

  // 4x2 metadata ledger grid
  const stats = [
    ['LANGUAGE', repo.language || '—'],
    ['STARS / FORKS', `${repo.stars ?? 0}  /  ${repo.forks ?? 0}`],
    ['WATCHERS', String(repo.watchers ?? 0)],
    ['OPEN ISSUES', String(repo.open_issues ?? 0)],
    ['CREATED', formatDate(repo.created_at)],
    ['UPDATED', formatDate(repo.updated_at || repo.created_at)],
    ['SIZE', formatSize(repo.size_kb)],
    ['LICENSE', repo.license || 'None'],
  ];

  const colW = contentW / 4;
  const rowH = 74;
  stats.forEach(([label, val], idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = padX + col * colW;
    const y = ledgerTop + 30 + row * rowH;

    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillStyle = '#6e3a16';
    ctx.fillText(label, x, y);

    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillStyle = '#140c07';
    const clippedVal = val.length > 13 ? val.slice(0, 12) + '…' : val;
    ctx.fillText(clippedVal, x, y + 24);
  });

  // Subtle card footer hint
  ctx.fillStyle = 'rgba(139, 94, 45, 0.25)';
  ctx.fillRect(padX, TEX_H - 92, contentW, 2);
  ctx.textAlign = 'center';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = '#5c3114';
  ctx.fillText(
    isLive
      ? 'USE CONTROLS BELOW TO OPEN GITHUB, VISIT LIVE SITE, OR BROWSE QUESTS'
      : 'USE CONTROLS BELOW TO OPEN GITHUB OR BROWSE OTHER QUESTS',
    TEX_W / 2,
    TEX_H - 72
  );
}

export function createQuestCard3D(maxAnisotropy = 4): QuestCard3DController {
  const root = new THREE.Group();
  root.visible = false;
  root.renderOrder = 20;

  // Walnut wooden backing frame slab (feels like a real physical card held in front of you!)
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x3b2316,
    roughness: 0.72,
    metalness: 0.14,
  });
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(QUEST_CARD_W + 0.18, QUEST_CARD_H + 0.18, CARD_DEPTH),
    frameMat
  );
  backing.position.z = -CARD_DEPTH * 0.5 - 0.008;
  root.add(backing);

  // Slim antique bronze L-shaped corner trims (unlit/matte so they never blow out into cream squares)
  const brassMat = new THREE.MeshBasicMaterial({
    color: 0xa67c3b,
    toneMapped: false,
  });
  const cornerArmH = new THREE.BoxGeometry(0.26, 0.055, CARD_DEPTH + 0.02);
  const cornerArmV = new THREE.BoxGeometry(0.055, 0.26, CARD_DEPTH + 0.02);
  const corners: Array<[number, number, number, number]> = [
    [-QUEST_CARD_W / 2 - 0.09, QUEST_CARD_H / 2 + 0.09, 1, -1],
    [QUEST_CARD_W / 2 + 0.09, QUEST_CARD_H / 2 + 0.09, -1, -1],
    [-QUEST_CARD_W / 2 - 0.09, -QUEST_CARD_H / 2 - 0.09, 1, 1],
    [QUEST_CARD_W / 2 + 0.09, -QUEST_CARD_H / 2 - 0.09, -1, 1],
  ];
  corners.forEach(([cx, cy, sx, sy]) => {
    const h = new THREE.Mesh(cornerArmH, brassMat);
    h.position.set(cx + sx * 0.1, cy + sy * 0.005, -CARD_DEPTH * 0.5);
    root.add(h);
    const v = new THREE.Mesh(cornerArmV, brassMat);
    v.position.set(cx + sx * 0.005, cy + sy * 0.1, -CARD_DEPTH * 0.5);
    root.add(v);
  });

  // Deep crimson wax seal accent tucked cleanly inside the bottom-right corner
  const seal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.096, 0.032, 10),
    new THREE.MeshBasicMaterial({ color: 0x8f1f18, toneMapped: false })
  );
  seal.rotation.x = Math.PI / 2;
  seal.position.set(QUEST_CARD_W / 2 - 0.16, -QUEST_CARD_H / 2 + 0.29, 0.02);
  root.add(seal);

  // Razor-sharp unlit printed parchment front face (no glare/ACES blowout!)
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;

  const frontTex = new THREE.CanvasTexture(canvas);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.minFilter = THREE.LinearMipmapNearestFilter;
  frontTex.magFilter = THREE.LinearFilter;
  frontTex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

  const frontMat = new THREE.MeshBasicMaterial({
    map: frontTex,
    toneMapped: false,
  });
  const frontMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(QUEST_CARD_W, QUEST_CARD_H),
    frontMat
  );
  frontMesh.position.z = 0.008;
  root.add(frontMesh);

  // Invisible hit mesh for outside-click detection
  const hitMesh = frontMesh;

  let openState = false;
  let activeToken = 0;
  const startPos = new THREE.Vector3();
  const goalPos = new THREE.Vector3();
  const startQuat = new THREE.Quaternion();
  const goalQuat = new THREE.Quaternion();
  let animT = 1;
  let scaleFactor = 0.01;
  const imageCache = new Map<string, HTMLImageElement>();

  function renderCard(
    repo: ProjectRepo,
    archetype: PieceArchetype,
    index: number,
    total: number,
    onImageReady?: () => void
  ) {
    const token = ++activeToken;
    const localUrl = shouldDisplayPreviewImage(repo) ? resolveLocalPreviewPath(repo) : null;

    if (localUrl && imageCache.has(localUrl)) {
      drawQuestCardCanvas(canvas, repo, archetype, index, total, imageCache.get(localUrl)!);
      frontTex.needsUpdate = true;
      return;
    }

    // Paint immediately with fallback so there is never a blank frame
    drawQuestCardCanvas(canvas, repo, archetype, index, total, null);
    frontTex.needsUpdate = true;

    if (localUrl) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        imageCache.set(localUrl, img);
        if (token !== activeToken) return;
        drawQuestCardCanvas(canvas, repo, archetype, index, total, img);
        frontTex.needsUpdate = true;
        onImageReady?.();
      };
      img.src = localUrl;
    }
  }

  return {
    root,
    hitMesh,
    isOpen: () => openState,
    open: (repo, archetype, index, total, fromWorldPos, targetPos, targetQuat, onImageReady) => {
      const wasOpen = openState;
      openState = true;
      root.visible = true;
      renderCard(repo, archetype, index, total, onImageReady);

      if (!wasOpen) {
        startPos.copy(fromWorldPos);
        goalPos.copy(targetPos);
        startQuat.copy(targetQuat);
        goalQuat.copy(targetQuat);
        root.position.copy(fromWorldPos);
        root.quaternion.copy(targetQuat);
        scaleFactor = 0.16;
        root.scale.setScalar(scaleFactor);
        animT = 0;
      } else {
        // Quick tactile flip pulse when stepping Prev/Next Quest
        startPos.copy(root.position);
        goalPos.copy(targetPos);
        startQuat.copy(root.quaternion);
        goalQuat.copy(targetQuat);
        scaleFactor = 0.94;
        root.scale.setScalar(scaleFactor);
        animT = 0.35;
      }
    },
    updateTarget: (targetPos, targetQuat) => {
      goalPos.copy(targetPos);
      goalQuat.copy(targetQuat);
      if (openState && animT >= 1) {
        root.position.copy(targetPos);
        root.quaternion.copy(targetQuat);
      }
    },
    close: () => {
      if (!openState) return;
      openState = false;
      activeToken++;
      startPos.copy(root.position);
      goalPos.copy(startPos).y -= 0.45;
      animT = 0;
    },
    step: (dt) => {
      if (!root.visible) return false;
      if (openState) {
        if (animT < 1) {
          animT = Math.min(1, animT + dt * 3.8);
          const eased = 1 - Math.pow(1 - animT, 3);
          root.position.lerpVectors(startPos, goalPos, eased);
          root.quaternion.slerpQuaternions(startQuat, goalQuat, eased);
          scaleFactor = THREE.MathUtils.lerp(0.16, 1, eased);
          root.scale.setScalar(scaleFactor);
          return true;
        }
        return false;
      }
      // Smooth shrink-away close transition
      if (animT < 1) {
        animT = Math.min(1, animT + dt * 5.2);
        const eased = 1 - Math.pow(1 - animT, 2);
        root.position.lerpVectors(startPos, goalPos, eased);
        scaleFactor = THREE.MathUtils.lerp(1, 0.14, eased);
        root.scale.setScalar(scaleFactor);
        if (animT >= 1) {
          root.visible = false;
        }
        return true;
      }
      return false;
    },
    dispose: () => {
      activeToken++;
      imageCache.clear();
      frontTex.dispose();
      frontMat.dispose();
      frontMesh.geometry.dispose();
      backing.geometry.dispose();
      frameMat.dispose();
      cornerArmH.dispose();
      cornerArmV.dispose();
      brassMat.dispose();
      seal.geometry.dispose();
      (seal.material as THREE.Material).dispose();
    },
  };
}
