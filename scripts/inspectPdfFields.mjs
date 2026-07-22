import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, PDFName } from 'pdf-lib';

const filePath = process.argv[2];
const outPath = process.argv[3];
if (!filePath || !outPath) {
  console.error('Usage: node scripts/inspectPdfFields.mjs <path-to-pdf> <output-report-path>');
  process.exit(1);
}

const bytes = readFileSync(filePath);
const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });

const acroForm = pdfDoc.catalog.lookup(PDFName.of('AcroForm'));
const hasXfaBeforeGetForm = Boolean(acroForm && acroForm.has && acroForm.has(PDFName.of('XFA')));

const form = pdfDoc.getForm();
const fields = form.getFields();

const lines = [
  `Has XFA entry on AcroForm (before getForm()): ${hasXfaBeforeGetForm}`,
  `Field count: ${fields.length}`,
  ...fields.map((field) => `${field.getName()}\t(${field.constructor.name})`),
];
const report = lines.join('\n') + '\n';

writeFileSync(outPath, report);
console.log(report);
