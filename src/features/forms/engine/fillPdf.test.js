import { PDFDocument } from 'pdf-lib';
import { fillPdf } from './fillPdf';

async function buildTestPdf() {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([300, 300]);
  const form = pdfDoc.getForm();

  const nameField = form.createTextField('applicant.fullName');
  nameField.addToPage(page, { x: 10, y: 250, width: 200, height: 20 });

  const checkbox = form.createCheckBox('applicant.isMarried');
  checkbox.addToPage(page, { x: 10, y: 220, width: 20, height: 20 });

  return pdfDoc.save();
}

describe('fillPdf', () => {
  it('writes values into the correct named fields', async () => {
    const pdfBytes = await buildTestPdf();
    const filled = await fillPdf(pdfBytes, {
      'applicant.fullName': 'Maria Gomez',
      'applicant.isMarried': true,
    });

    const filledDoc = await PDFDocument.load(filled);
    const form = filledDoc.getForm();
    expect(form.getTextField('applicant.fullName').getText()).toBe('Maria Gomez');
    expect(form.getCheckBox('applicant.isMarried').isChecked()).toBe(true);
  });

  it('ignores field values that do not match any field on the PDF', async () => {
    const pdfBytes = await buildTestPdf();
    const filled = await fillPdf(pdfBytes, {
      'nonexistent.field': 'ignored',
      'applicant.fullName': 'Jose Lopez',
    });

    const filledDoc = await PDFDocument.load(filled);
    expect(filledDoc.getForm().getTextField('applicant.fullName').getText()).toBe('Jose Lopez');
  });
});
