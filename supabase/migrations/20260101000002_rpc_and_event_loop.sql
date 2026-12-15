-- System Wars: PL/pgSQL game engine, player RPCs, world generation and the event loop.
--
-- Authoritative math mirrors src/game/math/formulas.ts using the config rows in
-- game_*_defs / game_world_config (generated from src/game/config by migration 003).
-- Player-facing RPCs recompute cost, duration and travel time server-side so clients
-- cannot submit their own numbers.

-- ---------------------------------------------------------------------------
-- 1. Config & formula helpers (internal)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION gc_world()
RETURNS JSONB LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT config FROM game_world_config WHERE id = 1;
$$;

CREATE OR REPLACE FUNCTION gc_num(p_path TEXT[])
RETURNS NUMERIC LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT (config #>> p_path)::NUMERIC FROM game_world_config WHERE id = 1;
$$;

-- Mirrors JavaScript Math.round on IEEE doubles so SQL and TypeScript agree exactly.
CREATE OR REPLACE FUNCTION fn_js_round(p_value DOUBLE PRECISION)
RETURNS NUMERIC LANGUAGE sql IMMUTABLE AS $$
  SELECT FLOOR(p_value + 0.5)::NUMERIC;
$$;

CREATE OR REPLACE FUNCTION fn_bonus_multiplier(p_bonus_type TEXT, p_field TEXT)
RETURNS NUMERIC LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  v_b game_bonus_defs;
BEGIN
  IF p_bonus_type IS NULL THEN RETURN 1.0; END IF;
  SELECT * INTO v_b FROM game_bonus_defs WHERE key = p_bonus_type;
  IF NOT FOUND THEN RETURN 1.0; END IF;
  RETURN CASE p_field
    WHEN 'storage' THEN v_b.storage_multiplier
    WHEN 'berthing' THEN v_b.berthing_multiplier
    WHEN 'build' THEN v_b.build_speed_multiplier
    WHEN 'recruit' THEN v_b.recruit_speed_multiplier
    ELSE COALESCE((v_b.production ->> p_field)::NUMERIC, 1.0)
  END;
END;
$$;

CREATE OR REPLACE FUNCTION fn_hourly_production(p_level INT, p_mult NUMERIC DEFAULT 1.0)
RETURNS NUMERIC LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT ((CASE WHEN p_level <= 0 THEN 5 ELSE 30 * POWER(1.163118::FLOAT8, p_level - 1) END)
         * gc_num('{worldSpeed}')::FLOAT8 * p_mult::FLOAT8)::NUMERIC;
$$;

CREATE OR REPLACE FUNCTION fn_storage_capacity(p_level INT, p_mult NUMERIC DEFAULT 1.0)
RETURNS NUMERIC LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_level <= 0 THEN 1000
              ELSE fn_js_round(1000 * POWER(1.2294934::FLOAT8, p_level - 1) * p_mult::FLOAT8) END;
$$;

CREATE OR REPLACE FUNCTION fn_berthing_capacity(p_level INT, p_mult NUMERIC DEFAULT 1.0)
RETURNS NUMERIC LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_level <= 0 THEN 240
              ELSE fn_js_round(240 * POWER(1.172103::FLOAT8, p_level - 1) * p_mult::FLOAT8) END;
$$;

CREATE OR REPLACE FUNCTION fn_building_pop_total(p_key TEXT, p_level INT)
RETURNS INT LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN p_level <= 0 OR d.base_pop = 0 THEN 0
              ELSE fn_js_round(d.base_pop::FLOAT8 * POWER(d.pop_factor::FLOAT8, p_level - 1))::INT END
  FROM game_building_defs d WHERE d.key = p_key;
$$;

CREATE OR REPLACE FUNCTION fn_build_cost(p_key TEXT, p_level INT)
RETURNS JSONB LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT jsonb_build_object(
    'compute',  fn_js_round((d.base_cost->>'compute')::FLOAT8  * POWER((d.cost_factor->>'compute')::FLOAT8,  p_level - 1)),
    'hyperite', fn_js_round((d.base_cost->>'hyperite')::FLOAT8 * POWER((d.cost_factor->>'hyperite')::FLOAT8, p_level - 1)),
    'duranium', fn_js_round((d.base_cost->>'duranium')::FLOAT8 * POWER((d.cost_factor->>'duranium')::FLOAT8, p_level - 1))
  )
  FROM game_building_defs d WHERE d.key = p_key;
$$;

CREATE OR REPLACE FUNCTION fn_build_duration_seconds(
  p_key TEXT, p_level INT, p_hq_level INT, p_mult NUMERIC DEFAULT 1.0
) RETURNS INT LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT GREATEST(1, fn_js_round(
    (CASE WHEN p_level <= 2
          THEN d.base_build_seconds::FLOAT8 * 1.18 * POWER(d.build_time_factor::FLOAT8, -13)
          ELSE d.base_build_seconds::FLOAT8 * 1.18
               * POWER(d.build_time_factor::FLOAT8, (p_level - 1) - 14.0::FLOAT8 / (p_level - 1)) END)
    * POWER(1.05::FLOAT8, -p_hq_level)
    / (gc_num('{worldSpeed}')::FLOAT8 * p_mult::FLOAT8)
  ))::INT
  FROM game_building_defs d WHERE d.key = p_key;
$$;

CREATE OR REPLACE FUNCTION fn_unit_train_seconds(p_unit_key TEXT, p_facility_level INT, p_mult NUMERIC DEFAULT 1.0)
RETURNS INT LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT GREATEST(1, fn_js_round(
    u.base_train_seconds::FLOAT8 * POWER(1.06::FLOAT8, -(GREATEST(1, p_facility_level) - 1))
    / (gc_num('{worldSpeed}')::FLOAT8 * p_mult::FLOAT8)
  ))::INT
  FROM game_unit_defs u WHERE u.key = p_unit_key;
$$;

CREATE OR REPLACE FUNCTION fn_building_level(p_village_id UUID, p_key TEXT)
RETURNS INT LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE((SELECT level FROM village_buildings WHERE village_id = p_village_id AND building_key = p_key), 0);
$$;

CREATE OR REPLACE FUNCTION fn_village_storage_cap(p_village_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT fn_storage_capacity(fn_building_level(v.id, 'storage_vault'), fn_bonus_multiplier(v.bonus_type, 'storage'))
  FROM villages v WHERE v.id = p_village_id;
$$;

CREATE OR REPLACE FUNCTION fn_village_berthing_cap(p_village_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT fn_berthing_capacity(fn_building_level(v.id, 'habitation_module'), fn_bonus_multiplier(v.bonus_type, 'berthing'))
  FROM villages v WHERE v.id = p_village_id;
$$;

-- Berthing consumed: facilities (including queued levels), garrison, recruitment
-- batches still in training and troops away on marches.
CREATE OR REPLACE FUNCTION fn_village_pop_used(p_village_id UUID)
RETURNS INT LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  v_total INT := 0;
BEGIN
  SELECT v_total + COALESCE(SUM(fn_building_pop_total(d.key, lv.level)), 0)
  INTO v_total
  FROM game_building_defs d
  CROSS JOIN LATERAL (
    SELECT GREATEST(
      fn_building_level(p_village_id, d.key),
      COALESCE((SELECT MAX((e.payload->>'target_level')::INT) FROM game_events e
                WHERE e.village_id = p_village_id AND e.queue_type = 'build'
                  AND e.status IN ('pending', 'processing') AND e.payload->>'building_key' = d.key), 0)
    ) AS level
  ) lv;

  SELECT v_total + COALESCE(SUM(vu.count * u.pop_cost), 0) INTO v_total
  FROM village_units vu JOIN game_unit_defs u ON u.key = vu.unit_key
  WHERE vu.village_id = p_village_id;

  SELECT v_total + COALESCE(SUM((e.payload->>'remaining_count')::INT * u.pop_cost), 0) INTO v_total
  FROM game_events e JOIN game_unit_defs u ON u.key = e.payload->>'unit_key'
  WHERE e.village_id = p_village_id AND e.event_type = 'RECRUIT_COMPLETE' AND e.status IN ('pending', 'processing');

  SELECT v_total + COALESCE(SUM(m.value::INT * u.pop_cost), 0) INTO v_total
  FROM game_events e
  CROSS JOIN LATERAL jsonb_each_text(e.payload->'units') m
  JOIN game_unit_defs u ON u.key = m.key
  WHERE e.village_id = p_village_id AND e.queue_type = 'march' AND e.status IN ('pending', 'processing');

  RETURN v_total;
END;
$$;

CREATE OR REPLACE FUNCTION fn_player_points(p_owner UUID)
RETURNS INT LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE(SUM(points), 0)::INT FROM villages WHERE owner_id = p_owner;
$$;

CREATE OR REPLACE FUNCTION fn_is_field_clear(p_x INT, p_y INT, p_buffer INT)
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT p_x BETWEEN 0 AND 999 AND p_y BETWEEN 0 AND 999 AND NOT EXISTS (
    SELECT 1 FROM villages
    WHERE x BETWEEN p_x - p_buffer AND p_x + p_buffer
      AND y BETWEEN p_y - p_buffer AND p_y + p_buffer
  );
$$;

CREATE OR REPLACE FUNCTION fn_is_anomaly_clear(p_x INT, p_y INT, p_buffer INT)
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM villages
    WHERE bonus_type IS NOT NULL
      AND x BETWEEN p_x - p_buffer AND p_x + p_buffer
      AND y BETWEEN p_y - p_buffer AND p_y + p_buffer
  );
$$;

CREATE OR REPLACE FUNCTION touch_player(p_uid UUID)
RETURNS VOID LANGUAGE sql SET search_path = public AS $$
  UPDATE players SET last_active_at = NOW()
  WHERE id = p_uid AND last_active_at < NOW() - INTERVAL '1 minute';
$$;

-- ---------------------------------------------------------------------------
-- 2. Lazy Resource Catch-Up
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION sync_village_resources(p_village_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_village villages;
  v_elapsed_hours NUMERIC;
  v_cap NUMERIC;
  v_new_res JSONB;
BEGIN
  SELECT * INTO v_village FROM villages WHERE id = p_village_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Outpost not found'; END IF;

  v_elapsed_hours := EXTRACT(EPOCH FROM (NOW() - v_village.last_updated_at)) / 3600.0;
  IF v_elapsed_hours <= 0 THEN
    RETURN v_village.resources;
  END IF;

  v_cap := fn_village_storage_cap(p_village_id);

  v_new_res := jsonb_build_object(
    'compute', LEAST(v_cap, (v_village.resources->>'compute')::NUMERIC
      + fn_hourly_production(fn_building_level(p_village_id, 'compute_array'),
                             fn_bonus_multiplier(v_village.bonus_type, 'compute')) * v_elapsed_hours),
    'hyperite', LEAST(v_cap, (v_village.resources->>'hyperite')::NUMERIC
      + fn_hourly_production(fn_building_level(p_village_id, 'hyperite_extractor'),
                             fn_bonus_multiplier(v_village.bonus_type, 'hyperite')) * v_elapsed_hours),
    'duranium', LEAST(v_cap, (v_village.resources->>'duranium')::NUMERIC
      + fn_hourly_production(fn_building_level(p_village_id, 'duranium_foundry'),
                             fn_bonus_multiplier(v_village.bonus_type, 'duranium')) * v_elapsed_hours)
  );

  UPDATE villages
  SET resources = v_new_res, last_updated_at = NOW()
  WHERE id = p_village_id;

  RETURN v_new_res;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Deducts p_cost from an already-synced resource bag; raises if insufficient.
CREATE OR REPLACE FUNCTION fn_spend_resources(p_village_id UUID, p_res JSONB, p_cost JSONB)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (p_res->>'compute')::NUMERIC < (p_cost->>'compute')::NUMERIC
     OR (p_res->>'hyperite')::NUMERIC < (p_cost->>'hyperite')::NUMERIC
     OR (p_res->>'duranium')::NUMERIC < (p_cost->>'duranium')::NUMERIC THEN
    RAISE EXCEPTION 'Insufficient resources';
  END IF;

  UPDATE villages
  SET resources = jsonb_build_object(
    'compute', (p_res->>'compute')::NUMERIC - (p_cost->>'compute')::NUMERIC,
    'hyperite', (p_res->>'hyperite')::NUMERIC - (p_cost->>'hyperite')::NUMERIC,
    'duranium', (p_res->>'duranium')::NUMERIC - (p_cost->>'duranium')::NUMERIC
  )
  WHERE id = p_village_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Player RPCs: facility upgrades, recruitment, attacks
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enqueue_building_upgrade(
  p_village_id UUID,
  p_building_key TEXT
) RETURNS BIGINT AS $$
DECLARE
  v_village villages;
  v_def game_building_defs;
  v_queue_count INT;
  v_last_execute TIMESTAMPTZ;
  v_current INT;
  v_queued INT;
  v_target INT;
  v_req RECORD;
  v_pop_delta INT;
  v_cost JSONB;
  v_duration INT;
  v_res JSONB;
  v_start_time TIMESTAMPTZ;
  v_event_id BIGINT;
BEGIN
  SELECT * INTO v_village FROM villages WHERE id = p_village_id FOR UPDATE;
  IF NOT FOUND OR v_village.owner_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized outpost access';
  END IF;

  SELECT * INTO v_def FROM game_building_defs WHERE key = p_building_key;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown facility %', p_building_key; END IF;

  SELECT COUNT(*), MAX(execute_at) INTO v_queue_count, v_last_execute
  FROM game_events
  WHERE village_id = p_village_id AND queue_type = 'build' AND status = 'pending';

  IF v_queue_count >= gc_num('{buildQueueLimit}') THEN
    RAISE EXCEPTION 'Build queue full (max % in v1)', gc_num('{buildQueueLimit}');
  END IF;

  v_current := fn_building_level(p_village_id, p_building_key);
  SELECT COUNT(*) INTO v_queued FROM game_events
  WHERE village_id = p_village_id AND queue_type = 'build' AND status = 'pending'
    AND payload->>'building_key' = p_building_key;
  v_target := v_current + v_queued + 1;

  IF v_target > v_def.max_level THEN
    RAISE EXCEPTION 'Facility already at max level';
  END IF;

  FOR v_req IN SELECT key, value::INT AS level FROM jsonb_each_text(v_def.requirements) LOOP
    IF fn_building_level(p_village_id, v_req.key) < v_req.level THEN
      RAISE EXCEPTION 'Requires % level %', v_req.key, v_req.level;
    END IF;
  END LOOP;

  v_pop_delta := fn_building_pop_total(p_building_key, v_target) - fn_building_pop_total(p_building_key, v_target - 1);
  IF v_pop_delta > 0 AND fn_village_pop_used(p_village_id) + v_pop_delta > fn_village_berthing_cap(p_village_id) THEN
    RAISE EXCEPTION 'Insufficient Berthing (upgrade the Habitation Module)';
  END IF;

  v_cost := fn_build_cost(p_building_key, v_target);
  v_duration := fn_build_duration_seconds(
    p_building_key, v_target,
    fn_building_level(p_village_id, 'command_bunker'),
    fn_bonus_multiplier(v_village.bonus_type, 'build')
  );

  v_res := sync_village_resources(p_village_id);
  PERFORM fn_spend_resources(p_village_id, v_res, v_cost);

  v_start_time := GREATEST(COALESCE(v_last_execute, NOW()), NOW());

  INSERT INTO game_events (village_id, queue_type, event_type, payload, execute_at)
  VALUES (
    p_village_id,
    'build',
    'BUILD_COMPLETE',
    jsonb_build_object(
      'building_key', p_building_key,
      'target_level', v_target,
      'cost', v_cost,
      'duration_seconds', v_duration
    ),
    v_start_time + make_interval(secs => v_duration)
  )
  RETURNING id INTO v_event_id;

  PERFORM touch_player(auth.uid());
  RETURN v_event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION enqueue_unit_recruitment(
  p_village_id UUID,
  p_unit_key TEXT,
  p_count INT
) RETURNS BIGINT AS $$
DECLARE
  v_village villages;
  v_unit game_unit_defs;
  v_queue_type TEXT;
  v_facility_level INT;
  v_batches INT;
  v_queue_end TIMESTAMPTZ;
  v_unit_seconds INT;
  v_cost JSONB;
  v_res JSONB;
  v_event_id BIGINT;
BEGIN
  IF p_count IS NULL OR p_count <= 0 OR p_count > 10000 THEN
    RAISE EXCEPTION 'Invalid unit count';
  END IF;

  SELECT * INTO v_village FROM villages WHERE id = p_village_id FOR UPDATE;
  IF NOT FOUND OR v_village.owner_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized outpost access';
  END IF;

  SELECT * INTO v_unit FROM game_unit_defs WHERE key = p_unit_key;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown unit %', p_unit_key; END IF;

  v_facility_level := fn_building_level(p_village_id, v_unit.building_key);
  IF v_facility_level < 1 THEN
    RAISE EXCEPTION 'Requires % level 1', v_unit.building_key;
  END IF;

  v_queue_type := 'recruit_' || v_unit.building_key;

  SELECT COUNT(*),
         MAX(execute_at + make_interval(secs => ((payload->>'remaining_count')::INT - 1) * (payload->>'unit_seconds')::INT))
  INTO v_batches, v_queue_end
  FROM game_events
  WHERE village_id = p_village_id AND queue_type = v_queue_type AND status IN ('pending', 'processing');

  IF v_batches >= gc_num('{recruitQueueLimit}') THEN
    RAISE EXCEPTION 'Recruitment queue full (max % batches)', gc_num('{recruitQueueLimit}');
  END IF;

  IF fn_village_pop_used(p_village_id) + p_count * v_unit.pop_cost > fn_village_berthing_cap(p_village_id) THEN
    RAISE EXCEPTION 'Insufficient Berthing (upgrade the Habitation Module)';
  END IF;

  v_cost := jsonb_build_object(
    'compute', (v_unit.cost->>'compute')::NUMERIC * p_count,
    'hyperite', (v_unit.cost->>'hyperite')::NUMERIC * p_count,
    'duranium', (v_unit.cost->>'duranium')::NUMERIC * p_count
  );
  v_unit_seconds := fn_unit_train_seconds(p_unit_key, v_facility_level, fn_bonus_multiplier(v_village.bonus_type, 'recruit'));

  v_res := sync_village_resources(p_village_id);
  PERFORM fn_spend_resources(p_village_id, v_res, v_cost);

  INSERT INTO game_events (village_id, queue_type, event_type, payload, execute_at)
  VALUES (
    p_village_id,
    v_queue_type,
    'RECRUIT_COMPLETE',
    jsonb_build_object(
      'unit_key', p_unit_key,
      'remaining_count', p_count,
      'total_count', p_count,
      'unit_seconds', v_unit_seconds
    ),
    GREATEST(COALESCE(v_queue_end, NOW()), NOW()) + make_interval(secs => v_unit_seconds)
  )
  RETURNING id INTO v_event_id;

  PERFORM touch_player(auth.uid());
  RETURN v_event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- p_units: {"mobile_infantry": 25}. Travel time is computed here from coordinates.
CREATE OR REPLACE FUNCTION launch_attack(
  p_origin_id UUID,
  p_target_id UUID,
  p_units JSONB
) RETURNS BIGINT AS $$
DECLARE
  v_origin villages;
  v_target villages;
  v_unit RECORD;
  v_available INT;
  v_total INT := 0;
  v_slowest NUMERIC := 0;
  v_clean JSONB := '{}'::JSONB;
  v_distance NUMERIC;
  v_travel_ms BIGINT;
  v_protected_until TIMESTAMPTZ;
  v_event_id BIGINT;
BEGIN
  IF p_origin_id = p_target_id OR p_units IS NULL OR jsonb_typeof(p_units) <> 'object' THEN
    RAISE EXCEPTION 'Invalid target or unit count';
  END IF;

  SELECT * INTO v_origin FROM villages WHERE id = p_origin_id FOR UPDATE;
  IF NOT FOUND OR v_origin.owner_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized origin outpost';
  END IF;

  SELECT * INTO v_target FROM villages WHERE id = p_target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Target outpost not found'; END IF;
  IF v_target.owner_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot attack your own outpost';
  END IF;

  IF v_target.owner_id IS NOT NULL THEN
    SELECT protection_until INTO v_protected_until FROM players WHERE id = v_target.owner_id;
    IF v_protected_until > NOW() THEN
      RAISE EXCEPTION 'Target is under newbie protection until %', v_protected_until;
    END IF;
    SELECT protection_until INTO v_protected_until FROM players WHERE id = auth.uid();
    IF v_protected_until > NOW() THEN
      RAISE EXCEPTION 'You cannot attack players while under newbie protection (raid Abandoned or Anomaly Outposts instead)';
    END IF;
  END IF;

  FOR v_unit IN
    SELECT u.key, u.speed_minutes_per_field, m.value
    FROM jsonb_each_text(p_units) m
    LEFT JOIN game_unit_defs u ON u.key = m.key
  LOOP
    IF v_unit.key IS NULL THEN RAISE EXCEPTION 'Unknown unit type'; END IF;
    IF v_unit.value !~ '^\d+$' THEN RAISE EXCEPTION 'Invalid target or unit count'; END IF;
    CONTINUE WHEN v_unit.value::INT = 0;

    SELECT count INTO v_available FROM village_units
    WHERE village_id = p_origin_id AND unit_key = v_unit.key
    FOR UPDATE;

    IF COALESCE(v_available, 0) < v_unit.value::INT THEN
      RAISE EXCEPTION 'Insufficient % stationed', v_unit.key;
    END IF;

    UPDATE village_units SET count = count - v_unit.value::INT
    WHERE village_id = p_origin_id AND unit_key = v_unit.key;

    v_total := v_total + v_unit.value::INT;
    v_slowest := GREATEST(v_slowest, v_unit.speed_minutes_per_field);
    v_clean := v_clean || jsonb_build_object(v_unit.key, v_unit.value::INT);
  END LOOP;

  IF v_total <= 0 THEN RAISE EXCEPTION 'Invalid target or unit count'; END IF;

  v_distance := SQRT(POWER(v_target.x - v_origin.x, 2) + POWER(v_target.y - v_origin.y, 2));
  v_travel_ms := GREATEST(1000, fn_js_round(
    (v_distance * v_slowest / (gc_num('{worldSpeed}') * gc_num('{unitSpeed}')) * 60 * 1000)::FLOAT8
  ))::BIGINT;

  INSERT INTO game_events (village_id, target_village_id, queue_type, event_type, payload, execute_at)
  VALUES (
    p_origin_id,
    p_target_id,
    'march',
    'ARMY_ARRIVE',
    jsonb_build_object(
      'units', v_clean,
      'travel_ms', v_travel_ms,
      'target', jsonb_build_object('name', v_target.name, 'x', v_target.x, 'y', v_target.y)
    ),
    NOW() + make_interval(secs => v_travel_ms / 1000.0)
  )
  RETURNING id INTO v_event_id;

  PERFORM touch_player(auth.uid());
  RETURN v_event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 4. Event handlers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION handle_build_complete(p_ev game_events)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_old INT;
  v_new INT := (p_ev.payload->>'target_level')::INT;
BEGIN
  PERFORM sync_village_resources(p_ev.village_id);
  v_old := fn_building_level(p_ev.village_id, p_ev.payload->>'building_key');

  INSERT INTO village_buildings (village_id, building_key, level)
  VALUES (p_ev.village_id, p_ev.payload->>'building_key', v_new)
  ON CONFLICT (village_id, building_key)
  DO UPDATE SET level = GREATEST(village_buildings.level, EXCLUDED.level);

  IF v_new > v_old THEN
    UPDATE villages SET points = points + (v_new - v_old) * gc_num('{points,pointsPerLevel}')::INT
    WHERE id = p_ev.village_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION handle_recruit_complete(p_ev game_events)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_unit_key TEXT := COALESCE(p_ev.payload->>'unit_key', 'mobile_infantry');
  v_remaining INT := (p_ev.payload->>'remaining_count')::INT;
BEGIN
  INSERT INTO village_units (village_id, unit_key, count)
  VALUES (p_ev.village_id, v_unit_key, 1)
  ON CONFLICT (village_id, unit_key)
  DO UPDATE SET count = village_units.count + 1;

  IF v_remaining > 1 THEN
    INSERT INTO game_events (village_id, queue_type, event_type, payload, execute_at)
    VALUES (
      p_ev.village_id,
      p_ev.queue_type,
      'RECRUIT_COMPLETE',
      p_ev.payload || jsonb_build_object('remaining_count', v_remaining - 1),
      p_ev.execute_at + make_interval(secs => (p_ev.payload->>'unit_seconds')::INT)
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION handle_army_arrive(p_ev game_events)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_combat JSONB := gc_world()->'combat';
  v_origin villages;
  v_target villages;
  v_atk_units JSONB := p_ev.payload->'units';
  v_def_units JSONB;
  v_def_res JSONB;
  v_wall_lvl INT;
  v_raw_attack NUMERIC;
  v_inf_attack NUMERIC;
  v_armor_attack NUMERIC;
  v_unit_defense NUMERIC;
  v_luck NUMERIC;
  v_morale NUMERIC := 1.0;
  v_atk_points INT;
  v_def_points INT;
  v_atk_power NUMERIC;
  v_def_power NUMERIC;
  v_loss_ratio NUMERIC;
  v_atk_survivors JSONB := '{}'::JSONB;
  v_def_survivors JSONB := '{}'::JSONB;
  v_atk_total_survivors INT;
  v_first_key TEXT;
  v_row RECORD;
  v_carry_cap NUMERIC;
  v_total_lootable NUMERIC;
  v_loot_ratio NUMERIC;
  v_loot JSONB := '{"compute": 0, "hyperite": 0, "duranium": 0}'::JSONB;
  v_return_at TIMESTAMPTZ;
  v_attacker_wins BOOLEAN;
BEGIN
  -- Lock origin and target in consistent UUID order to prevent deadlocks
  IF p_ev.village_id < p_ev.target_village_id THEN
    PERFORM 1 FROM villages WHERE id = p_ev.village_id FOR UPDATE;
    PERFORM 1 FROM villages WHERE id = p_ev.target_village_id FOR UPDATE;
  ELSE
    PERFORM 1 FROM villages WHERE id = p_ev.target_village_id FOR UPDATE;
    PERFORM 1 FROM villages WHERE id = p_ev.village_id FOR UPDATE;
  END IF;

  SELECT * INTO v_origin FROM villages WHERE id = p_ev.village_id;
  SELECT * INTO v_target FROM villages WHERE id = p_ev.target_village_id;
  v_def_res := sync_village_resources(p_ev.target_village_id);
  v_wall_lvl := fn_building_level(p_ev.target_village_id, 'perimeter_fortifications');

  SELECT COALESCE(jsonb_object_agg(unit_key, count), '{}'::JSONB) INTO v_def_units
  FROM village_units WHERE village_id = p_ev.target_village_id AND count > 0;

  -- Attack strength split by attack class
  SELECT COALESCE(SUM(u.attack * m.value::NUMERIC), 0),
         COALESCE(SUM(u.attack * m.value::NUMERIC) FILTER (WHERE u.unit_class = 'infantry'), 0),
         COALESCE(SUM(u.attack * m.value::NUMERIC) FILTER (WHERE u.unit_class = 'armor'), 0)
  INTO v_raw_attack, v_inf_attack, v_armor_attack
  FROM jsonb_each_text(v_atk_units) m JOIN game_unit_defs u ON u.key = m.key;

  -- Defender strength weighted by the attacker's class mix
  SELECT COALESCE(SUM(m.value::NUMERIC * CASE WHEN v_raw_attack > 0
           THEN ((u.defense->>'infantry')::NUMERIC * v_inf_attack + (u.defense->>'armor')::NUMERIC * v_armor_attack) / v_raw_attack
           ELSE (u.defense->>'infantry')::NUMERIC END), 0)
  INTO v_unit_defense
  FROM jsonb_each_text(v_def_units) m JOIN game_unit_defs u ON u.key = m.key;

  IF v_target.owner_id IS NOT NULL AND v_origin.owner_id IS NOT NULL THEN
    v_atk_points := fn_player_points(v_origin.owner_id);
    v_def_points := fn_player_points(v_target.owner_id);
    IF v_atk_points > 0 THEN
      v_morale := LEAST(1.0, GREATEST((v_combat->>'moraleFloor')::NUMERIC,
        (v_combat->>'moraleFactor')::NUMERIC * v_def_points / v_atk_points + (v_combat->>'moraleFloor')::NUMERIC));
    END IF;
  END IF;

  v_luck := (RANDOM() * 2 - 1) * (v_combat->>'luckRange')::NUMERIC; -- -25% to +25%
  v_atk_power := v_raw_attack * (1 + v_luck) * v_morale;
  v_def_power := ((v_combat->>'wallBaseDefense')::NUMERIC + (v_combat->>'wallDefensePerLevel')::NUMERIC * v_wall_lvl + v_unit_defense)
                 * POWER((v_combat->>'wallMultiplierBase')::NUMERIC, v_wall_lvl);
  v_attacker_wins := v_atk_power > v_def_power;

  IF v_attacker_wins THEN
    v_loss_ratio := POWER(v_def_power / v_atk_power, (v_combat->>'lossExponent')::NUMERIC);

    FOR v_row IN SELECT key, value::INT AS cnt FROM jsonb_each_text(v_atk_units) LOOP
      v_atk_survivors := v_atk_survivors || jsonb_build_object(v_row.key, GREATEST(0, v_row.cnt - ROUND(v_row.cnt * v_loss_ratio)::INT));
      IF v_first_key IS NULL AND v_row.cnt > 0 THEN v_first_key := v_row.key; END IF;
    END LOOP;
    SELECT COALESCE(SUM(value::INT), 0) INTO v_atk_total_survivors FROM jsonb_each_text(v_atk_survivors);
    IF v_atk_total_survivors = 0 AND v_first_key IS NOT NULL THEN
      v_atk_survivors := v_atk_survivors || jsonb_build_object(v_first_key, 1);
    END IF;

    SELECT COALESCE(jsonb_object_agg(key, 0), '{}'::JSONB) INTO v_def_survivors FROM jsonb_each(v_def_units);
    UPDATE village_units SET count = 0 WHERE village_id = p_ev.target_village_id;

    -- Proportional resource looting up to surviving carry capacity
    SELECT COALESCE(SUM(m.value::INT * u.carry_capacity), 0) INTO v_carry_cap
    FROM jsonb_each_text(v_atk_survivors) m JOIN game_unit_defs u ON u.key = m.key;

    v_total_lootable := FLOOR((v_def_res->>'compute')::NUMERIC)
                      + FLOOR((v_def_res->>'hyperite')::NUMERIC)
                      + FLOOR((v_def_res->>'duranium')::NUMERIC);

    IF v_total_lootable > 0 AND v_carry_cap > 0 THEN
      v_loot_ratio := LEAST(1.0, v_carry_cap / v_total_lootable);
      v_loot := jsonb_build_object(
        'compute', FLOOR((v_def_res->>'compute')::NUMERIC * v_loot_ratio)::INT,
        'hyperite', FLOOR((v_def_res->>'hyperite')::NUMERIC * v_loot_ratio)::INT,
        'duranium', FLOOR((v_def_res->>'duranium')::NUMERIC * v_loot_ratio)::INT
      );

      UPDATE villages
      SET resources = jsonb_build_object(
        'compute', (v_def_res->>'compute')::NUMERIC - (v_loot->>'compute')::INT,
        'hyperite', (v_def_res->>'hyperite')::NUMERIC - (v_loot->>'hyperite')::INT,
        'duranium', (v_def_res->>'duranium')::NUMERIC - (v_loot->>'duranium')::INT
      )
      WHERE id = p_ev.target_village_id;
    END IF;

    -- Schedule return march with .000 millisecond truncation (backtiming rule)
    v_return_at := date_trunc('second',
      p_ev.execute_at + make_interval(secs => (p_ev.payload->>'travel_ms')::NUMERIC / 1000.0));

    INSERT INTO game_events (village_id, target_village_id, queue_type, event_type, payload, execute_at)
    VALUES (
      p_ev.village_id,
      p_ev.target_village_id,
      'march',
      'ARMY_RETURN',
      jsonb_build_object(
        'units', v_atk_survivors,
        'loot', v_loot,
        'target', p_ev.payload->'target'
      ),
      v_return_at
    );
  ELSE
    v_loss_ratio := CASE WHEN v_def_power > 0
                         THEN POWER(v_atk_power / v_def_power, (v_combat->>'lossExponent')::NUMERIC) ELSE 0 END;

    SELECT COALESCE(jsonb_object_agg(key, 0), '{}'::JSONB) INTO v_atk_survivors FROM jsonb_each(v_atk_units);

    FOR v_row IN SELECT key, value::INT AS cnt FROM jsonb_each_text(v_def_units) LOOP
      v_def_survivors := v_def_survivors || jsonb_build_object(v_row.key, GREATEST(0, v_row.cnt - ROUND(v_row.cnt * v_loss_ratio)::INT));
      UPDATE village_units SET count = GREATEST(0, v_row.cnt - ROUND(v_row.cnt * v_loss_ratio)::INT)
      WHERE village_id = p_ev.target_village_id AND unit_key = v_row.key;
    END LOOP;
  END IF;

  INSERT INTO battle_reports (attacker_owner_id, defender_owner_id, attacker_village_id, defender_village_id, outcome, report_data)
  VALUES (
    v_origin.owner_id, v_target.owner_id, p_ev.village_id, p_ev.target_village_id,
    CASE WHEN v_attacker_wins THEN 'attacker_win' ELSE 'defender_win' END,
    jsonb_build_object(
      'luck', ROUND(v_luck * 100, 1),
      'morale', ROUND(v_morale * 100),
      'wall_level', v_wall_lvl,
      'attack_power', ROUND(v_atk_power),
      'defense_power', ROUND(v_def_power),
      'attacker', jsonb_build_object('name', v_origin.name, 'x', v_origin.x, 'y', v_origin.y),
      'defender', jsonb_build_object('name', v_target.name, 'x', v_target.x, 'y', v_target.y, 'bonus_type', v_target.bonus_type),
      'attacker_sent', v_atk_units,
      'attacker_survived', v_atk_survivors,
      'defender_had', v_def_units,
      'defender_survived', v_def_survivors,
      'loot', v_loot,
      'arrived_at', p_ev.execute_at,
      'returns_at', v_return_at
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION handle_army_return(p_ev game_events)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_res JSONB;
  v_cap NUMERIC;
  v_loot JSONB := COALESCE(p_ev.payload->'loot', '{}'::JSONB);
BEGIN
  v_res := sync_village_resources(p_ev.village_id);
  v_cap := fn_village_storage_cap(p_ev.village_id);

  INSERT INTO village_units (village_id, unit_key, count)
  SELECT p_ev.village_id, m.key, m.value::INT
  FROM jsonb_each_text(p_ev.payload->'units') m
  WHERE m.value::INT > 0
  ON CONFLICT (village_id, unit_key)
  DO UPDATE SET count = village_units.count + EXCLUDED.count;

  UPDATE villages
  SET resources = jsonb_build_object(
    'compute', LEAST(v_cap, (v_res->>'compute')::NUMERIC + COALESCE((v_loot->>'compute')::NUMERIC, 0)),
    'hyperite', LEAST(v_cap, (v_res->>'hyperite')::NUMERIC + COALESCE((v_loot->>'hyperite')::NUMERIC, 0)),
    'duranium', LEAST(v_cap, (v_res->>'duranium')::NUMERIC + COALESCE((v_loot->>'duranium')::NUMERIC, 0))
  )
  WHERE id = p_ev.village_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Event Dispatcher (pg_cron, every second)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION process_due_game_events(p_limit INT DEFAULT 100)
RETURNS INT AS $$
DECLARE
  v_ev game_events;
  v_processed INT := 0;
BEGIN
  FOR v_ev IN
    WITH due AS (
      SELECT id FROM game_events
      WHERE status = 'pending' AND execute_at <= NOW()
      ORDER BY execute_at ASC, id ASC
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
    )
    UPDATE game_events
    SET status = 'processing'
    WHERE id IN (SELECT id FROM due)
    RETURNING *
  LOOP
    BEGIN
      IF v_ev.event_type = 'BUILD_COMPLETE' THEN
        PERFORM handle_build_complete(v_ev);
      ELSIF v_ev.event_type = 'RECRUIT_COMPLETE' THEN
        PERFORM handle_recruit_complete(v_ev);
      ELSIF v_ev.event_type = 'ARMY_ARRIVE' THEN
        PERFORM handle_army_arrive(v_ev);
      ELSIF v_ev.event_type = 'ARMY_RETURN' THEN
        PERFORM handle_army_return(v_ev);
      ELSE
        RAISE EXCEPTION 'Unknown event type %', v_ev.event_type;
      END IF;

      UPDATE game_events SET status = 'done' WHERE id = v_ev.id;
    EXCEPTION WHEN OTHERS THEN
      -- Isolate poison events so one failure cannot stall the whole queue.
      UPDATE game_events SET status = 'failed', error = SQLERRM WHERE id = v_ev.id;
    END;
    v_processed := v_processed + 1;
  END LOOP;

  RETURN v_processed;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 6. World generation (own design, built from the project spec)
--
-- Core-to-rim spawning: world_state.frontier_radius R starts near 500|500 and grows.
-- A spawn samples a point at distance R..R+3 inside the chosen quadrant, rejecting
-- any field with another outpost within 2 fields (Chebyshev). Every 12 rejected
-- samples push R out by one field, and each successful spawn nudges it by 0.05.
-- Each spawn co-seeds neutral outposts 4-8 fields away; Anomaly Outposts additionally
-- keep a 4-field dispersion buffer from other Anomaly Outposts.
-- Quadrants use screen orientation (y grows southward): NE = x>=500, y<=500.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_pick_bonus_type()
RETURNS TEXT LANGUAGE sql VOLATILE SET search_path = public AS $$
  SELECT key FROM game_bonus_defs
  ORDER BY -LN(1.0 - RANDOM()) / GREATEST(weight, 1)
  LIMIT 1;
$$;

-- Increments one random non-maxed facility of a neutral outpost.
CREATE OR REPLACE FUNCTION npc_grow_village(p_village_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_key TEXT;
BEGIN
  SELECT d.key INTO v_key
  FROM game_building_defs d
  WHERE fn_building_level(p_village_id, d.key) < d.max_level
  ORDER BY RANDOM()
  LIMIT 1;

  IF v_key IS NULL THEN RETURN FALSE; END IF;

  INSERT INTO village_buildings (village_id, building_key, level)
  VALUES (p_village_id, v_key, 1)
  ON CONFLICT (village_id, building_key) DO UPDATE SET level = village_buildings.level + 1;

  UPDATE villages SET points = points + gc_num('{points,pointsPerLevel}')::INT WHERE id = p_village_id;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION fn_init_village_buildings(p_village_id UUID)
RETURNS VOID LANGUAGE sql SET search_path = public AS $$
  INSERT INTO village_buildings (village_id, building_key, level)
  SELECT p_village_id, key, start_level FROM game_building_defs
  ON CONFLICT DO NOTHING;
$$;

CREATE OR REPLACE FUNCTION seed_neutral_outposts(
  p_center_x INT,
  p_center_y INT,
  p_count INT DEFAULT 2,
  p_min_dist NUMERIC DEFAULT 4,
  p_max_dist NUMERIC DEFAULT 8,
  p_anomaly_chance NUMERIC DEFAULT 0.35
) RETURNS INT AS $$
DECLARE
  v_created INT := 0;
  v_attempt INT;
  v_r NUMERIC;
  v_theta NUMERIC;
  v_x INT;
  v_y INT;
  v_bonus TEXT;
  v_id UUID;
  v_extra INT;
BEGIN
  FOR i IN 1..p_count LOOP
    FOR v_attempt IN 1..60 LOOP
      v_r := p_min_dist + RANDOM() * (p_max_dist - p_min_dist);
      v_theta := RANDOM() * 2 * PI();
      v_x := ROUND(p_center_x + v_r * COS(v_theta));
      v_y := ROUND(p_center_y - v_r * SIN(v_theta));

      CONTINUE WHEN SQRT(POWER(v_x - p_center_x, 2) + POWER(v_y - p_center_y, 2)) NOT BETWEEN p_min_dist AND p_max_dist;
      CONTINUE WHEN NOT fn_is_field_clear(v_x, v_y, 2);

      v_bonus := NULL;
      IF RANDOM() < p_anomaly_chance AND fn_is_anomaly_clear(v_x, v_y, 4) THEN
        v_bonus := fn_pick_bonus_type();
      END IF;

      INSERT INTO villages (owner_id, name, x, y, bonus_type, npc_auto_grow, resources)
      VALUES (
        NULL,
        CASE WHEN v_bonus IS NULL THEN 'Abandoned Outpost'
             ELSE (SELECT name FROM game_bonus_defs WHERE key = v_bonus) || ' Anomaly' END,
        v_x, v_y, v_bonus, TRUE,
        jsonb_build_object('compute', 200 + FLOOR(RANDOM() * 400),
                           'hyperite', 200 + FLOOR(RANDOM() * 400),
                           'duranium', 200 + FLOOR(RANDOM() * 400))
      )
      ON CONFLICT (x, y) DO NOTHING
      RETURNING id INTO v_id;

      CONTINUE WHEN v_id IS NULL;

      PERFORM fn_init_village_buildings(v_id);
      v_extra := FLOOR(RANDOM() * 4)::INT;
      FOR j IN 1..v_extra LOOP
        PERFORM npc_grow_village(v_id);
      END LOOP;

      v_created := v_created + 1;
      EXIT;
    END LOOP;
  END LOOP;

  RETURN v_created;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION spawn_player_outpost(
  p_quadrant TEXT DEFAULT 'RANDOM',
  p_display_name TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing UUID;
  v_quadrant TEXT := UPPER(COALESCE(p_quadrant, 'RANDOM'));
  v_name TEXT;
  v_radius NUMERIC;
  v_base_angle NUMERIC;
  v_failures INT := 0;
  v_r NUMERIC;
  v_theta NUMERIC;
  v_x INT;
  v_y INT;
  v_id UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthenticated'; END IF;
  IF v_quadrant NOT IN ('NE', 'NW', 'SE', 'SW', 'RANDOM') THEN
    RAISE EXCEPTION 'Invalid quadrant %', p_quadrant;
  END IF;

  v_name := LEFT(COALESCE(NULLIF(TRIM(p_display_name), ''),
                          (SELECT split_part(email, '@', 1) FROM auth.users WHERE id = v_uid),
                          'Commander'), 32);

  INSERT INTO players (id, display_name, quadrant, protection_until)
  VALUES (v_uid, v_name, v_quadrant, NOW() + make_interval(hours => gc_num('{newbieProtectionHours}')::INT))
  ON CONFLICT (id) DO UPDATE SET last_active_at = NOW();

  SELECT id INTO v_existing FROM villages WHERE owner_id = v_uid ORDER BY created_at LIMIT 1;
  IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;

  SELECT display_name INTO v_name FROM players WHERE id = v_uid;

  -- Serialize spawns on the frontier row.
  SELECT frontier_radius INTO v_radius FROM world_state WHERE id = 1 FOR UPDATE;

  IF v_quadrant = 'RANDOM' THEN
    v_quadrant := (ARRAY['NE', 'NW', 'SW', 'SE'])[1 + FLOOR(RANDOM() * 4)::INT];
  END IF;
  v_base_angle := CASE v_quadrant WHEN 'NE' THEN 0 WHEN 'NW' THEN 0.5 WHEN 'SW' THEN 1.0 ELSE 1.5 END * PI();

  LOOP
    IF v_radius > 700 THEN RAISE EXCEPTION 'World is full'; END IF;

    v_r := v_radius + RANDOM() * 3;
    v_theta := v_base_angle + RANDOM() * PI() / 2;
    v_x := ROUND(500 + v_r * COS(v_theta));
    v_y := ROUND(500 - v_r * SIN(v_theta));

    IF fn_is_field_clear(v_x, v_y, 2) THEN
      INSERT INTO villages (owner_id, name, x, y, npc_auto_grow)
      VALUES (v_uid, v_name || '''s Outpost', v_x, v_y, FALSE)
      ON CONFLICT (x, y) DO NOTHING
      RETURNING id INTO v_id;
      EXIT WHEN v_id IS NOT NULL;
    END IF;

    v_failures := v_failures + 1;
    IF v_failures % 12 = 0 THEN
      v_radius := v_radius + 1;
    END IF;
  END LOOP;

  UPDATE world_state SET frontier_radius = v_radius + 0.05 WHERE id = 1;

  PERFORM fn_init_village_buildings(v_id);

  -- Guarantee nearby raid targets 4-8 fields away; widen the ring if crowded.
  IF seed_neutral_outposts(v_x, v_y, 2, 4, 8) = 0 THEN
    PERFORM seed_neutral_outposts(v_x, v_y, 1, 4, 12);
  END IF;

  RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Periodic NPC growth: neutral outposts slowly upgrade toward the world point cap.
CREATE OR REPLACE FUNCTION tick_npc_outpost_growth(
  p_batch INT DEFAULT 500,
  p_growth_chance NUMERIC DEFAULT 0.5
) RETURNS INT AS $$
DECLARE
  v_id UUID;
  v_grown INT := 0;
  v_cap INT := gc_num('{npcPointCap}')::INT;
BEGIN
  FOR v_id IN
    SELECT id FROM villages
    WHERE owner_id IS NULL AND npc_auto_grow = TRUE AND points < v_cap
    ORDER BY points ASC
    LIMIT p_batch
    FOR UPDATE SKIP LOCKED
  LOOP
    CONTINUE WHEN RANDOM() >= p_growth_chance;
    PERFORM sync_village_resources(v_id);
    IF npc_grow_village(v_id) THEN
      v_grown := v_grown + 1;
    END IF;
  END LOOP;
  RETURN v_grown;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Converts outposts of players inactive for inactiveDaysToAbandon days into Abandoned Outposts.
CREATE OR REPLACE FUNCTION abandon_inactive_players()
RETURNS INT AS $$
DECLARE
  v_count INT := 0;
  v_ids UUID[];
BEGIN
  SELECT ARRAY_AGG(v.id) INTO v_ids
  FROM villages v JOIN players p ON p.id = v.owner_id
  WHERE p.last_active_at < NOW() - make_interval(days => gc_num('{inactiveDaysToAbandon}')::INT);

  IF v_ids IS NULL THEN RETURN 0; END IF;

  PERFORM 1 FROM villages WHERE id = ANY(v_ids) FOR UPDATE;

  UPDATE game_events SET status = 'canceled'
  WHERE village_id = ANY(v_ids) AND status = 'pending' AND queue_type <> 'march';

  UPDATE villages
  SET owner_id = NULL,
      name = CASE WHEN bonus_type IS NULL THEN 'Abandoned Outpost'
                  ELSE (SELECT name FROM game_bonus_defs WHERE key = villages.bonus_type) || ' Anomaly' END,
      npc_auto_grow = TRUE
  WHERE id = ANY(v_ids);
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 7. Read RPCs
-- ---------------------------------------------------------------------------

-- Public map data for a square viewport (max 51x51).
CREATE OR REPLACE FUNCTION get_sector_outposts(p_center_x INT, p_center_y INT, p_radius INT DEFAULT 12)
RETURNS TABLE (
  id UUID, name TEXT, x INT, y INT, owner_id UUID, owner_name TEXT,
  bonus_type TEXT, points INT, is_own BOOLEAN
) AS $$
  SELECT v.id, v.name, v.x, v.y, v.owner_id, p.display_name, v.bonus_type, v.points,
         v.owner_id IS NOT DISTINCT FROM auth.uid() AND v.owner_id IS NOT NULL
  FROM villages v
  LEFT JOIN players p ON p.id = v.owner_id
  WHERE auth.uid() IS NOT NULL
    AND v.x BETWEEN p_center_x - LEAST(GREATEST(p_radius, 0), 25) AND p_center_x + LEAST(GREATEST(p_radius, 0), 25)
    AND v.y BETWEEN p_center_y - LEAST(GREATEST(p_radius, 0), 25) AND p_center_y + LEAST(GREATEST(p_radius, 0), 25);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION mark_report_read(p_report_id UUID)
RETURNS VOID AS $$
  UPDATE battle_reports
  SET attacker_read = attacker_read OR COALESCE(attacker_owner_id = auth.uid(), FALSE),
      defender_read = defender_read OR COALESCE(defender_owner_id = auth.uid(), FALSE)
  WHERE id = p_report_id AND (attacker_owner_id = auth.uid() OR defender_owner_id = auth.uid());
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION touch_player_activity()
RETURNS VOID AS $$
  SELECT touch_player(auth.uid());
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 8. Privileges: only vetted player RPCs are callable by clients.
-- ---------------------------------------------------------------------------

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  enqueue_building_upgrade(UUID, TEXT),
  enqueue_unit_recruitment(UUID, TEXT, INT),
  launch_attack(UUID, UUID, JSONB),
  spawn_player_outpost(TEXT, TEXT),
  get_sector_outposts(INT, INT, INT),
  mark_report_read(UUID),
  touch_player_activity()
TO authenticated;

-- ---------------------------------------------------------------------------
-- 9. Schedules
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('tw-event-loop', '1 seconds', 'SELECT public.process_due_game_events();');
    PERFORM cron.schedule('sw-npc-growth', '0 * * * *', 'SELECT public.tick_npc_outpost_growth();');
    PERFORM cron.schedule('sw-abandon-inactive', '15 3 * * *', 'SELECT public.abandon_inactive_players();');
    PERFORM cron.schedule('sw-cron-history-cleanup', '30 3 * * *',
      $cmd$DELETE FROM cron.job_run_details WHERE end_time < NOW() - INTERVAL '1 day'$cmd$);
  END IF;
END $$;
