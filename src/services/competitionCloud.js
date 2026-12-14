import { supabase } from '../lib/supabaseClient';

const LOCAL_KEY = 'liontactic-competitions-v1';
const REMOVED_KEY = 'liontactic-removed-demo-competitions-v1';

export function readLocalCompetitions() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]').filter(item => !item.demo); }
  catch { return []; }
}

export async function migrateLocalCompetitions(userId) {
  if (!userId) return;
  const local = readLocalCompetitions().filter(item => item.ownerId === userId || item.role === 'owner');
  for (const item of local) {
    const payload = { ...item, ownerId: userId, role: 'owner' };
    const { data: existing, error: lookupError } = await supabase.from('competition_records')
      .select('id').eq('id', String(item.id)).maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) {
      const { error } = await supabase.from('competition_records').insert({
        id: String(item.id), owner_id: userId, data: payload,
      });
      if (error) throw error;
    }
  }
}

export async function listMyCompetitions(userId) {
  if (!userId) return [];
  // Cloud is now the sole source of truth. Do not automatically re-import
  // legacy localStorage rows on every page load: deleted cloud leagues would
  // otherwise be recreated from stale browser data.
  const { data, error } = await supabase
    .from('competition_records')
    .select('id, owner_id, data, created_at, updated_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  // The cloud list loaded successfully; remove only the obsolete competition
  // list keys. Match and round data use separate keys and remain untouched.
  clearLegacyCompetitionStorage();
  return (data || []).map(row => ({
    ...row.data,
    id: row.id,
    ownerId: row.owner_id,
    role: row.owner_id === userId ? 'owner' : 'participant',
    demo: false,
  }));
}

export async function createCloudCompetition(competition, userId) {
  const payload = { ...competition, ownerId: userId, role: 'owner', demo: false };
  const { error } = await supabase.from('competition_records').insert({
    id: String(competition.id), owner_id: userId, data: payload,
  });
  if (error) throw error;
  return payload;
}

export async function updateCloudCompetition(competition, userId) {
  if (!competition?.id || !userId) return;
  const payload = { ...competition, ownerId: competition.ownerId || userId };
  const { error } = await supabase.from('competition_records')
    .update({ data: payload, updated_at: new Date().toISOString() })
    .eq('id', String(competition.id))
    .eq('owner_id', userId);
  if (error) throw error;
}

export async function sendCloudCompetitionInvite(competitionId, identifier) {
  const { data, error } = await supabase.rpc('send_competition_invitation', {
    p_competition_id: String(competitionId),
    p_identifier: identifier.trim(),
  });
  if (error) throw error;
  return data;
}

export async function getMyCompetitionInvitations() {
  const { data, error } = await supabase.rpc('get_my_competition_invitations');
  if (error) throw error;
  return data || [];
}

export async function respondToCloudCompetitionInvite(invitationId, accept) {
  const { data, error } = await supabase.rpc('respond_competition_invitation', {
    p_invitation_id: invitationId,
    p_accept: Boolean(accept),
  });
  if (error) throw error;
  return data;
}

export async function deleteCloudCompetition(competitionId, userId) {
  const { data, error } = await supabase.from('competition_records')
    .delete().eq('id', String(competitionId)).eq('owner_id', userId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('The competition was not deleted. Check that you are its creator and that your account has permission to delete it.');
  return data[0];
}

export function clearLegacyCompetitionStorage() {
  localStorage.removeItem(LOCAL_KEY);
  localStorage.removeItem(REMOVED_KEY);
}

// Shared fixtures/round state: Supabase is the source of truth for every account.
export async function loadCompetitionSharedState(competitionId) {
  const { data, error } = await supabase.from('competition_shared_state')
    .select('fixtures, closed_rounds, updated_at').eq('competition_id', String(competitionId)).maybeSingle();
  if (error) throw error;
  return data || { fixtures: [], closed_rounds: {} };
}

export async function saveCompetitionSharedState(competitionId, fixtures, closedRounds = {}) {
  const { data, error } = await supabase.rpc('save_competition_shared_state', {
    p_competition_id: String(competitionId),
    p_fixtures: fixtures || [],
    p_closed_rounds: closedRounds || {},
  });
  if (error) throw error;
  return data;
}

// Participant proposals are appended server-side so each role can submit safely.
export async function submitCompetitionMatchAction(competitionId, matchId, action, payload = {}) {
  const { data, error } = await supabase.rpc('submit_competition_match_action', {
    p_competition_id: String(competitionId), p_match_id: String(matchId),
    p_action: String(action), p_payload: payload || {},
  });
  if (error) throw error;
  return data;
}
