import assert from 'node:assert/strict';
import test from 'node:test';
import { CERTIFICATIONS } from '../data/certifications';
import { PROFILE } from '../data/profile';
import { buildCvPdfBytes, wrapPdfLines } from './cvPdf';

test('wrapPdfLines splits long paragraphs without losing words', () => {
  const sample =
    'Building practical machine learning systems and dependable full-stack engineering software.';
  const lines = wrapPdfLines(sample, 180, 10, false);
  assert.ok(lines.length >= 2);
  assert.equal(lines.join(' '), sample);
});

test('buildCvPdfBytes produces a valid PDF 1.4 document with exact xref and real CV data', () => {
  const bytes = buildCvPdfBytes(
    PROFILE,
    [
      {
        name: 'sample-ml-pipeline',
        description: 'End-to-end ETL and machine learning workflow.',
        url: 'https://github.com/stephenctrl/sample-ml-pipeline',
        created_at: '2025-04-01T00:00:00Z',
        language: 'Python',
      },
    ],
    CERTIFICATIONS
  );
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
  assert.ok(text.includes('MARC STEPHEN PANGAN'));
  assert.ok(text.includes('sample-ml-pipeline'));
  assert.ok(text.includes('Planned'));

  // Verify xref table points accurately to object headers
  const startXrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startXrefMatch);
  const xrefPos = Number(startXrefMatch[1]);
  assert.ok(text.slice(xrefPos, xrefPos + 4) === 'xref');

  const obj1Entry = text.match(/(\d{10}) 00000 n /);
  assert.ok(obj1Entry);
  const obj1Pos = Number(obj1Entry[1]);
  assert.ok(text.slice(obj1Pos, obj1Pos + 7) === '1 0 obj');
});
