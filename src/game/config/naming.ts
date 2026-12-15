/** Outpost naming rules. Mirrored in supabase/migrations/20260101000004_rename_village.sql. */
export const OUTPOST_NAME = {
  minLength: 3,
  maxLength: 32,
} as const;

export type OutpostNameResult = { ok: true; name: string } | { ok: false; error: string };

/** Trims, collapses whitespace and validates a proposed outpost name (same rules as rename_village). */
export function normalizeOutpostName(raw: string): OutpostNameResult {
  if (/[\u0000-\u0008\u000E-\u001F\u007F]/.test(raw)) {
    return { ok: false, error: 'Outpost name contains invalid characters' };
  }
  const name = raw.trim().replace(/\s+/g, ' ');
  const length = [...name].length;
  if (length < OUTPOST_NAME.minLength || length > OUTPOST_NAME.maxLength) {
    return { ok: false, error: `Outpost name must be ${OUTPOST_NAME.minLength}–${OUTPOST_NAME.maxLength} characters` };
  }
  return { ok: true, name };
}
