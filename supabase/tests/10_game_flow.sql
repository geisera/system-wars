-- End-to-end game flow against the migrated schema (run by scripts/test-db.sh).
-- Uses the stubbed auth.uid() (request.jwt.claim.sub) and the authenticated role.

\set QUIET on
\o /dev/null
CREATE TEMP TABLE t (k TEXT PRIMARY KEY, v TEXT);
GRANT ALL ON t TO authenticated;

CREATE FUNCTION pg_temp.assert(p_ok BOOLEAN, p_msg TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF NOT COALESCE(p_ok, FALSE) THEN RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg; END IF;
END $$;

-- Generic "this statement must fail with a message containing X" helper.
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
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alpha@example.test'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bravo@example.test');

-- ---------------------------------------------------------------- spawning
SET request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT spawn_player_outpost('NE', 'Alpha') AS a_village \gset
SELECT pg_temp.assert(spawn_player_outpost('SW') = :'a_village', 'spawn is idempotent');
RESET ROLE;

SET request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
SET ROLE authenticated;
SELECT spawn_player_outpost('SW', 'Bravo') AS b_village \gset
RESET ROLE;

SELECT pg_temp.assert(x >= 500 AND y <= 500 AND SQRT(POWER(x-500,2)+POWER(y-500,2)) BETWEEN 5 AND 12, 'Alpha spawned in NE near the core')
FROM villages WHERE id = :'a_village';
SELECT pg_temp.assert(x <= 500 AND y >= 500, 'Bravo spawned in SW') FROM villages WHERE id = :'b_village';
SELECT pg_temp.assert(COUNT(*) = 8, 'spawned outpost has all 8 facilities') FROM village_buildings WHERE village_id = :'a_village';
SELECT pg_temp.assert(points = 26, 'starting points 26') FROM villages WHERE id = :'a_village';

SELECT pg_temp.assert(COUNT(*) >= 1, 'neutral outpost within 4-8 fields of Alpha')
FROM villages n, villages a
WHERE a.id = :'a_village' AND n.owner_id IS NULL
  AND SQRT(POWER(n.x-a.x,2)+POWER(n.y-a.y,2)) BETWEEN 4 AND 8;

-- Spawn many more players to stress the buffers and frontier growth.
DO $$
DECLARE u UUID;
BEGIN
  FOR i IN 1..60 LOOP
    INSERT INTO auth.users (email) VALUES ('p' || i || '@example.test') RETURNING id INTO u;
    PERFORM set_config('request.jwt.claim.sub', u::TEXT, true);
    PERFORM spawn_player_outpost((ARRAY['NE','NW','SE','SW','RANDOM'])[1 + i % 5]);
  END LOOP;
END $$;
SET request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';

SELECT pg_temp.assert(COUNT(*) = 0, '2-field exclusion buffer between all outposts')
FROM villages a JOIN villages b ON a.id < b.id
WHERE ABS(a.x-b.x) <= 2 AND ABS(a.y-b.y) <= 2;

SELECT pg_temp.assert(COUNT(*) = 0, '4-field dispersion between Anomaly Outposts')
FROM villages a JOIN villages b ON a.id < b.id
WHERE a.bonus_type IS NOT NULL AND b.bonus_type IS NOT NULL AND ABS(a.x-b.x) <= 4 AND ABS(a.y-b.y) <= 4;

SELECT pg_temp.assert(frontier_radius > 6, 'frontier radius expanded') FROM world_state;
SELECT pg_temp.assert(COUNT(*) >= 62, 'every player got a neutral neighbour') FROM villages WHERE owner_id IS NULL;

-- ---------------------------------------------------------------- RLS
SET ROLE authenticated;
SELECT pg_temp.assert(COUNT(*) = 1, 'villages table only exposes own outposts') FROM villages;
SELECT pg_temp.assert(COUNT(*) >= 2, 'sector RPC exposes public map data')
FROM get_sector_outposts((SELECT x FROM villages LIMIT 1), (SELECT y FROM villages LIMIT 1), 12);
SELECT pg_temp.expect_error($q$INSERT INTO villages (name, x, y) VALUES ('hack', 1, 1)$q$, 'permission denied');
SELECT pg_temp.expect_error($q$UPDATE village_units SET count = 999$q$, 'permission denied');
SELECT pg_temp.expect_error($q$SELECT process_due_game_events()$q$, 'permission denied');
SELECT pg_temp.expect_error($q$SELECT seed_neutral_outposts(1, 1, 5)$q$, 'permission denied');
SELECT pg_temp.expect_error($q$SELECT sync_village_resources('$q$ || :'b_village' || $q$')$q$, 'permission denied');
SELECT pg_temp.expect_error($q$SELECT enqueue_building_upgrade('$q$ || :'b_village' || $q$', 'command_bunker')$q$, 'Unauthorized');
RESET ROLE;

-- ---------------------------------------------------------------- building queue
SET ROLE authenticated;
SELECT enqueue_building_upgrade(:'a_village', 'command_bunker') AS ev1 \gset
SELECT pg_temp.assert((payload->>'target_level')::INT = 2, 'first upgrade targets level 2') FROM game_events WHERE id = :ev1;
SELECT pg_temp.assert(ROUND((resources->>'compute')::NUMERIC) BETWEEN 500 - 113 AND 500 - 113 + 2, 'cost deducted (compute 113 for CB 2)')
FROM villages WHERE id = :'a_village';
SELECT enqueue_building_upgrade(:'a_village', 'command_bunker') AS ev2 \gset
SELECT pg_temp.assert((payload->>'target_level')::INT = 3, 'second queued upgrade targets level 3') FROM game_events WHERE id = :ev2;
SELECT pg_temp.assert(
  (SELECT execute_at FROM game_events WHERE id = :ev2) > (SELECT execute_at FROM game_events WHERE id = :ev1),
  'queued build starts after the previous one');
SELECT pg_temp.expect_error($q$SELECT enqueue_building_upgrade('$q$ || :'a_village' || $q$', 'compute_array')$q$, 'queue full');
SELECT pg_temp.expect_error($q$SELECT enqueue_building_upgrade('$q$ || :'a_village' || $q$', 'infantry_garrison')$q$, 'queue full');
RESET ROLE;

UPDATE game_events SET execute_at = NOW() - INTERVAL '1 second' WHERE village_id = :'a_village' AND status = 'pending';
SELECT pg_temp.assert(process_due_game_events() = 2, 'dispatcher processed two builds');
SELECT pg_temp.assert(level = 3, 'command bunker reached level 3') FROM village_buildings WHERE village_id = :'a_village' AND building_key = 'command_bunker';
SELECT pg_temp.assert(points = 46, 'points +10 per level') FROM villages WHERE id = :'a_village';

-- Requirements
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$SELECT enqueue_building_upgrade('$q$ || :'a_village' || $q$', 'perimeter_fortifications')$q$, 'Requires');
RESET ROLE;
UPDATE villages SET resources = '{"compute": 900, "hyperite": 900, "duranium": 900}', last_updated_at = NOW() WHERE id = :'a_village';
SET ROLE authenticated;
SELECT enqueue_building_upgrade(:'a_village', 'infantry_garrison') AS ev3 \gset
RESET ROLE;
UPDATE game_events SET execute_at = NOW() - INTERVAL '1 second' WHERE id = :ev3;
SELECT process_due_game_events();
SELECT pg_temp.assert(level = 1, 'infantry garrison built') FROM village_buildings WHERE village_id = :'a_village' AND building_key = 'infantry_garrison';

-- Lazy resource catch-up respects production and storage cap
UPDATE villages SET resources = '{"compute": 0, "hyperite": 0, "duranium": 0}', last_updated_at = NOW() - INTERVAL '2 hours' WHERE id = :'a_village';
SELECT pg_temp.assert(ROUND((sync_village_resources(:'a_village')->>'compute')::NUMERIC) = 60, 'Compute Array L1 yields 30/h');
UPDATE villages SET last_updated_at = NOW() - INTERVAL '1000 hours' WHERE id = :'a_village';
SELECT pg_temp.assert((sync_village_resources(:'a_village')->>'compute')::NUMERIC = 1000, 'storage cap clamps resources');

-- ---------------------------------------------------------------- recruitment
UPDATE villages SET resources = '{"compute": 1000, "hyperite": 1000, "duranium": 1000}', last_updated_at = NOW() WHERE id = :'a_village';
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$SELECT enqueue_unit_recruitment('$q$ || :'a_village' || $q$', 'mobile_infantry', 5000)$q$, 'Berthing');
SELECT pg_temp.expect_error($q$SELECT enqueue_unit_recruitment('$q$ || :'a_village' || $q$', 'mobile_infantry', 0)$q$, 'Invalid');
SELECT enqueue_unit_recruitment(:'a_village', 'mobile_infantry', 3) AS rec \gset
SELECT pg_temp.assert(ROUND((resources->>'duranium')::NUMERIC) = 1000 - 180, 'recruit cost deducted') FROM villages WHERE id = :'a_village';
SELECT pg_temp.assert((payload->>'remaining_count')::INT = 3 AND (payload->>'unit_seconds')::INT = 180, 'batch payload') FROM game_events WHERE id = :rec;
RESET ROLE;

DO $$
DECLARE n INT;
BEGIN
  FOR i IN 1..3 LOOP
    UPDATE game_events SET execute_at = NOW() - INTERVAL '1 second'
    WHERE event_type = 'RECRUIT_COMPLETE' AND status = 'pending';
    PERFORM process_due_game_events();
  END LOOP;
END $$;
SELECT pg_temp.assert(count = 3, 'chained RECRUIT_COMPLETE added 3 units') FROM village_units WHERE village_id = :'a_village' AND unit_key = 'mobile_infantry';
SELECT pg_temp.assert(COUNT(*) = 0, 'recruit chain finished') FROM game_events WHERE event_type = 'RECRUIT_COMPLETE' AND status = 'pending';

-- ---------------------------------------------------------------- raiding
SELECT n.id AS target, SQRT(POWER(n.x-a.x,2)+POWER(n.y-a.y,2)) AS dist
FROM villages n, villages a
WHERE a.id = :'a_village' AND n.owner_id IS NULL
ORDER BY dist LIMIT 1 \gset
UPDATE village_units SET count = 60 WHERE village_id = :'a_village';
UPDATE village_units SET count = 0 WHERE village_id = :'target';
UPDATE villages SET resources = '{"compute": 400, "hyperite": 400, "duranium": 400}', last_updated_at = NOW() WHERE id = :'target';
UPDATE village_buildings SET level = 0 WHERE village_id = :'target' AND building_key = 'perimeter_fortifications';

SET ROLE authenticated;
SELECT pg_temp.expect_error($q$SELECT launch_attack('$q$ || :'a_village' || $q$', '$q$ || :'b_village' || $q$', '{"mobile_infantry": 1}')$q$, 'protection');
SELECT pg_temp.expect_error($q$SELECT launch_attack('$q$ || :'a_village' || $q$', '$q$ || :'target' || $q$', '{"mobile_infantry": 999}')$q$, 'Insufficient');
SELECT pg_temp.expect_error($q$SELECT launch_attack('$q$ || :'a_village' || $q$', '$q$ || :'target' || $q$', '{"mobile_infantry": -5}')$q$, 'Invalid');
SELECT launch_attack(:'a_village', :'target', '{"mobile_infantry": 50}') AS atk \gset
SELECT pg_temp.assert(count = 10, 'troops left the garrison') FROM village_units WHERE village_id = :'a_village';
SELECT pg_temp.assert((payload->>'travel_ms')::NUMERIC = GREATEST(1000, ROUND(:dist * 14 * 60000)), 'travel time = distance x 14 min/field')
FROM game_events WHERE id = :atk;
RESET ROLE;

SET request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
SET ROLE authenticated;
SELECT pg_temp.assert(COUNT(*) = 0, 'other players cannot see the march') FROM game_events WHERE id = :atk;
RESET ROLE;
SET request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';

UPDATE game_events SET execute_at = NOW() - INTERVAL '1 second' + INTERVAL '0.437 seconds' WHERE id = :atk;
SELECT process_due_game_events();
SELECT pg_temp.assert(status = 'done', 'arrival processed') FROM game_events WHERE id = :atk;
SELECT id AS report, outcome, report_data FROM battle_reports ORDER BY created_at DESC LIMIT 1 \gset
SELECT pg_temp.assert(:'outcome' = 'attacker_win', 'attacker beats empty Abandoned Outpost');
SELECT id AS ret, execute_at AS ret_at, payload AS ret_payload FROM game_events WHERE event_type = 'ARMY_RETURN' AND status = 'pending' \gset
SELECT pg_temp.assert(EXTRACT(MICROSECONDS FROM :'ret_at'::TIMESTAMPTZ)::BIGINT % 1000000 = 0, 'return lands on .000 ms');
SELECT pg_temp.assert(
  (:'ret_payload'::JSONB->'loot'->>'compute')::INT + (:'ret_payload'::JSONB->'loot'->>'hyperite')::INT + (:'ret_payload'::JSONB->'loot'->>'duranium')::INT
    <= (:'ret_payload'::JSONB->'units'->>'mobile_infantry')::INT * 35, 'loot within carry capacity');
SELECT pg_temp.assert((:'ret_payload'::JSONB->'units'->>'mobile_infantry')::INT BETWEEN 1 AND 50, 'survivors returning');
SELECT pg_temp.assert(ROUND((resources->>'compute')::NUMERIC) < 400, 'target was looted') FROM villages WHERE id = :'target';

UPDATE villages SET resources = '{"compute": 0, "hyperite": 0, "duranium": 0}', last_updated_at = NOW() WHERE id = :'a_village';
UPDATE game_events SET execute_at = NOW() - INTERVAL '1 second' WHERE id = :ret;
SELECT process_due_game_events();
SELECT pg_temp.assert(count = 10 + (:'ret_payload'::JSONB->'units'->>'mobile_infantry')::INT, 'survivors rejoined garrison')
FROM village_units WHERE village_id = :'a_village';
SELECT pg_temp.assert(FLOOR((resources->>'compute')::NUMERIC) >= (:'ret_payload'::JSONB->'loot'->>'compute')::INT, 'loot delivered')
FROM villages WHERE id = :'a_village';

SET ROLE authenticated;
SELECT pg_temp.assert(COUNT(*) = 1, 'attacker can read own report') FROM battle_reports;
SELECT mark_report_read(:'report');
RESET ROLE;
SELECT pg_temp.assert(attacker_read, 'report marked read') FROM battle_reports WHERE id = :'report';

-- Defender win: heavily garrisoned target
INSERT INTO village_units (village_id, unit_key, count) VALUES (:'target', 'mobile_infantry', 200)
ON CONFLICT (village_id, unit_key) DO UPDATE SET count = 200;
SET ROLE authenticated;
SELECT launch_attack(:'a_village', :'target', '{"mobile_infantry": 5}') AS atk2 \gset
RESET ROLE;
UPDATE game_events SET execute_at = NOW() - INTERVAL '1 second' WHERE id = :atk2;
SELECT process_due_game_events();
SELECT pg_temp.assert(outcome = 'defender_win', 'defender wins') FROM battle_reports ORDER BY created_at DESC LIMIT 1;
SELECT pg_temp.assert(count BETWEEN 190 AND 200, 'defender losses scale with (loser/winner)^1.5') FROM village_units WHERE village_id = :'target';
SELECT pg_temp.assert(COUNT(*) = 0, 'no return march after defeat') FROM game_events WHERE event_type = 'ARMY_RETURN' AND status = 'pending';

-- Poison events are isolated
INSERT INTO game_events (village_id, queue_type, event_type, payload, execute_at)
VALUES (:'a_village', 'build', 'BOGUS', '{}', NOW() - INTERVAL '1 second');
SELECT process_due_game_events();
SELECT pg_temp.assert(status = 'failed' AND error LIKE 'Unknown event type%', 'unknown event marked failed') FROM game_events WHERE event_type = 'BOGUS';

-- ---------------------------------------------------------------- NPC growth & abandonment
SELECT SUM(points) AS npc_points_before FROM villages WHERE owner_id IS NULL \gset
SELECT tick_npc_outpost_growth(1000, 1.0) AS grown \gset
SELECT pg_temp.assert(:grown > 0, 'NPC growth tick upgraded neutral outposts');
SELECT pg_temp.assert(SUM(points) = :npc_points_before + :grown * 10, 'NPC points track growth') FROM villages WHERE owner_id IS NULL;

UPDATE players SET last_active_at = NOW() - INTERVAL '15 days' WHERE id = 'bbbbbbbb-0000-0000-0000-000000000002';
SELECT pg_temp.assert(abandon_inactive_players() = 1, 'one inactive outpost abandoned');
SELECT pg_temp.assert(owner_id IS NULL AND npc_auto_grow AND name LIKE 'Abandoned%', 'inactive outpost became Abandoned') FROM villages WHERE id = :'b_village';

\echo 'game flow: all assertions passed'
