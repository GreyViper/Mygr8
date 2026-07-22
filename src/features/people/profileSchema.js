export const PROFILE_SCHEMA = [
  {
    section: 'biographic',
    label: 'Biographic Information',
    fields: [
      { key: 'biographic.familyName', label: 'Family Name (Last Name)', type: 'text', required: true },
      { key: 'biographic.givenName', label: 'Given Name (First Name)', type: 'text', required: true },
      { key: 'biographic.middleName', label: 'Middle Name', type: 'text', required: false },
      { key: 'biographic.dateOfBirth', label: 'Date of Birth', type: 'date', required: true },
      { key: 'biographic.gender', label: 'Gender', type: 'select', options: ['Male', 'Female'], required: true },
      { key: 'biographic.cityOfBirth', label: 'City/Town/Village of Birth', type: 'text', required: true },
      { key: 'biographic.countryOfBirth', label: 'Country of Birth', type: 'text', required: true },
    ],
  },
  {
    section: 'contact',
    label: 'Mailing Address',
    fields: [
      { key: 'mailingAddress.street', label: 'Street Address', type: 'text', required: true },
      { key: 'mailingAddress.unit', label: 'Apt/Ste/Flr', type: 'text', required: false },
      { key: 'mailingAddress.city', label: 'City or Town', type: 'text', required: true },
      { key: 'mailingAddress.state', label: 'State', type: 'text', required: false },
      { key: 'mailingAddress.zip', label: 'ZIP Code', type: 'text', required: false },
      { key: 'mailingAddress.country', label: 'Country', type: 'text', required: true },
    ],
  },
  {
    section: 'identifiers',
    label: 'Identifiers',
    fields: [
      { key: 'identifiers.alienNumber', label: 'A-Number', type: 'text', required: false },
      { key: 'identifiers.passportNumber', label: 'Passport Number', type: 'text', required: false },
      { key: 'identifiers.ssn', label: 'Social Security Number', type: 'text', required: false },
    ],
  },
];
