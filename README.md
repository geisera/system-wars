# System Wars

Persistent multiplayer military science fiction browser strategy game modeled on classic Tribal Wars mechanics.
Next.js (App Router, TypeScript, Server Actions) + Supabase (Postgres, PL/pgSQL RPCs, RLS, `pg_cron`, Realtime).

## Layout

```
src/
├── app/
│   ├── (game)/outpost/[id]/page.tsx   Outpost command view (facilities, queues, garrison, recruitment)
│   ├── (game)/sector/page.tsx         25x25 sector viewport + "Deploy Mobile Infantry" modal
│   ├── (game)/reports/page.tsx        Battle & raid reports
│   ├── login/, onboarding/            Supabase auth + first-login spawn (quadrant picker)
│   └── actions/                       Thin Server Actions calling Postgres RPCs
├── components/                        OutpostHud (interpolation + Realtime), countdowns, forms, sector grid
├── game/config/                       entities.ts, bonuses.ts (registry), sql.ts (registry -> SQL)
├── game/math/formulas.ts              Shared deterministic cost, time, travel and combat math
├── lib/supabase/                      Browser, server and proxy (session refresh) clients
└── proxy.ts                           Session refresh + sign-in gate
supabase/
├── migrations/
│   ├── 20260101000001_schema_and_rls.sql
│   ├── 20260101000002_rpc_and_event_loop.sql
│   └── 20260101000003_game_config.sql    GENERATED from src/game/config (npm run config:sql)
└── tests/                              Plain-Postgres stubs + end-to-end SQL game flow
```

## Getting started

```bash
npm install
cp .env.example .env.local          # fill in URL + publishable key
npx supabase start                  # local stack (Docker); applies migrations
npm run dev
```

For a hosted project, link and push migrations with `npx supabase link` and `npx supabase db push`,
and enable the `pg_cron` extension. Realtime is enabled for `villages`, `village_units` and `game_events`
by migration 001 when the `supabase_realtime` publication exists.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run test` | Vitest: formulas, combat, registry, generated config migration in sync |
| `npm run test:db` | Applies all migrations to a throwaway local Postgres (16+) and runs formula parity (1,838 TS-vs-SQL checks) and the SQL game-flow suite |
| `npm run config:sql` | Regenerates `20260101000003_game_config.sql` after editing `src/game/config` |
| `npm run typecheck` / `npm run lint` / `npm run build` | Static checks and production build |

## Architecture

- **Data-driven config.** `src/game/config` is the single source of truth. `npm run config:sql` mirrors it into
  `game_world_config`, `game_building_defs`, `game_unit_defs` and `game_bonus_defs`; PL/pgSQL reads those rows.
  Adding a unit, facility or anomaly type is a registry edit plus a regenerated data migration, with no schema change.
- **Normalized state.** Facility levels in `village_buildings`, garrisons in `village_units`, resources in `villages.resources` JSONB.
- **Lazy evaluation.** `sync_village_resources` catches up production from `last_updated_at` on demand; discrete
  completions live in `game_events` (indexed on `execute_at`).
- **Authoritative RPCs.** `enqueue_building_upgrade(village, building)`, `enqueue_unit_recruitment(village, unit, count)` and
  `launch_attack(origin, target, units jsonb)` lock the outpost row (`FOR UPDATE`) and compute cost, duration, Berthing and travel time
  server-side from the mirrored config. Client-supplied numbers are never trusted.
- **Event loop.** `process_due_game_events()` runs every second via `pg_cron` (`tw-event-loop`), claims due rows with
  `FOR UPDATE SKIP LOCKED` ordered by `execute_at, id`, and isolates each event in a subtransaction (failures are marked `failed`
  with the error). Recruitment batches chain a single row (`remaining_count`, `unit_seconds`). Return marches are truncated to `.000` ms.
- **Combat.** Attack power × luck (±25%) × morale (player vs player only) against
  `(20 + 50·wall + unit defense) × 1.037^wall`. Loser is wiped out; winner loses `(loser/winner)^1.5` of each stack.
  Loot is proportional, capped by surviving carry capacity.
- **Security.** RLS on every table; clients have no INSERT/UPDATE/DELETE grants. `villages` rows are readable only by their owner;
  public map data (coordinates, name, owner name, points, anomaly type) comes from `get_sector_outposts()`, so rival stockpiles never
  leak through the table or Realtime. `game_events` are visible only for events originating from your own outposts, so incoming
  attacks stay hidden. Internal functions (`process_due_game_events`, `sync_village_resources`, seeding, NPC growth, abandonment) are not
  executable by `anon`/`authenticated`.

## World generation (own design, built from the spec)

- **`spawn_player_outpost(quadrant, display_name)`**: idempotent per user. Creates the `players` row (72 h newbie protection),
  then samples points at radius `R..R+3` from `500|500` inside the chosen quadrant (`NE`, `NW`, `SE`, `SW`, `RANDOM`; y grows southward).
  Fields with any outpost within 2 fields (Chebyshev) are rejected. Every 12 rejections widen `world_state.frontier_radius` by 1; each
  successful spawn nudges it by 0.05. Spawns serialize on the `world_state` row lock. The new outpost starts with the six economy
  facilities at level 1 (26 points).
- **`seed_neutral_outposts(x, y, count, min, max, anomaly_chance)`**: places neutral outposts 4–8 fields from the new player (2-field
  buffer). Each has a 35% chance to be an Anomaly Outpost (weighted pick from `bonuses.ts`) if no other anomaly is within 4 fields;
  otherwise it is an Abandoned Outpost. Neutrals start with 0–3 random extra facility levels. If the ring is crowded, one is placed within 4–12.
- **`tick_npc_outpost_growth(batch, chance)`** (hourly cron): locks the lowest-point neutral outposts with `FOR UPDATE SKIP LOCKED`,
  calls `sync_village_resources`, and increments one random non-maxed facility (+10 points) up to `npcPointCap` (3,000).
- **`abandon_inactive_players()`** (daily cron): outposts of players inactive for 14 days become neutral (owner cleared, renamed,
  `npc_auto_grow` on); their pending build/recruit events are cancelled. Activity is refreshed by every player RPC.
