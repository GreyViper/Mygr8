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

  it('selects a valid dropdown option and leaves an invalid one unset', async () => {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([300, 300]);
    const form = pdfDoc.getForm();

    const validDropdown = form.createDropdown('applicant.state');
    validDropdown.addOptions(['CA', 'NY', 'TX']);
    validDropdown.addToPage(page, { x: 10, y: 190, width: 100, height: 20 });

    const invalidDropdown = form.createDropdown('applicant.otherState');
    invalidDropdown.addOptions(['CA', 'NY', 'TX']);
    invalidDropdown.addToPage(page, { x: 10, y: 160, width: 100, height: 20 });

    const pdfBytes = await pdfDoc.save();

    const filled = await fillPdf(pdfBytes, {
      'applicant.state': 'NY',
      'applicant.otherState': 'ZZ', // not a valid option
    });

    const filledDoc = await PDFDocument.load(filled);
    const filledForm = filledDoc.getForm();
    expect(filledForm.getDropdown('applicant.state').getSelected()).toEqual(['NY']);
    expect(filledForm.getDropdown('applicant.otherState').getSelected()).toEqual([]);
  });

  it('selects a valid radio option and leaves an invalid one unset', async () => {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([300, 300]);
    const form = pdfDoc.getForm();

    const validRadio = form.createRadioGroup('applicant.gender');
    validRadio.addOptionToPage('Male', page, { x: 10, y: 130, width: 20, height: 20 });
    validRadio.addOptionToPage('Female', page, { x: 40, y: 130, width: 20, height: 20 });

    const invalidRadio = form.createRadioGroup('applicant.otherGender');
    invalidRadio.addOptionToPage('Male', page, { x: 10, y: 100, width: 20, height: 20 });
    invalidRadio.addOptionToPage('Female', page, { x: 40, y: 100, width: 20, height: 20 });

    const pdfBytes = await pdfDoc.save();

    const filled = await fillPdf(pdfBytes, {
      'applicant.gender': 'Female',
      'applicant.otherGender': 'Unknown', // not a valid option
    });

    const filledDoc = await PDFDocument.load(filled);
    const filledForm = filledDoc.getForm();
    expect(filledForm.getRadioGroup('applicant.gender').getSelected()).toBe('Female');
    expect(filledForm.getRadioGroup('applicant.otherGender').getSelected()).toBeUndefined();
  });
});
