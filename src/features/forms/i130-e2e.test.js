// @vitest-environment node
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import mappingConfig from './mappings/i130-2024-04.json';
import { resolveMapping } from './engine/resolveMapping';
import { fillPdf } from './engine/fillPdf';

describe('I-130 end-to-end generation', () => {
  it('produces a filled PDF whose field values match the resolved case data', async () => {
    const caseContext = {
      peopleByRole: {
        petitioner: {
          biographic: {
            familyName: 'Gomez',
            givenName: 'Ana',
            dateOfBirth: '1985-04-02',
            cityOfBirth: 'Bogota',
            countryOfBirth: 'Colombia',
            gender: 'Female',
          },
          mailingAddress: { street: '123 Main St', city: 'Miami', state: 'FL', zip: '33101', country: 'United States' },
        },
        beneficiary: {
          biographic: {
            familyName: 'Lopez',
            givenName: 'Carlos',
            dateOfBirth: '1990-11-15',
            cityOfBirth: 'Medellin',
            countryOfBirth: 'Colombia',
            gender: 'Male',
          },
          mailingAddress: { street: '456 Oak Ave', city: 'Miami', state: 'FL', zip: '33102', country: 'United States' },
        },
      },
    };

    const values = resolveMapping(mappingConfig, caseContext);
    const blankPdfBytes = readFileSync(new URL('../../../assets/forms/i-130.pdf', import.meta.url));
    const filledBytes = await fillPdf(blankPdfBytes, values);

    const filledDoc = await PDFDocument.load(filledBytes);
    const form = filledDoc.getForm();

    for (const entry of mappingConfig.fields) {
      const expected = values[entry.pdfField];
      const field = form.getField(entry.pdfField);

      if ('matchValue' in entry) {
        expect(field.isChecked()).toBe(expected);
      } else if (expected) {
        // Empty strings are legitimately unassertable (no value to compare against
        // a rendered field), but a real resolved value must round-trip exactly.
        if (field.constructor.name === 'PDFDropdown') {
          expect(field.getSelected()).toEqual([expected]);
        } else if (field.constructor.name === 'PDFRadioGroup') {
          expect(field.getSelected()).toBe(expected);
        } else {
          expect(field.getText()).toBe(expected);
        }
      }
    }
  });
});
