import * as THREE from 'three';
import type { CertificationBadge, ProfileData, ProjectRepo } from '../types/portfolio';
import { createMicroSurfaceTexture } from './textures';

export type BookHotspotAction =
  | { kind: 'download_cv'; label: string }
  | { kind: 'link'; href: string; label: string }
  | { kind: 'flip_prev' }
  | { kind: 'flip_next' };

interface PageHotspot {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  action: BookHotspotAction;
}

interface BuiltBookPage {
  texture: THREE.CanvasTexture;
  hotspots: PageHotspot[];
}

export interface InteractiveCvBook {
  root: THREE.Group;
  hitBox: THREE.Mesh;
  highlight: THREE.Mesh;
  leftPageMesh: THREE.Mesh;
  rightPageMesh: THREE.Mesh;
  getSpreadCount: () => number;
  getSpreadIndex: () => number;
  getPageCount: () => number;
  isOpen: () => boolean;
  isFlipping: () => boolean;
  setOpenTarget: (open: boolean, readingPose?: { pos: THREE.Vector3; quat: THREE.Quaternion; scale: number }) => void;
  setMobilePageFocus: (side: 'both' | 'left' | 'right') => void;
  getMobilePageFocus: () => 'both' | 'left' | 'right';
  flipNext: () => boolean;
  flipPrev: () => boolean;
  goToSpread: (idx: number) => void;
  setHoveredHighlight: (on: boolean) => boolean;
  setRestPose: (x: number, z: number, rotY: number) => void;
  step: (dt: number) => boolean;
  hitTestPage: (side: 'left' | 'right', u: number, v: number) => BookHotspotAction | null;
  setHoveredHotspot: (side: 'left' | 'right' | null, u?: number, v?: number) => { changed: boolean; isInteractive: boolean; isLink: boolean };
  rebuildContent: (projects: ProjectRepo[], certifications: CertificationBadge[]) => void;
  dispose: () => void;
}

const PAGE_PX_W = 768;
const PAGE_PX_H = 1056;
const PAGE_TEX_SCALE = 1.5; // 1152x1584 physical pixels -> razor-sharp serif & mono print
const MARGIN_X = 66;
const INNER_W = PAGE_PX_W - MARGIN_X * 2;

// Real 3D book dimensions (local resting space: book lays flat on XZ table, +Y facing up!)
export const BOOK_PAGE_W = 1.88;
export const BOOK_PAGE_H = 2.58;
const COVER_PAD_X = 0.12;
const COVER_PAD_Z = 0.14;
const COVER_W = BOOK_PAGE_W + COVER_PAD_X;
const COVER_H = BOOK_PAGE_H + COVER_PAD_Z * 2;
const COVER_T = 0.055;
const BLOCK_T = 0.17;
export const BOOK_OPEN_SPAN_W = COVER_W * 2 + 0.08;
export const BOOK_OPEN_SPAN_H = COVER_H;

const FONT_SERIF = 'Georgia, "Times New Roman", serif';
const FONT_SANS = '"Inter", "Helvetica Neue", Arial, sans-serif';
const FONT_MONO = '"JetBrains Mono", monospace';

function hash(x: number, y: number, seed = 7): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function paintBookPaper(ctx: CanvasRenderingContext2D, side: 'left' | 'right', pageNum: number, totalPages: number) {
  ctx.fillStyle = '#ece2d0';
  ctx.fillRect(0, 0, PAGE_PX_W, PAGE_PX_H);

  // Subtle fine rag-paper grain
  for (let i = 0; i < 650; i++) {
    const x = hash(i, 1, 11) * PAGE_PX_W;
    const y = hash(i, 2, 17) * PAGE_PX_H;
    const w = 1 + hash(i, 3, 23) * 3;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 90, 62, 0.06)' : 'rgba(255, 250, 240, 0.18)';
    ctx.fillRect(x, y, w, 1.5);
  }

  // Realistic soft inner-spine crease shadow gradient so pages feel curved into the binding
  if (side === 'left') {
    const grad = ctx.createLinearGradient(PAGE_PX_W - 110, 0, PAGE_PX_W, 0);
    grad.addColorStop(0, 'rgba(32, 20, 12, 0)');
    grad.addColorStop(0.65, 'rgba(32, 20, 12, 0.09)');
    grad.addColorStop(1, 'rgba(20, 10, 5, 0.30)');
    ctx.fillStyle = grad;
    ctx.fillRect(PAGE_PX_W - 110, 0, 110, PAGE_PX_H);

    const edge = ctx.createLinearGradient(0, 0, 26, 0);
    edge.addColorStop(0, 'rgba(72, 54, 34, 0.18)');
    edge.addColorStop(1, 'rgba(72, 54, 34, 0)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 26, PAGE_PX_H);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 110, 0);
    grad.addColorStop(0, 'rgba(20, 10, 5, 0.30)');
    grad.addColorStop(0.35, 'rgba(32, 20, 12, 0.09)');
    grad.addColorStop(1, 'rgba(32, 20, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 110, PAGE_PX_H);

    const edge = ctx.createLinearGradient(PAGE_PX_W - 26, 0, PAGE_PX_W, 0);
    edge.addColorStop(0, 'rgba(72, 54, 34, 0)');
    edge.addColorStop(1, 'rgba(72, 54, 34, 0.18)');
    ctx.fillStyle = edge;
    ctx.fillRect(PAGE_PX_W - 26, 0, 26, PAGE_PX_H);
  }

  // Fine bookrunning header line & page number footer
  if (pageNum > 1) {
    ctx.textBaseline = 'top';
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.fillStyle = '#261f1a';
    ctx.textAlign = side === 'left' ? 'left' : 'right';
    ctx.fillText(
      side === 'left' ? 'CURRICULUM VITAE' : 'MARC STEPHEN PANGAN',
      side === 'left' ? MARGIN_X : PAGE_PX_W - MARGIN_X,
      36
    );
    ctx.fillStyle = '#9a8d78';
    ctx.fillRect(MARGIN_X, 58, INNER_W, 2);
  }

  // Subtle corner page-turn hint + page folio number
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9a8d78';
  ctx.fillRect(MARGIN_X, PAGE_PX_H - 68, INNER_W, 1.8);
  ctx.font = `700 16px ${FONT_MONO}`;
  ctx.fillStyle = '#241d17';
  ctx.textAlign = 'center';
  ctx.fillText(`${pageNum} / ${totalPages}`, PAGE_PX_W / 2, PAGE_PX_H - 44);

  if (side === 'left' && pageNum > 1) {
    ctx.textAlign = 'left';
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.fillStyle = '#4a0f0d';
    ctx.fillText('‹ PREV', MARGIN_X, PAGE_PX_H - 44);
  }
  if (side === 'right' && pageNum < totalPages) {
    ctx.textAlign = 'right';
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.fillStyle = '#4a0f0d';
    ctx.fillText('NEXT ›', PAGE_PX_W - MARGIN_X, PAGE_PX_H - 44);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
}

function drawEditorialHeading(ctx: CanvasRenderingContext2D, text: string, y: number): number {
  ctx.fillStyle = '#4a0f0d';
  ctx.font = `700 16px ${FONT_MONO}`;
  ctx.fillText(text.toUpperCase(), MARGIN_X, y);
  ctx.fillStyle = '#4a0f0d';
  ctx.fillRect(MARGIN_X, y + 24, 52, 3.5);
  ctx.fillStyle = '#9a8d78';
  ctx.fillRect(MARGIN_X + 52, y + 25.5, INNER_W - 52, 1.8);
  return y + 42;
}

function drawDownloadButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  hotspots: PageHotspot[]
) {
  ctx.fillStyle = '#241b17';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#5a1412';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  // Subtle gold bottom hairline accent
  ctx.fillStyle = '#b99352';
  ctx.fillRect(x + 4, y + h - 5, w - 8, 2);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8f2e6';
  ctx.font = `700 16px ${FONT_MONO}`;
  ctx.fillText(label, x + w / 2, y + h / 2 - 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  hotspots.push({
    x0: x,
    y0: y,
    x1: x + w,
    y1: y + h,
    action: { kind: 'download_cv', label },
  });
}

function buildPageTexture(
  drawFn: (ctx: CanvasRenderingContext2D, hotspots: PageHotspot[]) => void,
  side: 'left' | 'right',
  pageNum: number,
  totalPages: number,
  maxAnisotropy: number
): BuiltBookPage {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAGE_PX_W * PAGE_TEX_SCALE);
  canvas.height = Math.round(PAGE_PX_H * PAGE_TEX_SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(PAGE_TEX_SCALE, PAGE_TEX_SCALE);
  const hotspots: PageHotspot[] = [];
  paintBookPaper(ctx, side, pageNum, totalPages);
  drawFn(ctx, hotspots);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return { texture, hotspots };
}

function buildAllPages(
  profile: ProfileData,
  projects: ProjectRepo[],
  certifications: CertificationBadge[],
  maxAnisotropy: number
): BuiltBookPage[] {
  // Compute even page count:
  // p1: Cover / Profile + Download CV
  // p2: Overview / Focus / Contents
  // p3: Education & Experience
  // p4: Technical Skills & Languages
  // p5..: Selected Projects (2 per page)
  // last: Planned Certifications + Contact + Download CV
  const projectPageCount = Math.max(1, Math.ceil(projects.length / 2));
  let totalPages = 4 + projectPageCount + 1;
  if (totalPages % 2 === 1) totalPages += 1;

  const built: BuiltBookPage[] = [];
  const pushPage = (drawFn: (ctx: CanvasRenderingContext2D, hs: PageHotspot[]) => void) => {
    const pageNum = built.length + 1;
    const side: 'left' | 'right' = pageNum % 2 === 1 ? 'left' : 'right';
    built.push(buildPageTexture(drawFn, side, pageNum, totalPages, maxAnisotropy));
  };

  // Page 1 (Left): Editorial Title Page + Download CV button
  pushPage((ctx, hs) => {
    ctx.strokeStyle = '#b7ab98';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 42, PAGE_PX_W - 84, PAGE_PX_H - 124);
    ctx.strokeStyle = '#a47d3c';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(50, 50, PAGE_PX_W - 100, PAGE_PX_H - 140);

    // Classic monogram emblem
    const cx = PAGE_PX_W / 2;
    ctx.fillStyle = '#5a1412';
    ctx.beginPath();
    ctx.arc(cx, 152, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9a056';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, 152, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8f2e6';
    ctx.font = `700 22px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(profile.monogram, cx, 153);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#5a1412';
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.fillText('PORTFOLIO  &  CURRICULUM VITAE', cx, 224);

    ctx.fillStyle = '#14100d';
    ctx.font = `700 50px ${FONT_SERIF}`;
    const nameLines = wrapText(ctx, profile.fullName.toUpperCase(), INNER_W - 24);
    nameLines.forEach((line, i) => ctx.fillText(line, cx, 272 + i * 56));

    const afterNameY = 272 + nameLines.length * 56 + 18;
    ctx.fillStyle = '#a47d3c';
    ctx.fillRect(cx - 56, afterNameY, 112, 2.5);

    ctx.fillStyle = '#3f362f';
    ctx.font = `600 23px ${FONT_SERIF}`;
    const titleLines = wrapText(ctx, profile.title, INNER_W - 36);
    titleLines.forEach((line, i) => ctx.fillText(line, cx, afterNameY + 26 + i * 32));

    const metaY = afterNameY + 26 + titleLines.length * 32 + 16;
    ctx.fillStyle = '#3f362f';
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.fillText(profile.location.toUpperCase(), cx, metaY);
    ctx.fillText(profile.availability.toUpperCase(), cx, metaY + 24);

    ctx.fillStyle = '#14100d';
    ctx.font = `500 20px ${FONT_SANS}`;
    const bioLines = wrapText(ctx, profile.bio, INNER_W - 44);
    bioLines.forEach((line, i) => ctx.fillText(line, cx, metaY + 82 + i * 30));

    // Prominent Download CV button right inside Page 1
    drawDownloadButton(ctx, cx - 180, PAGE_PX_H - 220, 360, 62, '↓  DOWNLOAD CV (PDF)', hs);

    ctx.fillStyle = '#4a423b';
    ctx.font = `600 13px ${FONT_MONO}`;
    ctx.fillText('CLICK RIGHT PAGE OR PRESS → TO TURN', cx, PAGE_PX_H - 134);
    ctx.textAlign = 'left';
  });

  // Page 2 (Right): Overview, Focus & Contents
  pushPage((ctx) => {
    let y = 92;
    y = drawEditorialHeading(ctx, 'Executive Overview', y);

    ctx.fillStyle = '#14100d';
    ctx.font = `500 21px ${FONT_SANS}`;
    for (const line of wrapText(ctx, profile.focus, INNER_W)) {
      ctx.fillText(line, MARGIN_X, y);
      y += 32;
    }

    y += 28;
    // Clean quick-facts ledger
    const facts = [
      { k: 'DISCIPLINE', v: profile.classLabel },
      { k: 'EDUCATION', v: profile.location },
      { k: 'STATUS', v: profile.availability },
      { k: 'PROJECTS', v: `${projects.length} Public Repositories` },
    ];
    for (const f of facts) {
      ctx.fillStyle = '#e0d5c1';
      ctx.fillRect(MARGIN_X, y, INNER_W, 50);
      ctx.fillStyle = '#5a1412';
      ctx.fillRect(MARGIN_X, y, 4.5, 50);
      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.fillStyle = '#5a1412';
      ctx.fillText(f.k, MARGIN_X + 18, y + 18);
      ctx.font = `600 18px ${FONT_SANS}`;
      ctx.fillStyle = '#14100d';
      ctx.textAlign = 'right';
      ctx.fillText(f.v, PAGE_PX_W - MARGIN_X - 18, y + 16);
      ctx.textAlign = 'left';
      y += 60;
    }

    y += 26;
    y = drawEditorialHeading(ctx, 'Contents', y);

    const tocEntries: Array<[string, string]> = [
      ['Title & CV Download', '01'],
      ['Executive Overview', '02'],
      ['Education & Experience', '03'],
      ['Technical Skills Matrix', '04'],
      ['Selected Projects', `05–${String(4 + projectPageCount).padStart(2, '0')}`],
      ['Certifications & Contact', String(totalPages).padStart(2, '0')],
    ];
    for (const [label, num] of tocEntries) {
      ctx.font = `600 19px ${FONT_SERIF}`;
      ctx.fillStyle = '#14100d';
      ctx.fillText(label, MARGIN_X, y);
      ctx.font = `700 16px ${FONT_MONO}`;
      ctx.fillStyle = '#5a1412';
      ctx.textAlign = 'right';
      ctx.fillText(num, PAGE_PX_W - MARGIN_X, y + 2);
      ctx.textAlign = 'left';
      y += 40;
      ctx.fillStyle = '#b7ab98';
      ctx.fillRect(MARGIN_X, y - 10, INNER_W, 1.5);
    }
  });

  // Page 3 (Left): Education & Experience
  pushPage((ctx) => {
    let y = 92;
    y = drawEditorialHeading(ctx, 'Education & Experience', y);

    profile.experience.forEach((exp, idx) => {
      ctx.fillStyle = '#5a1412';
      ctx.font = `700 14px ${FONT_MONO}`;
      ctx.fillText(exp.period.toUpperCase(), MARGIN_X, y);
      y += 28;

      ctx.fillStyle = '#14100d';
      ctx.font = `700 28px ${FONT_SERIF}`;
      for (const line of wrapText(ctx, exp.role, INNER_W)) {
        ctx.fillText(line, MARGIN_X, y);
        y += 34;
      }

      ctx.fillStyle = '#3f362f';
      ctx.font = `600 20px ${FONT_SANS}`;
      ctx.fillText(exp.org, MARGIN_X, y + 2);
      y += 36;

      ctx.fillStyle = '#17120e';
      ctx.font = `500 20px ${FONT_SANS}`;
      for (const line of wrapText(ctx, exp.summary, INNER_W)) {
        ctx.fillText(line, MARGIN_X, y);
        y += 31;
      }

      if (idx < profile.experience.length - 1) {
        y += 24;
        ctx.fillStyle = '#b7ab98';
        ctx.fillRect(MARGIN_X, y, INNER_W, 1.5);
        y += 32;
      }
    });

    y += 44;
    y = drawEditorialHeading(ctx, 'Approach & Principles', y);
    const principles = [
      'Clean architecture and maintainable code over clever shortcuts.',
      'Data pipelines and machine learning built with measurable evaluation.',
      'Performance-first interfaces that stay fast on everyday hardware.',
    ];
    for (const p of principles) {
      ctx.fillStyle = '#5a1412';
      ctx.fillRect(MARGIN_X, y + 10, 8, 8);
      ctx.fillStyle = '#17120e';
      ctx.font = `500 19px ${FONT_SANS}`;
      for (const line of wrapText(ctx, p, INNER_W - 24)) {
        ctx.fillText(line, MARGIN_X + 22, y);
        y += 28;
      }
      y += 14;
    }
  });

  // Page 4 (Right): Technical Skills Matrix
  pushPage((ctx) => {
    let y = 92;
    y = drawEditorialHeading(ctx, 'Technical Skills', y);

    for (const group of profile.skillGroups) {
      ctx.fillStyle = '#e0d5c1';
      ctx.fillRect(MARGIN_X, y, INNER_W, 128);
      ctx.fillStyle = '#5a1412';
      ctx.fillRect(MARGIN_X, y, 5, 128);

      ctx.fillStyle = '#5a1412';
      ctx.font = `700 14px ${FONT_MONO}`;
      ctx.fillText(group.category.toUpperCase(), MARGIN_X + 22, y + 20);

      ctx.fillStyle = '#14100d';
      ctx.font = `600 22px ${FONT_SANS}`;
      const lines = wrapText(ctx, group.items.join('  ·  '), INNER_W - 44);
      lines.forEach((line, i) => ctx.fillText(line, MARGIN_X + 22, y + 54 + i * 30));
      y += 148;
    }

    // Derive live language breakdown from GitHub repos
    const langCounts = new Map<string, number>();
    for (const r of projects) {
      if (!r.language) continue;
      langCounts.set(r.language, (langCounts.get(r.language) ?? 0) + 1);
    }
    if (langCounts.size > 0) {
      y += 18;
      y = drawEditorialHeading(ctx, 'Languages Across Portfolio', y);
      const sorted = Array.from(langCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const maxCount = Math.max(1, sorted[0][1]);
      for (const [lang, count] of sorted) {
        ctx.fillStyle = '#14100d';
        ctx.font = `600 17px ${FONT_SANS}`;
        ctx.fillText(lang, MARGIN_X, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#4a423b';
        ctx.font = `700 15px ${FONT_MONO}`;
        ctx.fillText(`${count} ${count === 1 ? 'repo' : 'repos'}`, PAGE_PX_W - MARGIN_X, y + 2);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#cfc4b0';
        ctx.fillRect(MARGIN_X, y + 28, INNER_W, 9);
        ctx.fillStyle = '#5a1412';
        ctx.fillRect(MARGIN_X, y + 28, Math.round((count / maxCount) * INNER_W), 9);
        y += 56;
      }
    }
  });

  // Pages 5..(4 + projectPageCount): Selected Projects (2 per page)
  for (let p = 0; p < projectPageCount; p++) {
    const slice = projects.slice(p * 2, p * 2 + 2);
    pushPage((ctx, hs) => {
      let y = 92;
      y = drawEditorialHeading(
        ctx,
        projectPageCount > 1 ? `Selected Projects · Part ${p + 1}` : 'Selected Projects',
        y
      );

      if (slice.length === 0) {
        ctx.fillStyle = '#3f362f';
        ctx.font = `500 20px ${FONT_SANS}`;
        ctx.fillText('Public GitHub projects will appear here once synced.', MARGIN_X, y);
        return;
      }

      slice.forEach((repo, i) => {
        const cardTop = y;
        const cardH = 356;

        ctx.fillStyle = '#f2eadb';
        ctx.fillRect(MARGIN_X, cardTop, INNER_W, cardH);
        ctx.strokeStyle = '#9a8d78';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(MARGIN_X, cardTop, INNER_W, cardH);
        ctx.fillStyle = '#4a0f0d';
        ctx.fillRect(MARGIN_X, cardTop, INNER_W, 5.5);

        const year = Number.isFinite(Date.parse(repo.created_at))
          ? String(new Date(repo.created_at).getFullYear())
          : '';
        const meta = [repo.language || 'Project', year].filter(Boolean).join(' · ');

        ctx.fillStyle = '#4a0f0d';
        ctx.font = `700 14px ${FONT_MONO}`;
        ctx.fillText(`PROJECT ${String(p * 2 + i + 1).padStart(2, '0')}`, MARGIN_X + 24, cardTop + 26);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#261f1a';
        ctx.fillText(meta.toUpperCase(), PAGE_PX_W - MARGIN_X - 24, cardTop + 26);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#0d0a08';
        ctx.font = `700 31px ${FONT_SERIF}`;
        const titleLines = wrapText(ctx, repo.name, INNER_W - 48).slice(0, 2);
        titleLines.forEach((line, li) => {
          ctx.fillText(line, MARGIN_X + 24, cardTop + 56 + li * 34);
        });

        const descY = cardTop + 56 + titleLines.length * 34 + 14;
        ctx.fillStyle = '#120e0b';
        ctx.font = `600 19px ${FONT_SANS}`;
        const descLines = wrapText(
          ctx,
          repo.description || 'Public repository maintained on GitHub.',
          INNER_W - 48
        ).slice(0, 4);
        descLines.forEach((line, li) => {
          ctx.fillText(line, MARGIN_X + 24, descY + li * 28);
        });

        if (repo.topics && repo.topics.length > 0) {
          const topicStr = repo.topics.slice(0, 4).join('  ·  ');
          ctx.fillStyle = '#261f1a';
          ctx.font = `700 14px ${FONT_MONO}`;
          ctx.fillText(topicStr, MARGIN_X + 24, cardTop + cardH - 90);
        }

        // Clickable View on GitHub link button inside the 3D book page
        const btnX = MARGIN_X + 24;
        const btnY = cardTop + cardH - 58;
        const btnW = 248;
        const btnH = 38;
        ctx.fillStyle = '#ddd0b8';
        ctx.fillRect(btnX, btnY, btnW, btnH);
        ctx.strokeStyle = '#4a0f0d';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(btnX, btnY, btnW, btnH);
        ctx.fillStyle = '#4a0f0d';
        ctx.font = `700 14px ${FONT_MONO}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VIEW ON GITHUB ↗', btnX + btnW / 2, btnY + btnH / 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        hs.push({
          x0: btnX,
          y0: btnY,
          x1: btnX + btnW,
          y1: btnY + btnH,
          action: { kind: 'link', href: repo.url, label: repo.name },
        });

        if (repo.homepage) {
          const lx = btnX + btnW + 16;
          const lw = 186;
          ctx.fillStyle = '#241b17';
          ctx.fillRect(lx, btnY, lw, btnH);
          ctx.fillStyle = '#f8f2e6';
          ctx.font = `700 13px ${FONT_MONO}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('LIVE DEMO ↗', lx + lw / 2, btnY + btnH / 2);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          hs.push({
            x0: lx,
            y0: btnY,
            x1: lx + lw,
            y1: btnY + btnH,
            action: { kind: 'link', href: repo.homepage, label: `${repo.name} live demo` },
          });
        }

        y += cardH + 34;
      });
    });
  }

  // If padding page is needed to keep final Contact & Download CV page on the right side
  while (built.length < totalPages - 1) {
    pushPage((ctx) => {
      let y = 92;
      y = drawEditorialHeading(ctx, 'Notes & Archive', y);
      ctx.fillStyle = '#2b241f';
      ctx.font = `500 20px ${FONT_SERIF}`;
      for (const line of wrapText(
        ctx,
        'This portfolio book syncs automatically with public repositories on GitHub. Additional project write-ups and verified credentials will be added directly to future editions.',
        INNER_W
      )) {
        ctx.fillText(line, MARGIN_X, y);
        y += 32;
      }
    });
  }

  // Final Page: Planned Certifications + Contact + Download CV button
  pushPage((ctx, hs) => {
    let y = 92;
    y = drawEditorialHeading(ctx, 'Certifications (Planned)', y);

    for (const cert of certifications) {
      ctx.fillStyle = '#e0d5c1';
      ctx.fillRect(MARGIN_X, y, INNER_W, 82);
      ctx.fillStyle = '#a47d3c';
      ctx.fillRect(MARGIN_X, y, 5, 82);

      ctx.fillStyle = '#14100d';
      ctx.font = `700 21px ${FONT_SERIF}`;
      ctx.fillText(cert.title, MARGIN_X + 20, y + 18);

      ctx.fillStyle = '#4a423b';
      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.textAlign = 'right';
      ctx.fillText(cert.status === 'planned' ? 'PLANNED' : cert.date.toUpperCase(), PAGE_PX_W - MARGIN_X - 18, y + 22);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#3f362f';
      ctx.font = `500 16px ${FONT_SANS}`;
      ctx.fillText(cert.issuer, MARGIN_X + 20, y + 48);
      y += 98;
    }

    y += 28;
    y = drawEditorialHeading(ctx, 'Contact & Links', y);

    for (const link of profile.contact) {
      const ch = 76;
      ctx.fillStyle = '#f2eadb';
      ctx.fillRect(MARGIN_X, y, INNER_W, ch);
      ctx.strokeStyle = '#b7ab98';
      ctx.lineWidth = 2;
      ctx.strokeRect(MARGIN_X, y, INNER_W, ch);

      ctx.fillStyle = '#5a1412';
      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.fillText(link.label.toUpperCase(), MARGIN_X + 20, y + 16);

      ctx.fillStyle = '#14100d';
      ctx.font = `600 19px ${FONT_MONO}`;
      ctx.fillText(link.value, MARGIN_X + 20, y + 40);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#5a1412';
      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.fillText('OPEN ↗', PAGE_PX_W - MARGIN_X - 18, y + 18);
      ctx.textAlign = 'left';

      hs.push({
        x0: MARGIN_X,
        y0: y,
        x1: PAGE_PX_W - MARGIN_X,
        y1: y + ch,
        action: { kind: 'link', href: link.href, label: link.label },
      });

      y += ch + 16;
    }

    y += 28;
    drawDownloadButton(ctx, PAGE_PX_W / 2 - 190, y, 380, 64, '↓  DOWNLOAD FULL CV (PDF)', hs);
  });

  return built;
}

function createLeatherEndpaperTexture(monogram: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 700;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#331c18';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(185, 147, 82, 0.08)' : 'rgba(18, 8, 6, 0.16)';
    ctx.fillRect(hash(i, 1, 9) * c.width, hash(i, 2, 13) * c.height, 8, 8);
  }
  ctx.strokeStyle = '#b99352';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, c.width - 72, c.height - 72);
  ctx.fillStyle = '#f3ead9';
  ctx.fillRect(116, 250, 280, 170);
  ctx.strokeStyle = '#6b211f';
  ctx.lineWidth = 3;
  ctx.strokeRect(126, 260, 260, 150);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#6b211f';
  ctx.font = `700 38px ${FONT_SERIF}`;
  ctx.fillText(monogram, c.width / 2, 316);
  ctx.fillStyle = '#292524';
  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.fillText('EX LIBRIS · PORTFOLIO', c.width / 2, 368);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFrontCoverTexture(name: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 700;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#471e1b';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle leather grain speckles
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(95, 42, 34, 0.35)' : 'rgba(22, 8, 6, 0.25)';
    ctx.fillRect(hash(i, 4, 3) * c.width, hash(i, 5, 7) * c.height, 4, 4);
  }

  // Embossed gold border + diamond emblem
  ctx.strokeStyle = '#c99a44';
  ctx.lineWidth = 6;
  ctx.strokeRect(30, 30, c.width - 60, c.height - 60);
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 46, c.width - 92, c.height - 92);

  // Classic gilt cross/emblem matching the voxel tome
  const cx = c.width / 2;
  ctx.fillStyle = '#c99a44';
  ctx.fillRect(cx - 12, 210, 24, 96);
  ctx.fillRect(cx - 48, 246, 96, 24);
  ctx.fillStyle = '#f0cf7a';
  ctx.fillRect(cx - 6, 252, 12, 12);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#e6c57a';
  ctx.font = `700 32px ${FONT_SERIF}`;
  ctx.fillText(name.toUpperCase(), cx, 368);
  ctx.font = `700 16px ${FONT_MONO}`;
  ctx.fillStyle = '#c99a44';
  ctx.fillText('PORTFOLIO & CV', cx, 422);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPageEdgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ddd0b2';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < c.height; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? '#cbb994' : '#ebe2cc';
    ctx.fillRect(0, y, c.width, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildInteractiveCvBook(
  parent: THREE.Group,
  profile: ProfileData,
  projects: ProjectRepo[],
  certifications: CertificationBadge[],
  restX: number,
  restZ: number,
  restRotY: number,
  maxAnisotropy = 4
): InteractiveCvBook {
  const root = new THREE.Group();
  const restPos = new THREE.Vector3(restX, 0, restZ);
  const restQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, restRotY, 0));
  root.position.copy(restPos);
  root.quaternion.copy(restQuat);

  const leatherMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#471e1b', 16, 33),
    roughness: 0.78,
    metalness: 0.08,
  });
  const spineLeatherMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#361513', 16, 34),
    roughness: 0.82,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: createMicroSurfaceTexture('#c99a44', 12, 35),
    roughness: 0.3,
    metalness: 0.86,
  });
  const pageEdgeMat = new THREE.MeshStandardMaterial({
    map: createPageEdgeTexture(),
    roughness: 0.92,
    metalness: 0.0,
  });
  const coverFrontTex = createFrontCoverTexture(profile.name);
  const endpaperTex = createLeatherEndpaperTexture(profile.monogram);

  // Center the visual body horizontally around spine so resting table pose matches original tome spot
  const bookBody = new THREE.Group();
  bookBody.position.set(-COVER_W * 0.5, 0, 0);
  root.add(bookBody);

  // 1. Back leather cover board (right side: x in [0, COVER_W])
  const backCover = new THREE.Mesh(new THREE.BoxGeometry(COVER_W, COVER_T, COVER_H), leatherMat);
  backCover.position.set(COVER_W / 2, COVER_T / 2, 0);
  backCover.castShadow = true;
  backCover.receiveShadow = true;
  bookBody.add(backCover);

  // Brass corner caps on back cover
  for (const cz of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, COVER_T + 0.02, 0.22), brassMat);
    cap.position.set(COVER_W - 0.1, COVER_T / 2, cz * (COVER_H / 2 - 0.1));
    bookBody.add(cap);
  }

  // 2. Right paper block stack (gilded fore-edges)
  const rightStack = new THREE.Mesh(
    new THREE.BoxGeometry(BOOK_PAGE_W, BLOCK_T, BOOK_PAGE_H),
    pageEdgeMat
  );
  rightStack.position.set(BOOK_PAGE_W / 2 + 0.015, COVER_T + BLOCK_T / 2, 0);
  rightStack.castShadow = true;
  rightStack.receiveShadow = true;
  bookBody.add(rightStack);

  // 3. Low inner leather binding spine (stays STRICTLY BELOW open pages — zero piercing!)
  const spineInner = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, COVER_T + 0.04, COVER_H + 0.02),
    spineLeatherMat
  );
  spineInner.position.set(0, COVER_T * 0.5, 0);
  spineInner.castShadow = true;
  bookBody.add(spineInner);

  // Outer spine backing with raised gold bands (hinges underneath when open!)
  const spineCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, COVER_T + BLOCK_T * 0.72, COVER_H + 0.02),
    spineLeatherMat
  );
  spineCap.position.set(-0.04, (COVER_T + BLOCK_T * 0.72) * 0.5, 0);
  bookBody.add(spineCap);

  // Stitched crimson silk bookmark ribbon hanging neatly past bottom edge
  const ribbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.02, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x8a1c1c, roughness: 0.72, metalness: 0.04 })
  );
  ribbon.position.set(0.32, COVER_T + BLOCK_T + 0.002, BOOK_PAGE_H / 2 + 0.14);
  ribbon.rotation.y = 0.08;
  bookBody.add(ribbon);

  // Exact right-handed page basis quaternions (guaranteed right-side-up & unmirrored!)
  const rightPageQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const leftPageInsideQuat = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, -1, 0)
    )
  );

  // Build cached editorial CV pages
  let pages: BuiltBookPage[] = buildAllPages(profile, projects, certifications, maxAnisotropy);
  const blankFallback = buildPageTexture(() => {}, 'left', 1, 1, maxAnisotropy);

  const rightPageMat = new THREE.MeshStandardMaterial({
    map: pages[1]?.texture ?? blankFallback.texture,
    roughness: 0.99,
    metalness: 0.0,
    color: 0xc2b7a2,
  });
  const rightPageMesh = new THREE.Mesh(new THREE.PlaneGeometry(BOOK_PAGE_W, BOOK_PAGE_H), rightPageMat);
  rightPageMesh.position.set(BOOK_PAGE_W / 2 + 0.015, COVER_T + BLOCK_T + 0.005, 0);
  rightPageMesh.quaternion.copy(rightPageQuat);
  rightPageMesh.receiveShadow = true;
  rightPageMesh.userData = { type: 'book_page', side: 'right' };
  bookBody.add(rightPageMesh);

  // 4. Hinged Front Cover + Left Paper Stack Pivot anchored EXACTLY at top seam of right stack!
  // When open (rotZ = +PI), left page lands at y = COVER_T + BLOCK_T + 0.005 — 100% FLUSH with right page!
  const frontCoverPivot = new THREE.Group();
  frontCoverPivot.position.set(0, COVER_T + BLOCK_T, 0);
  bookBody.add(frontCoverPivot);

  const leftStack = new THREE.Mesh(
    new THREE.BoxGeometry(BOOK_PAGE_W, BLOCK_T, BOOK_PAGE_H),
    pageEdgeMat
  );
  leftStack.position.set(BOOK_PAGE_W / 2 + 0.015, BLOCK_T * 0.5, 0);
  leftStack.castShadow = true;
  leftStack.receiveShadow = true;
  frontCoverPivot.add(leftStack);

  const frontCover = new THREE.Mesh(
    new THREE.BoxGeometry(COVER_W, COVER_T, COVER_H),
    [
      leatherMat,
      leatherMat,
      new THREE.MeshStandardMaterial({ map: coverFrontTex, roughness: 0.72, metalness: 0.14 }),
      new THREE.MeshStandardMaterial({ map: endpaperTex, roughness: 0.88, metalness: 0.04 }),
      leatherMat,
      leatherMat,
    ]
  );
  frontCover.position.set(COVER_W / 2, BLOCK_T + COVER_T / 2, 0);
  frontCover.castShadow = true;
  frontCover.receiveShadow = true;
  frontCoverPivot.add(frontCover);

  // Brass corner caps & clasp on front cover
  for (const cz of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, COVER_T + 0.02, 0.22), brassMat);
    cap.position.set(COVER_W - 0.1, BLOCK_T + COVER_T / 2, cz * (COVER_H / 2 - 0.1));
    frontCoverPivot.add(cap);
  }
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.08, BLOCK_T + 0.06, 0.42), brassMat);
  clasp.position.set(COVER_W + 0.01, BLOCK_T * 0.48, 0);
  frontCoverPivot.add(clasp);

  // Left visible page sits flush on inner face of leftStack (faces -Y closed, +Y flush with right page when open!)
  const leftPageMat = new THREE.MeshStandardMaterial({
    map: pages[0]?.texture ?? blankFallback.texture,
    roughness: 0.99,
    metalness: 0.0,
    color: 0xc2b7a2,
  });
  const leftPageMesh = new THREE.Mesh(new THREE.PlaneGeometry(BOOK_PAGE_W, BOOK_PAGE_H), leftPageMat);
  leftPageMesh.position.set(BOOK_PAGE_W / 2 + 0.015, -0.005, 0);
  leftPageMesh.quaternion.copy(leftPageInsideQuat);
  leftPageMesh.receiveShadow = true;
  leftPageMesh.userData = { type: 'book_page', side: 'left' };
  frontCoverPivot.add(leftPageMesh);

  // 5. Real 3D Curved Turning Page Leaf (hinged at spine center!)
  const turningLeafPivot = new THREE.Group();
  turningLeafPivot.position.set(0.015, COVER_T + BLOCK_T + 0.014, 0);
  turningLeafPivot.visible = false;
  bookBody.add(turningLeafPivot);

  const leafFrontGeo = new THREE.PlaneGeometry(BOOK_PAGE_W, BOOK_PAGE_H, 10, 1);
  const leafBackGeo = new THREE.PlaneGeometry(BOOK_PAGE_W, BOOK_PAGE_H, 10, 1);
  const leafBaseZ = new Float32Array(leafFrontGeo.attributes.position.array.length / 3);
  for (let i = 0; i < leafBaseZ.length; i++) {
    leafBaseZ[i] = leafFrontGeo.attributes.position.getZ(i);
  }

  const leafFrontMat = new THREE.MeshStandardMaterial({
    map: pages[1]?.texture ?? blankFallback.texture,
    roughness: 0.98,
    metalness: 0.0,
    color: 0xc4b9a4,
    side: THREE.FrontSide,
  });
  const leafBackMat = new THREE.MeshStandardMaterial({
    map: pages[0]?.texture ?? blankFallback.texture,
    roughness: 0.98,
    metalness: 0.0,
    color: 0xc4b9a4,
    side: THREE.FrontSide,
  });
  const leafFrontMesh = new THREE.Mesh(leafFrontGeo, leafFrontMat);
  leafFrontMesh.position.set(BOOK_PAGE_W / 2, 0.002, 0);
  leafFrontMesh.quaternion.copy(rightPageQuat);
  turningLeafPivot.add(leafFrontMesh);

  const leafBackMesh = new THREE.Mesh(leafBackGeo, leafBackMat);
  leafBackMesh.position.set(BOOK_PAGE_W / 2, -0.002, 0);
  leafBackMesh.quaternion.copy(leftPageInsideQuat);
  turningLeafPivot.add(leafBackMesh);

  // Subtle hover highlight ring under the resting closed tome
  const highlight = new THREE.Mesh(
    new THREE.BoxGeometry(COVER_W + 0.24, 0.04, COVER_H + 0.24),
    new THREE.MeshBasicMaterial({
      color: 0xf4c95d,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  highlight.position.set(COVER_W / 2, 0.02, 0);
  bookBody.add(highlight);

  // Hitbox for clicking the closed tome on the table (layer 1)
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(COVER_W + 0.35, 0.95, COVER_H + 0.35),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(COVER_W / 2, 0.38, 0);
  hitBox.layers.set(1);
  hitBox.userData = { type: 'book' };
  bookBody.add(hitBox);

  // Zero-upload hotspot hover glow quad (moves in 3D space over Download CV / link buttons!)
  const pageHoverQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xb99352,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  pageHoverQuad.visible = false;
  pageHoverQuad.renderOrder = 5;
  bookBody.add(pageHoverQuad);

  parent.add(root);

  // Animation & state
  let targetOpen = false;
  let openProgress = 0; // 0 = closed on table, 1 = lifted & opened wide in front of reader
  let readingPos = new THREE.Vector3();
  let readingQuat = new THREE.Quaternion();
  let readingScale = 1;
  let mobilePageFocus: 'both' | 'left' | 'right' = 'both';
  let bodyOffsetX = -COVER_W * 0.5;
  let highlightOpacity = 0;
  let highlightGoal = 0;

  let spreadIndex = 0;
  let flipActive = false;
  let flipDir: 1 | -1 = 1;
  let flipProgress = 0; // 0..1
  let pendingSpread = 0;
  let hoveredKey = '';
  let lastBow = -1;

  const _tmpVec = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();

  function getSpreadCount() {
    return Math.max(1, Math.ceil(pages.length / 2));
  }

  function applyStaticSpread(idx: number) {
    const leftIdx = idx * 2;
    const rightIdx = idx * 2 + 1;
    leftPageMat.map = pages[leftIdx]?.texture ?? blankFallback.texture;
    leftPageMat.needsUpdate = true;
    rightPageMat.map = pages[rightIdx]?.texture ?? blankFallback.texture;
    rightPageMat.needsUpdate = true;
  }

  function setLeafBow(amount: number) {
    if (Math.abs(amount - lastBow) < 0.002) return;
    lastBow = amount;
    const fPos = leafFrontGeo.attributes.position;
    const bPos = leafBackGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const localX = fPos.getX(i);
      const u = (localX + BOOK_PAGE_W / 2) / BOOK_PAGE_W;
      const curve = Math.sin(u * Math.PI) * amount;
      fPos.setZ(i, leafBaseZ[i] + curve);
      // Mirror bow for back face (whose local +Z points along -Y) so both faces stay glued together!
      bPos.setZ(i, leafBaseZ[i] - curve);
    }
    fPos.needsUpdate = true;
    bPos.needsUpdate = true;
  }

  function updateTransforms() {
    // Smooth eased lift off table into hands + swing cover open!
    const tPos = THREE.MathUtils.smoothstep(openProgress, 0, 1);
    const tCover = THREE.MathUtils.smoothstep(openProgress, 0.14, 0.96);

    _tmpVec.copy(restPos).lerp(readingPos, tPos);
    // Gentle arc upward as you lift the tome off the table
    _tmpVec.y += Math.sin(tPos * Math.PI) * 0.45;
    root.position.copy(_tmpVec);

    _tmpQuat.copy(restQuat).slerp(readingQuat, tPos);
    root.quaternion.copy(_tmpQuat);

    const sc = THREE.MathUtils.lerp(1, readingScale, tPos);
    root.scale.setScalar(sc);

    // Closed resting center is -COVER_W/2; open spread center is spine x = 0!
    // On mobile portrait single-page focus, shift smoothly to frame the active page center!
    const targetBodyX =
      targetOpen && mobilePageFocus === 'left'
        ? BOOK_PAGE_W * 0.5 + 0.015
        : targetOpen && mobilePageFocus === 'right'
        ? -(BOOK_PAGE_W * 0.5 + 0.015)
        : THREE.MathUtils.lerp(-COVER_W * 0.5, 0, tCover);
    bodyOffsetX = THREE.MathUtils.lerp(bodyOffsetX, targetBodyX, 0.25);
    bookBody.position.x = bodyOffsetX;

    // Swing hinged front cover open from 0 (closed) to +PI (open flat left-to-right!)
    frontCoverPivot.rotation.z = tCover * Math.PI;
  }

  function findHotspotAt(side: 'left' | 'right', u: number, v: number): PageHotspot | null {
    const pageIdx = side === 'left' ? spreadIndex * 2 : spreadIndex * 2 + 1;
    const page = pages[pageIdx];
    if (!page) return null;
    const px = u * PAGE_PX_W;
    const py = (1 - v) * PAGE_PX_H;
    for (const hs of page.hotspots) {
      if (px >= hs.x0 && px <= hs.x1 && py >= hs.y0 && py <= hs.y1) {
        return hs;
      }
    }
    return null;
  }

  return {
    root,
    hitBox,
    highlight,
    leftPageMesh,
    rightPageMesh,
    getSpreadCount,
    getSpreadIndex: () => (flipActive ? pendingSpread : spreadIndex),
    getPageCount: () => pages.length,
    isOpen: () => targetOpen || openProgress > 0.02,
    isFlipping: () => flipActive,
    setOpenTarget: (open, pose) => {
      targetOpen = open;
      if (pose) {
        readingPos.copy(pose.pos);
        readingQuat.copy(pose.quat);
        readingScale = pose.scale;
      }
      if (!open) {
        pageHoverQuad.visible = false;
        hoveredKey = '';
      }
    },
    setMobilePageFocus: (side) => {
      mobilePageFocus = side;
    },
    getMobilePageFocus: () => mobilePageFocus,
    flipNext: () => {
      if (flipActive || spreadIndex >= getSpreadCount() - 1) return false;
      flipActive = true;
      flipDir = 1;
      flipProgress = 0;
      pendingSpread = spreadIndex + 1;
      pageHoverQuad.visible = false;
      hoveredKey = '';

      // Front of leaf = old right page, Back of leaf = new left page, underneath right reveals new right!
      const oldRight = pages[spreadIndex * 2 + 1];
      const newLeft = pages[pendingSpread * 2];
      const newRight = pages[pendingSpread * 2 + 1];
      leafFrontMat.map = oldRight?.texture ?? blankFallback.texture;
      leafFrontMat.needsUpdate = true;
      leafBackMat.map = newLeft?.texture ?? blankFallback.texture;
      leafBackMat.needsUpdate = true;
      rightPageMat.map = newRight?.texture ?? blankFallback.texture;
      rightPageMat.needsUpdate = true;

      turningLeafPivot.rotation.z = 0;
      turningLeafPivot.visible = true;
      return true;
    },
    flipPrev: () => {
      if (flipActive || spreadIndex <= 0) return false;
      flipActive = true;
      flipDir = -1;
      flipProgress = 0;
      pendingSpread = spreadIndex - 1;
      pageHoverQuad.visible = false;
      hoveredKey = '';

      // Back of leaf = old left page, Front of leaf = new right page, underneath left reveals new left!
      const oldLeft = pages[spreadIndex * 2];
      const newLeft = pages[pendingSpread * 2];
      const newRight = pages[pendingSpread * 2 + 1];
      leafBackMat.map = oldLeft?.texture ?? blankFallback.texture;
      leafBackMat.needsUpdate = true;
      leafFrontMat.map = newRight?.texture ?? blankFallback.texture;
      leafFrontMat.needsUpdate = true;
      leftPageMat.map = newLeft?.texture ?? blankFallback.texture;
      leftPageMat.needsUpdate = true;

      turningLeafPivot.rotation.z = Math.PI;
      turningLeafPivot.visible = true;
      return true;
    },
    goToSpread: (idx) => {
      const clamped = THREE.MathUtils.clamp(idx, 0, getSpreadCount() - 1);
      spreadIndex = clamped;
      flipActive = false;
      turningLeafPivot.visible = false;
      setLeafBow(0);
      applyStaticSpread(clamped);
    },
    setHoveredHighlight: (on) => {
      const next = on ? 0.56 : 0;
      if (Math.abs(highlightGoal - next) < 0.01) return false;
      highlightGoal = next;
      return true;
    },
    setRestPose: (x, z, rotY) => {
      restPos.set(x, 0, z);
      restQuat.setFromEuler(new THREE.Euler(0, rotY, 0));
      if (!targetOpen && openProgress < 0.01) {
        root.position.copy(restPos);
        root.quaternion.copy(restQuat);
      }
    },
    step: (dt) => {
      let moving = false;

      // Hover glow fade on resting table tome
      if (Math.abs(highlightOpacity - highlightGoal) > 0.005) {
        highlightOpacity = THREE.MathUtils.damp(highlightOpacity, highlightGoal, 11, dt);
        (highlight.material as THREE.MeshBasicMaterial).opacity = highlightOpacity;
        moving = true;
      }

      // Open / close lift + cover swing (deterministic wall-clock speed)
      const openGoal = targetOpen ? 1 : 0;
      if (Math.abs(openProgress - openGoal) > 0.002) {
        if (targetOpen) {
          openProgress = Math.min(1, openProgress + dt * 2.15);
        } else {
          openProgress = Math.max(0, openProgress - dt * 2.35);
        }
        if (openProgress !== openGoal) moving = true;
        updateTransforms();
      } else {
        // Check mobile single-page horizontal glide
        const targetBodyX =
          targetOpen && mobilePageFocus === 'left'
            ? BOOK_PAGE_W * 0.5 + 0.015
            : targetOpen && mobilePageFocus === 'right'
            ? -(BOOK_PAGE_W * 0.5 + 0.015)
            : targetOpen
            ? 0
            : -COVER_W * 0.5;
        if (Math.abs(bodyOffsetX - targetBodyX) > 0.004) {
          bodyOffsetX = THREE.MathUtils.damp(bodyOffsetX, targetBodyX, 12, dt);
          bookBody.position.x = bodyOffsetX;
          moving = true;
        }
      }

      // Hinged curved 3D page turn animation (snappy ~360ms!)
      if (flipActive) {
        flipProgress = Math.min(1, flipProgress + dt * 2.75);
        const eased = 1 - Math.pow(1 - flipProgress, 3);
        const angle = flipDir === 1 ? eased * Math.PI : (1 - eased) * Math.PI;
        turningLeafPivot.rotation.z = angle;
        // Subtle flexible sheet bow as paper turns through air
        setLeafBow(Math.sin(eased * Math.PI) * 0.16);

        if (flipProgress >= 1) {
          flipActive = false;
          spreadIndex = pendingSpread;
          turningLeafPivot.visible = false;
          setLeafBow(0);
          applyStaticSpread(spreadIndex);
        } else {
          moving = true;
        }
      }

      return moving;
    },
    hitTestPage: (side, u, v) => {
      if (flipActive) return null;
      const hs = findHotspotAt(side, u, v);
      if (hs) return hs.action;
      if (side === 'left' && spreadIndex > 0) return { kind: 'flip_prev' };
      if (side === 'right' && spreadIndex < getSpreadCount() - 1) return { kind: 'flip_next' };
      return null;
    },
    setHoveredHotspot: (side, u = 0, v = 0) => {
      if (!side || flipActive) {
        const changed = hoveredKey !== '';
        hoveredKey = '';
        pageHoverQuad.visible = false;
        return { changed, isInteractive: false, isLink: false };
      }
      const hs = findHotspotAt(side, u, v);
      if (!hs) {
        const canFlip =
          (side === 'left' && spreadIndex > 0) ||
          (side === 'right' && spreadIndex < getSpreadCount() - 1);
        const changed = hoveredKey !== '';
        hoveredKey = '';
        pageHoverQuad.visible = false;
        return { changed, isInteractive: canFlip, isLink: false };
      }
      const key = `${side}:${hs.x0}:${hs.y0}`;
      if (hoveredKey === key) {
        return { changed: false, isInteractive: true, isLink: true };
      }
      hoveredKey = key;

      // Position translucent hover quad directly over the clicked/hovered button on the 3D page!
      // Both left and right pages face +Y inside bookBody when open.
      const wWorld = ((hs.x1 - hs.x0) / PAGE_PX_W) * BOOK_PAGE_W;
      const hWorld = ((hs.y1 - hs.y0) / PAGE_PX_H) * BOOK_PAGE_H;
      const localU = (hs.x0 + hs.x1) / 2 / PAGE_PX_W;
      const localV = 1 - (hs.y0 + hs.y1) / 2 / PAGE_PX_H;
      const localX = (localU - 0.5) * BOOK_PAGE_W;
      const localZ = (0.5 - localV) * BOOK_PAGE_H;
      const cx =
        side === 'right'
          ? BOOK_PAGE_W / 2 + 0.015 + localX
          : -(BOOK_PAGE_W / 2 + 0.015) + localX;

      pageHoverQuad.scale.set(wWorld, hWorld, 1);
      pageHoverQuad.position.set(cx, COVER_T + BLOCK_T + 0.018, localZ);
      pageHoverQuad.rotation.set(-Math.PI / 2, 0, 0);
      pageHoverQuad.visible = true;
      return { changed: true, isInteractive: true, isLink: true };
    },
    rebuildContent: (nextProjects, nextCerts) => {
      pages.forEach((p) => p.texture.dispose());
      pages = buildAllPages(profile, nextProjects, nextCerts, maxAnisotropy);
      spreadIndex = Math.min(spreadIndex, getSpreadCount() - 1);
      applyStaticSpread(spreadIndex);
    },
    dispose: () => {
      pages.forEach((p) => p.texture.dispose());
      blankFallback.texture.dispose();
      coverFrontTex.dispose();
      endpaperTex.dispose();
      leafFrontGeo.dispose();
      leafBackGeo.dispose();
    },
  };
}
