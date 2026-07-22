import { getPath } from '../../../lib/pathUtils';

export function resolveMapping(mappingConfig, caseContext) {
  const values = {};
  for (const entry of mappingConfig.fields) {
    const person = caseContext.peopleByRole[entry.source.role];
    const rawValue = person ? getPath(person, entry.source.path) : undefined;

    if ('matchValue' in entry) {
      values[entry.pdfField] = rawValue === entry.matchValue;
    } else {
      values[entry.pdfField] = applyFormat(rawValue, entry.format) ?? '';
    }
  }
  return values;
}

function applyFormat(rawValue, format) {
  if (format === 'date' && typeof rawValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawValue)) {
    const [year, month, day] = rawValue.split('-');
    return `${month}/${day}/${year}`;
  }
  return rawValue;
}
