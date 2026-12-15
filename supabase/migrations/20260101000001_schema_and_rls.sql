-- System Wars: core schema, indexes and Row Level Security.
-- All game-state mutations happen inside SECURITY DEFINER RPCs (migration 002).

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- 0. Config mirror of src/game/config (rows written by migration 003, generated).
CREATE TABLE game_world_config (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  config JSONB NOT NULL
);

CREATE TABLE game_building_defs (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  max_level INT NOT NULL,
  base_cost JSONB NOT NULL,
  cost_factor JSONB NOT NULL,
  base_pop NUMERIC NOT NULL,
  pop_factor NUMERIC NOT NULL,
  base_build_seconds NUMERIC NOT NULL,
  build_time_factor NUMERIC NOT NULL,
  requirements JSONB NOT NULL DEFAULT '{}',
  start_level INT NOT NULL DEFAULT 0
);

CREATE TABLE game_unit_defs (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  building_key TEXT NOT NULL REFERENCES game_building_defs(key),
  unit_class TEXT NOT NULL DEFAULT 'infantry',
  cost JSONB NOT NULL,
  pop_cost INT NOT NULL,
  base_train_seconds NUMERIC NOT NULL,
  speed_minutes_per_field NUMERIC NOT NULL,
  carry_capacity INT NOT NULL,
  attack NUMERIC NOT NULL,
  defense JSONB NOT NULL
);

CREATE TABLE game_bonus_defs (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  production JSONB NOT NULL DEFAULT '{}',
  storage_multiplier NUMERIC NOT NULL DEFAULT 1.0,
  berthing_multiplier NUMERIC NOT NULL DEFAULT 1.0,
  build_speed_multiplier NUMERIC NOT NULL DEFAULT 1.0,
  recruit_speed_multiplier NUMERIC NOT NULL DEFAULT 1.0,
  weight INT NOT NULL DEFAULT 1
);

-- World-level mutable state (expanding spawn frontier).
CREATE TABLE world_state (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  frontier_radius NUMERIC NOT NULL DEFAULT 6
);
INSERT INTO world_state (id) VALUES (1);

-- Player profiles (newbie protection, activity tracking for abandonment).
CREATE TABLE players (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  quadrant TEXT NOT NULL DEFAULT 'RANDOM' CHECK (quadrant IN ('NE', 'NW', 'SE', 'SW', 'RANDOM')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  protection_until TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_players_last_active ON players (last_active_at);

-- 1. Outposts (Player & Neutral)
CREATE TABLE villages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  x INT NOT NULL CHECK (x BETWEEN 0 AND 999),
  y INT NOT NULL CHECK (y BETWEEN 0 AND 999),
  bonus_type TEXT NULL REFERENCES game_bonus_defs(key) DEFERRABLE INITIALLY DEFERRED,
  points INT NOT NULL DEFAULT 26,
  loyalty INT NOT NULL DEFAULT 100,
  npc_auto_grow BOOLEAN NOT NULL DEFAULT TRUE,
  resources JSONB NOT NULL DEFAULT '{"compute": 500, "hyperite": 500, "duranium": 500}',
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (x, y)
);

CREATE INDEX idx_villages_coords ON villages (x, y);
CREATE INDEX idx_villages_owner ON villages (owner_id) WHERE owner_id IS NOT NULL;
CREATE INDEX idx_villages_npc_growth ON villages (points ASC) WHERE owner_id IS NULL AND npc_auto_grow = TRUE;
CREATE INDEX idx_villages_anomaly ON villages (x, y) WHERE bonus_type IS NOT NULL;

-- 2. Normalized Facility Levels
CREATE TABLE village_buildings (
  village_id UUID REFERENCES villages(id) ON DELETE CASCADE,
  building_key TEXT NOT NULL,
  level INT NOT NULL DEFAULT 0 CHECK (level >= 0),
  PRIMARY KEY (village_id, building_key)
);

-- 3. Normalized Garrison Counts
CREATE TABLE village_units (
  village_id UUID REFERENCES villages(id) ON DELETE CASCADE,
  unit_key TEXT NOT NULL,
  count INT NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (village_id, unit_key)
);

-- 4. Central Timestamp Event Queue
CREATE TABLE game_events (
  id BIGSERIAL PRIMARY KEY,
  village_id UUID NOT NULL REFERENCES villages(id) ON DELETE CASCADE,
  target_village_id UUID NULL REFERENCES villages(id) ON DELETE CASCADE,
  queue_type TEXT NOT NULL, -- 'build', 'recruit_infantry_garrison', 'march'
  event_type TEXT NOT NULL, -- 'BUILD_COMPLETE', 'RECRUIT_COMPLETE', 'ARMY_ARRIVE', 'ARMY_RETURN'
  payload JSONB NOT NULL,
  execute_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'done', 'canceled', 'failed')),
  error TEXT NULL
);

CREATE INDEX idx_game_events_due
  ON game_events (execute_at ASC, id ASC)
  WHERE status = 'pending';

CREATE INDEX idx_game_events_village_queue
  ON game_events (village_id, queue_type, execute_at ASC)
  WHERE status = 'pending';

-- 5. Combat & Raid Reports
CREATE TABLE battle_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attacker_owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  defender_owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  attacker_village_id UUID NOT NULL,
  defender_village_id UUID NOT NULL,
  outcome TEXT NOT NULL, -- 'attacker_win' | 'defender_win'
  report_data JSONB NOT NULL,
  attacker_read BOOLEAN NOT NULL DEFAULT FALSE,
  defender_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_battle_reports_attacker ON battle_reports (attacker_owner_id, created_at DESC);
CREATE INDEX idx_battle_reports_defender ON battle_reports (defender_owner_id, created_at DESC);

-- Enable RLS across all tables (mutations occur exclusively via SECURITY DEFINER RPCs)
ALTER TABLE game_world_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_building_defs ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_unit_defs ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_bonus_defs ENABLE ROW LEVEL SECURITY;
ALTER TABLE world_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE villages ENABLE ROW LEVEL SECURITY;
ALTER TABLE village_buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE village_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE battle_reports ENABLE ROW LEVEL SECURITY;

-- Clients never write game tables directly.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON
  game_world_config, game_building_defs, game_unit_defs, game_bonus_defs, world_state,
  players, villages, village_buildings, village_units, game_events, battle_reports
FROM anon, authenticated;

-- Static rules are public.
CREATE POLICY "World config readable" ON game_world_config FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Building defs readable" ON game_building_defs FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Unit defs readable" ON game_unit_defs FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Bonus defs readable" ON game_bonus_defs FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Own profile readable" ON players
  FOR SELECT TO authenticated USING (id = auth.uid());

-- Full outpost rows (resources, loyalty) are private to the owner. Public map data
-- (coordinates, name, owner name, points, anomaly type) is served by the
-- get_sector_outposts() RPC so rival stockpiles never leak through the table or Realtime.
CREATE POLICY "Own outposts readable" ON villages
  FOR SELECT TO authenticated USING (owner_id = auth.uid());

-- Players can only inspect their own facilities, garrisons, and queues
CREATE POLICY "Own facilities readable" ON village_buildings
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM villages v WHERE v.id = village_id AND v.owner_id = auth.uid()));

CREATE POLICY "Own garrison readable" ON village_units
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM villages v WHERE v.id = village_id AND v.owner_id = auth.uid()));

-- Hide incoming enemy troop marches; players only see events originating from their own outposts
CREATE POLICY "Own active events readable" ON game_events
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM villages v WHERE v.id = village_id AND v.owner_id = auth.uid()));

CREATE POLICY "Own battle reports readable" ON battle_reports
  FOR SELECT TO authenticated
  USING (attacker_owner_id = auth.uid() OR defender_owner_id = auth.uid());

-- Realtime: clients subscribe to UPDATEs on their own rows (RLS applies).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE villages, village_units, game_events;
  END IF;
END $$;
