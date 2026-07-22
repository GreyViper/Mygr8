import { useState } from 'react';
import { usePeopleForCase } from './usePeopleForCase';
import AddPersonForm from './AddPersonForm';
import ProfileEditor from './ProfileEditor';
import { supabase } from '../../lib/supabaseClient';

export default function PersonList({ caseId }) {
  const { people, loading, addPerson } = usePeopleForCase(caseId);
  const [editingId, setEditingId] = useState(null);

  if (loading) return null;

  async function handleSaveProfile(personId, updatedProfile) {
    await supabase.from('people').update({ profile: updatedProfile }).eq('id', personId);
    setEditingId(null);
  }

  return (
    <div>
      <AddPersonForm onAdd={addPerson} />
      <ul>
        {people.map((p) => (
          <li key={`${p.id}-${p.role}`}>
            {p.display_name} — {p.role}
            <button type="button" onClick={() => setEditingId(p.id)}>
              Edit profile
            </button>
            {editingId === p.id && (
              <ProfileEditor profile={p.profile} onSave={(updated) => handleSaveProfile(p.id, updated)} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
