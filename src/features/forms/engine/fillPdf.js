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
      selectIfValidOption(field, String(value));
    }
  }

  return pdfDoc.save();
}

// PDFDropdown.select() silently accepts an option not in the field's list
// (it enables free-text editing rather than throwing) — unlike
// PDFRadioGroup.select(), which throws for an invalid option. Both field
// types expose getOptions(), so checking membership explicitly before
// calling select() gives the same "leave unset if invalid" behavior for
// both, without depending on which one would or wouldn't throw. The
// try/catch below is a defensive fallback for any select()-capable field
// type that doesn't expose getOptions() (none of pdf-lib's current field
// types omit it, but this keeps the function safe if that ever changes).
function selectIfValidOption(field, value) {
  if (typeof field.getOptions === 'function') {
    if (!field.getOptions().includes(value)) return;
    field.select(value);
    return;
  }
  try {
    field.select(value);
  } catch {
    // option not present on this field; leave unset
  }
}

function safeGetField(form, name) {
  try {
    return form.getField(name);
  } catch {
    return null;
  }
}
