-- Outpost renaming. Mirrors OUTPOST_NAME in src/game/config/naming.ts.
-- Names are trimmed, internal whitespace runs collapse to one space, and the
-- result must be 3–32 characters with no control characters.

CREATE OR REPLACE FUNCTION rename_village(p_village_id UUID, p_name TEXT)
RETURNS TEXT AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_owner UUID;
  v_name TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthenticated'; END IF;

  SELECT owner_id INTO v_owner FROM villages WHERE id = p_village_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Outpost not found'; END IF;
  IF v_owner IS DISTINCT FROM v_uid THEN RAISE EXCEPTION 'Unauthorized outpost access'; END IF;

  v_name := regexp_replace(BTRIM(COALESCE(p_name, '')), '\s+', ' ', 'g');

  IF v_name ~ '[\x01-\x1F\x7F]' THEN
    RAISE EXCEPTION 'Outpost name contains invalid characters';
  END IF;
  IF char_length(v_name) < 3 OR char_length(v_name) > 32 THEN
    RAISE EXCEPTION 'Outpost name must be 3–32 characters';
  END IF;

  UPDATE villages SET name = v_name WHERE id = p_village_id;
  PERFORM touch_player(v_uid);
  RETURN v_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION rename_village(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION rename_village(UUID, TEXT) TO authenticated;
