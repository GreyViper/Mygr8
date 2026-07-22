import { usePeopleForCase } from './usePeopleForCase';
import AddPersonForm from './AddPersonForm';

export default function PersonList({ caseId }) {
  const { people, loading, addPerson } = usePeopleForCase(caseId);

  if (loading) return null;

  return (
    <div>
      <AddPersonForm onAdd={addPerson} />
      <ul>
        {people.map((p) => (
          <li key={`${p.id}-${p.role}`}>
            {p.display_name} — {p.role}
          </li>
        ))}
      </ul>
    </div>
  );
}
