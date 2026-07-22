// @vitest-environment node
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const ANON_KEY = process.env.SUPABASE_LOCAL_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

let userAId;
let userBId;
let userAClient;
let userBClient;
let caseIdOwnedByA;

beforeAll(async () => {
  const { data: userA } = await admin.auth.admin.createUser({
    email: 'user-a@test.local',
    password: 'password123',
    email_confirm: true,
  });
  userAId = userA.user.id;

  const { data: userB } = await admin.auth.admin.createUser({
    email: 'user-b@test.local',
    password: 'password123',
    email_confirm: true,
  });
  userBId = userB.user.id;

  userAClient = createClient(SUPABASE_URL, ANON_KEY);
  await userAClient.auth.signInWithPassword({ email: 'user-a@test.local', password: 'password123' });

  userBClient = createClient(SUPABASE_URL, ANON_KEY);
  await userBClient.auth.signInWithPassword({ email: 'user-b@test.local', password: 'password123' });

  const { data: created } = await userAClient
    .from('cases')
    .insert({ owner_id: userAId, name: "User A's case" })
    .select()
    .single();
  caseIdOwnedByA = created.id;
});

afterAll(async () => {
  await admin.from('cases').delete().eq('id', caseIdOwnedByA);
  await admin.auth.admin.deleteUser(userAId);
  await admin.auth.admin.deleteUser(userBId);
});

describe('cases RLS', () => {
  it('lets the owner read their own case', async () => {
    const { data, error } = await userAClient.from('cases').select().eq('id', caseIdOwnedByA);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it('hides the case from a different user', async () => {
    const { data, error } = await userBClient.from('cases').select().eq('id', caseIdOwnedByA);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });
});
