import { useParams } from 'react-router-dom';

export default function CaseDetail() {
  const { caseId } = useParams();
  return <div data-testid="case-detail" data-case-id={caseId} />;
}
