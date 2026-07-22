import { getPath } from '../../../lib/pathUtils';

export function resolveMapping(mappingConfig, caseContext) {
  const values = {};
  for (const entry of mappingConfig.fields) {
    const person = caseContext.peopleByRole[entry.source.role];
    const value = person ? getPath(person, entry.source.path) : undefined;
    values[entry.pdfField] = value ?? '';
  }
  return values;
}
