import { resolveMapping } from './resolveMapping';

describe('resolveMapping', () => {
  it('pulls values from the profile of the person assigned to each field\'s role', () => {
    const mappingConfig = {
      fields: [
        { pdfField: 'Pt1Line1a_FamilyName', source: { role: 'petitioner', path: 'biographic.familyName' } },
        { pdfField: 'Pt2Line1a_FamilyName', source: { role: 'beneficiary', path: 'biographic.familyName' } },
      ],
    };
    const caseContext = {
      peopleByRole: {
        petitioner: { biographic: { familyName: 'Gomez' } },
        beneficiary: { biographic: { familyName: 'Lopez' } },
      },
    };

    expect(resolveMapping(mappingConfig, caseContext)).toEqual({
      Pt1Line1a_FamilyName: 'Gomez',
      Pt2Line1a_FamilyName: 'Lopez',
    });
  });

  it('resolves missing roles or paths to an empty string rather than throwing', () => {
    const mappingConfig = {
      fields: [{ pdfField: 'Pt3Line1a_FamilyName', source: { role: 'joint_sponsor', path: 'biographic.familyName' } }],
    };

    expect(resolveMapping(mappingConfig, { peopleByRole: {} })).toEqual({
      Pt3Line1a_FamilyName: '',
    });
  });

  it('resolves a matchValue entry to a boolean comparing against the profile value', () => {
    const mappingConfig = {
      fields: [
        { pdfField: 'Pt2Line9_Male', source: { role: 'petitioner', path: 'biographic.gender' }, matchValue: 'Male' },
        { pdfField: 'Pt2Line9_Female', source: { role: 'petitioner', path: 'biographic.gender' }, matchValue: 'Female' },
      ],
    };
    const caseContext = { peopleByRole: { petitioner: { biographic: { gender: 'Female' } } } };

    expect(resolveMapping(mappingConfig, caseContext)).toEqual({
      Pt2Line9_Male: false,
      Pt2Line9_Female: true,
    });
  });

  it('formats an ISO date (YYYY-MM-DD) to MM/DD/YYYY when the entry has format: "date"', () => {
    const mappingConfig = {
      fields: [{ pdfField: 'Pt2Line8_DateofBirth', source: { role: 'petitioner', path: 'biographic.dateOfBirth' }, format: 'date' }],
    };
    const caseContext = { peopleByRole: { petitioner: { biographic: { dateOfBirth: '1985-04-02' } } } };

    expect(resolveMapping(mappingConfig, caseContext)).toEqual({
      Pt2Line8_DateofBirth: '04/02/1985',
    });
  });
});
