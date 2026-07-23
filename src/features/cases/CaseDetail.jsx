import { useParams } from 'react-router-dom';
import PersonList from '../people/PersonList';
import FormReview from '../forms/FormReview';
import { usePeopleForCase } from '../people/usePeopleForCase';
import mappingConfig from '../forms/mappings/i130-2024-04.json';

export default function CaseDetail() {
  const { caseId } = useParams();
  const { people, loading, addPerson, reload } = usePeopleForCase(caseId);

  return (
    <div data-testid="case-detail" data-case-id={caseId}>
      <PersonList people={people} loading={loading} addPerson={addPerson} reload={reload} />
      <FormReview caseId={caseId} people={people} mappingConfig={mappingConfig} />
    </div>
  );
}
