import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';

const ROLES = ['petitioner', 'beneficiary', 'spouse', 'child', 'sponsor', 'joint_sponsor'];

export function usePeopleForCase(caseId) {
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('case_people')
      .select('role, people (id, display_name, profile)')
      .eq('case_id', caseId);
    setPeople((data ?? []).map((row) => ({ ...row.people, role: row.role })));
    setLoading(false);
  }, [caseId]);

  useEffect(() => {
    load();
  }, [load]);

  async function addPerson({ displayName, role }) {
    const { data: userData } = await supabase.auth.getUser();
    const { data: person } = await supabase
      .from('people')
      .insert({ owner_id: userData.user.id, display_name: displayName, profile: {} })
      .select()
      .single();
    await supabase.from('case_people').insert({ case_id: caseId, person_id: person.id, role });
    await load();
  }

  return { people, loading, addPerson, reload: load, ROLES };
}
