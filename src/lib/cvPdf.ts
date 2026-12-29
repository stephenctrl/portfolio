import type { CertificationBadge, ProfileData, ProjectRepo } from '../types/portfolio';

// Lightweight zero-dependency PDF 1.4 generator producing a real selectable-text CV document.

const PAGE_W = 612; // US Letter width in pt
const PAGE_H = 792; // US Letter height in pt
const MARGIN_X = 54;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

type PdfFontKey = 'F1' | 'F2' | 'F3' | 'F4';

interface DrawCommand {
  page: number;
  op: string;
}

function sanitizePdfText(input: string): string {
  // Normalize common Unicode punctuation to WinAnsi/PDFDocEncoding safe ASCII equivalents
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u2197/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapePdfString(text: string): string {
  return sanitizePdfText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function estimateCharWidth(char: string, size: number, bold: boolean): number {
  const factor = bold ? 1.06 : 1.0;
  if ('ilI.,:;!\'| '.includes(char)) return 0.28 * size * factor;
  if ('mwMWQGOD'.includes(char)) return 0.72 * size * factor;
  if (/[A-Z]/.test(char)) return 0.61 * size * factor;
  return 0.50 * size * factor;
}

function estimateWidth(text: string, size: number, bold: boolean): number {
  const clean = sanitizePdfText(text);
  let w = 0;
  for (let i = 0; i < clean.length; i++) {
    w += estimateCharWidth(clean[i], size, bold);
  }
  return w;
}

export function wrapPdfLines(
  text: string,
  maxWidth: number,
  fontSize: number,
  bold = false
): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estimateWidth(candidate, fontSize, bold) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function pdfTextOp(
  x: number,
  yTop: number,
  text: string,
  font: PdfFontKey,
  size: number,
  colorRgb: [number, number, number]
): string {
  const y = PAGE_H - yTop - size * 0.82;
  const [r, g, b] = colorRgb;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg BT /${font} ${size.toFixed(1)} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfString(text)}) Tj ET`;
}

function pdfLineOp(
  x1: number,
  yTop: number,
  x2: number,
  widthPt: number,
  colorRgb: [number, number, number]
): string {
  const y = PAGE_H - yTop;
  const [r, g, b] = colorRgb;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${widthPt.toFixed(2)} w ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`;
}

function encodeAsciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out[i] = code < 128 ? code : 63;
  }
  return out;
}

export function buildCvPdfBytes(
  profile: ProfileData,
  projects: ProjectRepo[],
  certifications: CertificationBadge[]
): Uint8Array {
  const commands: DrawCommand[] = [];
  let page = 0;
  let y = 52;

  const INK: [number, number, number] = [0.11, 0.10, 0.09];
  const MUTED: [number, number, number] = [0.34, 0.32, 0.30];
  const ACCENT: [number, number, number] = [0.42, 0.13, 0.12];
  const RULE: [number, number, number] = [0.76, 0.72, 0.65];

  const ensureSpace = (neededPt: number) => {
    if (y + neededPt > PAGE_H - 56) {
      page += 1;
      y = 52;
    }
  };

  const drawHeading = (title: string) => {
    ensureSpace(34);
    commands.push({ page, op: pdfTextOp(MARGIN_X, y, title.toUpperCase(), 'F4', 10.5, ACCENT) });
    y += 15;
    commands.push({ page, op: pdfLineOp(MARGIN_X, y, PAGE_W - MARGIN_X, 0.85, RULE) });
    y += 10;
  };

  // Header
  commands.push({ page, op: pdfTextOp(MARGIN_X, y, profile.fullName.toUpperCase(), 'F2', 22, INK) });
  y += 28;
  commands.push({ page, op: pdfTextOp(MARGIN_X, y, profile.title, 'F1', 11, MUTED) });
  y += 16;
  const metaLine = `${profile.location}  |  ${profile.availability}`;
  commands.push({ page, op: pdfTextOp(MARGIN_X, y, metaLine, 'F3', 9.2, MUTED) });
  y += 14;
  const contactLine = profile.contact.map((c) => `${c.label}: ${c.value}`).join('  |  ');
  for (const line of wrapPdfLines(contactLine, CONTENT_W, 8.6, false)) {
    commands.push({ page, op: pdfTextOp(MARGIN_X, y, line, 'F3', 8.6, ACCENT) });
    y += 12;
  }
  y += 6;
  commands.push({ page, op: pdfLineOp(MARGIN_X, y, PAGE_W - MARGIN_X, 1.4, ACCENT) });
  y += 18;

  // Profile Summary
  drawHeading('Profile');
  for (const line of wrapPdfLines(profile.bio, CONTENT_W, 9.8, false)) {
    commands.push({ page, op: pdfTextOp(MARGIN_X, y, line, 'F3', 9.8, INK) });
    y += 14;
  }
  y += 4;
  for (const line of wrapPdfLines(profile.focus, CONTENT_W, 9.6, false)) {
    commands.push({ page, op: pdfTextOp(MARGIN_X, y, line, 'F3', 9.6, MUTED) });
    y += 13.5;
  }
  y += 12;

  // Education & Experience
  drawHeading('Education & Experience');
  for (const exp of profile.experience) {
    ensureSpace(58);
    commands.push({ page, op: pdfTextOp(MARGIN_X, y, exp.role, 'F4', 10.6, INK) });
    const periodText = sanitizePdfText(exp.period);
    const pWidth = estimateWidth(periodText, 8.8, false);
    commands.push({
      page,
      op: pdfTextOp(PAGE_W - MARGIN_X - pWidth, y + 1, periodText, 'F3', 8.8, ACCENT),
    });
    y += 14;
    commands.push({ page, op: pdfTextOp(MARGIN_X, y, exp.org, 'F3', 9.6, MUTED) });
    y += 13;
    for (const line of wrapPdfLines(exp.summary, CONTENT_W, 9.4, false)) {
      commands.push({ page, op: pdfTextOp(MARGIN_X, y, line, 'F3', 9.4, INK) });
      y += 13;
    }
    y += 10;
  }

  // Technical Skills
  drawHeading('Technical Skills');
  for (const group of profile.skillGroups) {
    ensureSpace(22);
    const label = `${group.category}:`;
    commands.push({ page, op: pdfTextOp(MARGIN_X, y, label, 'F4', 9.6, INK) });
    const itemsText = group.items.join(', ');
    const lines = wrapPdfLines(itemsText, CONTENT_W - 118, 9.5, false);
    lines.forEach((line, idx) => {
      commands.push({ page, op: pdfTextOp(MARGIN_X + 118, y + idx * 13, line, 'F3', 9.5, MUTED) });
    });
    y += Math.max(1, lines.length) * 13 + 5;
  }
  y += 10;

  // Selected Projects
  if (projects.length > 0) {
    drawHeading('Selected Projects');
    for (const repo of projects) {
      ensureSpace(56);
      const year = Number.isFinite(Date.parse(repo.created_at))
        ? String(new Date(repo.created_at).getFullYear())
        : '';
      const meta = [repo.language, year].filter(Boolean).join(' | ');
      commands.push({ page, op: pdfTextOp(MARGIN_X, y, repo.name, 'F4', 10.4, INK) });
      if (meta) {
        const mw = estimateWidth(meta, 8.6, false);
        commands.push({
          page,
          op: pdfTextOp(PAGE_W - MARGIN_X - mw, y + 1, meta, 'F3', 8.6, ACCENT),
        });
      }
      y += 13.5;
      if (repo.description) {
        for (const line of wrapPdfLines(repo.description, CONTENT_W, 9.2, false)) {
          ensureSpace(14);
          commands.push({ page, op: pdfTextOp(MARGIN_X, y, line, 'F3', 9.2, INK) });
          y += 12.5;
        }
      }
      commands.push({ page, op: pdfTextOp(MARGIN_X, y, repo.url, 'F3', 8.1, MUTED) });
      y += 16;
    }
  }

  // Certifications (strictly honoring planned status)
  if (certifications.length > 0) {
    drawHeading('Certifications');
    for (const cert of certifications) {
      ensureSpace(24);
      const statusLabel = cert.status === 'planned' ? 'Planned' : cert.date;
      commands.push({ page, op: pdfTextOp(MARGIN_X, y, cert.title, 'F4', 9.6, INK) });
      const sw = estimateWidth(statusLabel, 8.6, false);
      commands.push({
        page,
        op: pdfTextOp(PAGE_W - MARGIN_X - sw, y, statusLabel, 'F3', 8.6, MUTED),
      });
      y += 14;
    }
    y += 8;
  }

  const totalPages = page + 1;

  // Footer page numbers
  for (let p = 0; p < totalPages; p++) {
    const footer = `${profile.fullName}  |  Curriculum Vitae  |  Page ${p + 1} of ${totalPages}`;
    const fw = estimateWidth(footer, 8.0, false);
    commands.push({
      page: p,
      op: pdfTextOp((PAGE_W - fw) / 2, PAGE_H - 36, footer, 'F3', 8.0, MUTED),
    });
  }

  const pageStreams: string[] = Array.from({ length: totalPages }, () => '');
  for (const cmd of commands) {
    pageStreams[cmd.page] = pageStreams[cmd.page]
      ? `${pageStreams[cmd.page]}\n${cmd.op}`
      : cmd.op;
  }

  // Build valid PDF 1.4 objects with exact byte offsets in xref table
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  // Font objects (standard PDF Type1 built-in fonts — zero embedding overhead)
  const f1 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>');
  const f2 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>');
  const f3 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const f4 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pagesObjId = objects.length + 1;
  addObj(''); // Placeholder for /Pages node

  const pageObjIds: number[] = [];
  for (let i = 0; i < totalPages; i++) {
    const stream = pageStreams[i];
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R /F4 ${f4} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageObjIds.push(pageId);
  }

  objects[pagesObjId - 1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjId} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encodeAsciiBytes(pdf);
}

export function downloadCvPdf(
  profile: ProfileData,
  projects: ProjectRepo[],
  certifications: CertificationBadge[]
): void {
  const bytes = buildCvPdfBytes(profile, projects, certifications);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${profile.name.replace(/\s+/g, '-')}-CV.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
