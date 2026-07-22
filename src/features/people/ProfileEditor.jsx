import { useState } from 'react';
import { getPath, setPath } from '../../lib/pathUtils';
import { PROFILE_SCHEMA } from './profileSchema';

export default function ProfileEditor({ profile, onSave }) {
  // Guards against a null/undefined profile (e.g. an unset JSONB column) --
  // without this, the first handleChange call throws inside setPath.
  const [draft, setDraft] = useState(profile ?? {});
  const [error, setError] = useState('');

  function handleChange(key, value) {
    const next = structuredClone(draft);
    setPath(next, key, value);
    setDraft(next);
  }

  function handleSubmit(e) {
    e.preventDefault();
    for (const section of PROFILE_SCHEMA) {
      for (const field of section.fields) {
        if (field.required && !getPath(draft, field.key)) {
          setError(`${field.label} is required`);
          return;
        }
      }
    }
    setError('');
    onSave(draft);
  }

  return (
    <form onSubmit={handleSubmit}>
      {PROFILE_SCHEMA.map((section) => (
        <fieldset key={section.section}>
          <legend>{section.label}</legend>
          {section.fields.map((field) => (
            <div key={field.key}>
              <label htmlFor={field.key}>{field.label}</label>
              {field.type === 'select' ? (
                <select
                  id={field.key}
                  value={getPath(draft, field.key) ?? ''}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                >
                  <option value="" />
                  {field.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={field.key}
                  type={field.type}
                  value={getPath(draft, field.key) ?? ''}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                />
              )}
            </div>
          ))}
        </fieldset>
      ))}
      {error && <p role="alert">{error}</p>}
      <button type="submit">Save profile</button>
    </form>
  );
}
