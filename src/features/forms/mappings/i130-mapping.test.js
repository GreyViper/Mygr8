// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import mappingConfig from './i130-2024-04.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// mappingConfig.pdfAsset is repo-root-relative (e.g. "assets/forms/i-130.pdf");
// this file lives at src/features/forms/mappings, four levels below the root.
const repoRoot = path.resolve(__dirname, '../../../..');

describe('I-130 mapping config', () => {
  it('has at least one field mapped for both petitioner and beneficiary roles', () => {
    const roles = new Set(mappingConfig.fields.map((f) => f.source.role));
    expect(roles.has('petitioner')).toBe(true);
    expect(roles.has('beneficiary')).toBe(true);
  });

  it('has no duplicate pdfField entries', () => {
    const pdfFields = mappingConfig.fields.map((f) => f.pdfField);
    expect(new Set(pdfFields).size).toBe(pdfFields.length);
  });

  it('every pdfField resolves against the real I-130 PDF', async () => {
    const pdfPath = path.join(repoRoot, mappingConfig.pdfAsset);
    const bytes = readFileSync(pdfPath);
    const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const form = pdfDoc.getForm();

    for (const entry of mappingConfig.fields) {
      expect(() => form.getField(entry.pdfField), entry.pdfField).not.toThrow();
    }
  });
});
