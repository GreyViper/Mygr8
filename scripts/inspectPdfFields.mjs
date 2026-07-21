import { readFileSync } from 'node:fs';
import { PDFDocument, PDFName } from 'pdf-lib';

const filePath = process.argv[2];
if (!filePath) {
  console.error('Usage: node scripts/inspectPdfFields.mjs <path-to-pdf>');
  process.exit(1);
}

const bytes = readFileSync(filePath);
const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });

const acroForm = pdfDoc.catalog.lookup(PDFName.of('AcroForm'));
const hasXfa = Boolean(acroForm && acroForm.has && acroForm.has(PDFName.of('XFA')));
console.log('Has XFA entry on AcroForm:', hasXfa);

const form = pdfDoc.getForm();
const fields = form.getFields();
console.log(`Field count: ${fields.length}`);
for (const field of fields) {
  console.log(`${field.getName()}\t(${field.constructor.name})`);
}
