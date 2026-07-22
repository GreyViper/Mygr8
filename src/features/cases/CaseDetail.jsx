import { useParams } from 'react-router-dom';
import PersonList from '../people/PersonList';

export default function CaseDetail() {
  const { caseId } = useParams();
  return (
    <div data-testid="case-detail" data-case-id={caseId}>
      <PersonList caseId={caseId} />
    </div>
  );
}
