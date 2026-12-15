import 'server-only';

import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import type { ResourceBag } from '@/game/config/entities';

export interface VillageRow {
  id: string;
  owner_id: string | null;
  name: string;
  x: number;
  y: number;
  bonus_type: string | null;
  points: number;
  loyalty: number;
  resources: ResourceBag;
  last_updated_at: string;
}

export interface GameEventRow {
  id: number;
  village_id: string;
  target_village_id: string | null;
  queue_type: string;
  event_type: 'BUILD_COMPLETE' | 'RECRUIT_COMPLETE' | 'ARMY_ARRIVE' | 'ARMY_RETURN';
  payload: Record<string, unknown>;
  execute_at: string;
  created_at: string;
  status: string;
}

export interface SectorOutpost {
  id: string;
  name: string;
  x: number;
  y: number;
  owner_id: string | null;
  owner_name: string | null;
  bonus_type: string | null;
  points: number;
  is_own: boolean;
}

export interface BattleReportRow {
  id: string;
  attacker_owner_id: string | null;
  defender_owner_id: string | null;
  outcome: 'attacker_win' | 'defender_win';
  report_data: Record<string, unknown>;
  attacker_read: boolean;
  defender_read: boolean;
  created_at: string;
}

/** Resolves the signed-in user or redirects to /login. */
export async function requireUser() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  return { supabase, user };
}

export async function getOwnVillages() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from('villages')
    .select('id, owner_id, name, x, y, bonus_type, points, loyalty, resources, last_updated_at')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return { supabase, user, villages: (data ?? []) as VillageRow[] };
}
