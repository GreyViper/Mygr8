import mappingConfig from './i130-2024-04.json';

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
});
