-- Outpost renaming (run by scripts/test-db.sh after 10_game_flow.sql).

\set QUIET on
\o /dev/null

CREATE FUNCTION pg_temp.assert(p_ok BOOLEAN, p_msg TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF NOT COALESCE(p_ok, FALSE) THEN RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg; END IF;
END $$;

CREATE FUNCTION pg_temp.expect_error(p_sql TEXT, p_fragment TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF POSITION(LOWER(p_fragment) IN LOWER(SQLERRM)) = 0 THEN
      RAISE EXCEPTION 'expected error containing "%", got "%" for: %', p_fragment, SQLERRM, p_sql;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'expected error containing "%", but statement succeeded: %', p_fragment, p_sql;
END $$;

INSERT INTO auth.users (id, email) VALUES
  ('cccccccc-0000-0000-0000-000000000003', 'charlie@example.test'),
  ('dddddddd-0000-0000-0000-000000000004', 'delta@example.test');

SET request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
SET ROLE authenticated;
SELECT spawn_player_outpost('NW', 'Charlie') AS c_village \gset

SELECT pg_temp.assert(rename_village(:'c_village', '  Forward   Base  ') = 'Forward Base', 'rename returns normalized name');
RESET ROLE;
SELECT x AS cx, y AS cy FROM villages WHERE id = :'c_village' \gset
SET ROLE authenticated;
SELECT pg_temp.assert(COUNT(*) = 1 AND MIN(name) = 'Forward Base', 'sector map shows new name')
  FROM get_sector_outposts(:cx, :cy, 1) WHERE id = :'c_village';

SELECT pg_temp.expect_error(format('SELECT rename_village(%L, %L)', :'c_village', 'ab'), '3–32 characters');
SELECT pg_temp.expect_error(format('SELECT rename_village(%L, %L)', :'c_village', repeat('x', 33)), '3–32 characters');
SELECT pg_temp.expect_error(format('SELECT rename_village(%L, NULL)', :'c_village'), '3–32 characters');
SELECT pg_temp.expect_error(format('SELECT rename_village(%L, %L)', :'c_village', 'Base' || chr(7) || 'One'), 'invalid characters');
SELECT pg_temp.expect_error(format('SELECT rename_village(%L, %L)', gen_random_uuid(), 'Nowhere'), 'not found');
SELECT pg_temp.assert(rename_village(:'c_village', repeat('🛰', 32)) = repeat('🛰', 32), 'length counts characters');
RESET ROLE;

-- Another commander cannot rename it.
SET request.jwt.claim.sub = 'dddddddd-0000-0000-0000-000000000004';
SET ROLE authenticated;
SELECT pg_temp.expect_error(format('SELECT rename_village(%L, %L)', :'c_village', 'Hijacked'), 'Unauthorized');
-- Neutral outposts cannot be renamed.
RESET ROLE;
SELECT id AS neutral FROM villages WHERE owner_id IS NULL LIMIT 1 \gset
SET ROLE authenticated;
SELECT pg_temp.expect_error(format('SELECT rename_village(%L, %L)', :'neutral', 'Mine Now'), 'Unauthorized');
-- Direct writes remain blocked by privileges.
SELECT pg_temp.expect_error(format('UPDATE villages SET name = %L WHERE id = %L', 'Direct', :'c_village'), 'permission denied');
RESET ROLE;

-- anon cannot call it.
SET ROLE anon;
SELECT pg_temp.expect_error(format('SELECT rename_village(%L, %L)', :'c_village', 'Anon Base'), 'permission denied');
RESET ROLE;

SELECT pg_temp.assert(name = repeat('🛰', 32), 'name unchanged by rejected attempts') FROM villages WHERE id = :'c_village';

\echo 'rename village: all assertions passed'
