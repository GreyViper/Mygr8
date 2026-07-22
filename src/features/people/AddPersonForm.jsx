import { useState } from 'react';

const ROLES = ['petitioner', 'beneficiary', 'spouse', 'child', 'sponsor', 'joint_sponsor'];

export default function AddPersonForm({ onAdd }) {
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState(ROLES[0]);

  function handleSubmit(e) {
    e.preventDefault();
    onAdd({ displayName, role });
    setDisplayName('');
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="display-name">Display name</label>
      <input id="display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      <label htmlFor="role">Role</label>
      <select id="role" value={role} onChange={(e) => setRole(e.target.value)}>
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <button type="submit">Add person</button>
    </form>
  );
}
