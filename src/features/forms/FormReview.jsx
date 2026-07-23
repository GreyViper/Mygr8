import { useMemo, useState } from 'react';
import { resolveMapping } from './engine/resolveMapping';
import { fillPdf } from './engine/fillPdf';
import { supabase } from '../../lib/supabaseClient';

export default function FormReview({ caseId, people, mappingConfig }) {
  const peopleByRole = useMemo(() => {
    const map = {};
    for (const person of people) {
      map[person.role] = person.profile;
    }
    return map;
  }, [people]);

  const resolvedValues = useMemo(
    () => resolveMapping(mappingConfig, { peopleByRole }),
    [mappingConfig, peopleByRole]
  );

  const [overrides, setOverrides] = useState({});
  const mergedValues = { ...resolvedValues, ...overrides };

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  async function handleGenerate() {
    setGenerating(true);
    setGenerateError('');
    try {
      const pdfUrl = import.meta.env.BASE_URL + mappingConfig.pdfUrl.replace(/^\//, '');
      const response = await fetch(pdfUrl);
      if (!response.ok) {
        throw new Error(`Could not load the blank PDF (status ${response.status})`);
      }
      const blankBytes = new Uint8Array(await response.arrayBuffer());
      const filledBytes = await fillPdf(blankBytes, mergedValues);

      const blob = new Blob([filledBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${mappingConfig.formType}.pdf`;
      link.click();
      URL.revokeObjectURL(url);

      await supabase.from('generated_forms').insert({
        case_id: caseId,
        form_type: mappingConfig.formType,
        mapping_version: mappingConfig.edition,
      });
    } catch (err) {
      setGenerateError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div>
      <table>
        <tbody>
          {mappingConfig.fields.map((field) => (
            <tr key={field.pdfField}>
              <td>{field.pdfField}</td>
              <td>
                {'matchValue' in field ? (
                  <input
                    type="checkbox"
                    checked={Boolean(mergedValues[field.pdfField])}
                    onChange={(e) => setOverrides((prev) => ({ ...prev, [field.pdfField]: e.target.checked }))}
                  />
                ) : (
                  <input
                    value={mergedValues[field.pdfField] ?? ''}
                    onChange={(e) => setOverrides((prev) => ({ ...prev, [field.pdfField]: e.target.value }))}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={handleGenerate} disabled={generating}>
        {generating ? 'Generating…' : `Generate ${mappingConfig.formType}`}
      </button>
      {generateError && <p role="alert">{generateError}</p>}
    </div>
  );
}
