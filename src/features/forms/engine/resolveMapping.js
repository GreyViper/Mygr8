import { getPath } from '../../../lib/pathUtils';

export function resolveMapping(mappingConfig, caseContext) {
  const values = {};
  for (const entry of mappingConfig.fields) {
    const person = caseContext.peopleByRole[entry.source.role];
    const rawValue = person ? getPath(person, entry.source.path) : undefined;

    if ('matchValue' in entry) {
      values[entry.pdfField] = rawValue === entry.matchValue;
    } else {
      values[entry.pdfField] = rawValue ?? '';
    }
  }
  return values;
}
