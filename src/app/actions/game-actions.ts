'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { BUILDINGS, UNITS } from '@/game/config/entities';
import { normalizeOutpostName } from '@/game/config/naming';

/**
 * Thin Server Actions. Every state change goes through a Postgres RPC, which
 * locks the outpost row, recomputes costs/durations from the mirrored config,
 * and enforces ownership, queue limits, requirements and Berthing.
 */

export interface ActionState {
  ok: boolean;
  error?: string;
  message?: string;
  /** ISO timestamp the launched attack lands (launchAttack only). */
  arrivesAt?: string;
}

async function authed() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthenticated');
  return supabase;
}

export async function queueFacilityUpgrade(villageId: string, buildingKey: string): Promise<ActionState> {
  if (!BUILDINGS[buildingKey]) return { ok: false, error: 'Unknown facility' };
  const supabase = await authed();

  const { error } = await supabase.rpc('enqueue_building_upgrade', {
    p_village_id: villageId,
    p_building_key: buildingKey,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/outpost/${villageId}`);
  revalidatePath('/outpost/[id]/facility/[key]', 'page');
  return { ok: true, message: `${BUILDINGS[buildingKey].name} upgrade queued` };
}

export async function recruitUnits(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const villageId = String(formData.get('villageId') ?? '');
  const unitKey = String(formData.get('unitKey') ?? '');
  const count = Number.parseInt(String(formData.get('count') ?? '0'), 10);
  if (!UNITS[unitKey]) return { ok: false, error: 'Unknown unit' };
  if (!Number.isFinite(count) || count <= 0) return { ok: false, error: 'Enter a positive number of units' };

  const supabase = await authed();
  const { error } = await supabase.rpc('enqueue_unit_recruitment', {
    p_village_id: villageId,
    p_unit_key: unitKey,
    p_count: count,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath(`/outpost/${villageId}`);
  revalidatePath('/outpost/[id]/facility/[key]', 'page');
  return { ok: true, message: `${count} × ${UNITS[unitKey].name} queued` };
}

export async function launchAttack(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const originId = String(formData.get('originId') ?? '');
  const targetId = String(formData.get('targetId') ?? '');
  const units: Record<string, number> = {};
  for (const key of Object.keys(UNITS)) {
    const n = Number.parseInt(String(formData.get(`unit_${key}`) ?? '0'), 10);
    if (Number.isFinite(n) && n > 0) units[key] = n;
  }
  if (Object.keys(units).length === 0) return { ok: false, error: 'Select at least one unit' };

  const supabase = await authed();
  const { data: eventId, error } = await supabase.rpc('launch_attack', {
    p_origin_id: originId,
    p_target_id: targetId,
    p_units: units,
  });

  if (error) return { ok: false, error: error.message };

  const { data: event } = await supabase
    .from('game_events')
    .select('execute_at')
    .eq('id', eventId as number)
    .maybeSingle();

  revalidatePath('/sector');
  revalidatePath(`/outpost/${originId}`);
  return { ok: true, message: 'Mobile Infantry deployed', arrivesAt: event?.execute_at ?? undefined };
}

export async function spawnOutpost(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const quadrant = String(formData.get('quadrant') ?? 'RANDOM');
  const displayName = String(formData.get('displayName') ?? '').trim();
  const supabase = await authed();

  const { data, error } = await supabase.rpc('spawn_player_outpost', {
    p_quadrant: quadrant,
    p_display_name: displayName || null,
  });
  if (error) return { ok: false, error: error.message };
  redirect(`/outpost/${data as string}`);
}

export async function renameOutpost(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const villageId = String(formData.get('villageId') ?? '');
  const parsed = normalizeOutpostName(String(formData.get('name') ?? ''));
  if (!parsed.ok) return { ok: false, error: parsed.error };

  const supabase = await authed();
  const { data, error } = await supabase.rpc('rename_village', {
    p_village_id: villageId,
    p_name: parsed.name,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath('/outpost/[id]', 'layout');
  revalidatePath('/sector');
  return { ok: true, message: `Outpost renamed to ${(data as string) ?? parsed.name}` };
}

export async function markReportRead(reportId: string) {
  const supabase = await authed();
  await supabase.rpc('mark_report_read', { p_report_id: reportId });
}
