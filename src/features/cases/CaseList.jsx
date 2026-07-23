import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCases } from './useCases';

export default function CaseList() {
  const { cases, loading, createCase } = useCases();
  const [name, setName] = useState('');

  async function handleCreate(e) {
    e.preventDefault();
    await createCase(name);
    setName('');
  }

  if (loading) return null;

  return (
    <div>
      <form onSubmit={handleCreate}>
        <label htmlFor="case-name">Case name</label>
        <input id="case-name" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit">Create case</button>
      </form>
      <ul>
        {cases.map((c) => (
          <li key={c.id}>
            <Link to={`/cases/${c.id}`}>{c.name}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
