import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';

export function useCases() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser();
    const ownerId = userData.user.id;
    const { data } = await supabase.from('cases').select('id, name').eq('owner_id', ownerId);
    setCases(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createCase(name) {
    const { data: userData } = await supabase.auth.getUser();
    const ownerId = userData.user.id;
    const { data } = await supabase.from('cases').insert({ owner_id: ownerId, name }).select().single();
    setCases((prev) => [...prev, data]);
    return data;
  }

  return { cases, loading, createCase };
}
