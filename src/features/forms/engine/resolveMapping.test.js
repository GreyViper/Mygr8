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
});
