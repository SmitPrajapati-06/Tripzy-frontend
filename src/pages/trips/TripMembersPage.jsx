import { useOutletContext, useSearchParams } from 'react-router';
import { MemberManager } from '../../components/members/MemberManager';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function TripMembersPage() {
  const { trip } = useOutletContext();
  useDocumentTitle(`Members · ${trip.name}`);
  const [params, setParams] = useSearchParams();
  return (
    <MemberManager
      trip={trip}
      view={params.get('view')}
      onSelect={(id) => setParams(id === 'members' ? {} : { view: id }, { replace: true })}
    />
  );
}
