import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CONFIG_MIGRATION_PATH, renderConfigSql } from '../src/game/config/sql';

const target = resolve(process.cwd(), CONFIG_MIGRATION_PATH);
writeFileSync(target, renderConfigSql());
console.log(`Wrote ${CONFIG_MIGRATION_PATH}`);
