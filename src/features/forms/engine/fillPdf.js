import { PDFDocument } from 'pdf-lib';

export async function fillPdf(pdfBytes, fieldValues) {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const form = pdfDoc.getForm();

  for (const [fieldName, value] of Object.entries(fieldValues)) {
    const field = safeGetField(form, fieldName);
    if (!field) continue;

    if (typeof field.setText === 'function') {
      field.setText(value === '' || value == null ? '' : String(value));
    } else if (typeof field.check === 'function') {
      if (value) field.check();
      else field.uncheck();
    } else if (typeof field.select === 'function' && value) {
      try {
        field.select(String(value));
      } catch {
        // option not present on this field; leave unset
      }
    }
  }

  return pdfDoc.save();
}

function safeGetField(form, name) {
  try {
    return form.getField(name);
  } catch {
    return null;
  }
}
