import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

export const SRS_ERD_TABLE_NAMES = [
  'user_accounts',
  'categories',
  'location_data',
  'problem_reports',
  'supporting_evidence',
  'iot_sensors',
  'incoming_sensor_data',
  'ai_analysis_records',
  'alert_records',
  'maintenance_assignments',
  'maintenance_updates',
  'report_history',
] as const;

interface MigrationSpec {
  version: number;
  filename: string;
}

const MIGRATIONS: MigrationSpec[] = [
  { version: 1, filename: '001_initial_srs_schema.sql' },
  { version: 2, filename: '002_seed_categories.sql' },
  { version: 3, filename: '003_unique_normalized_phone.sql' },
];

const NORMALIZED_PHONE_EXPR = (colRef: string) => `CASE
  WHEN length(replace(replace(trim(${colRef}), ' ', ''), '-', '')) = 11
       AND substr(replace(replace(trim(${colRef}), ' ', ''), '-', ''), 1, 2) = '01'
  THEN '+880' || substr(replace(replace(trim(${colRef}), ' ', ''), '-', ''), 2)
  WHEN length(replace(replace(trim(${colRef}), ' ', ''), '-', '')) = 13
       AND substr(replace(replace(trim(${colRef}), ' ', ''), '-', ''), 1, 4) = '8801'
  THEN '+' || replace(replace(trim(${colRef}), ' ', ''), '-', '')
  ELSE replace(replace(trim(${colRef}), ' ', ''), '-', '')
END`;

function applyUniqueNormalizedPhoneMigration(db: DatabaseSync, sql: string): void {
  const normExpr = NORMALIZED_PHONE_EXPR('phone');
  const dupSummary = db
    .prepare(
      `SELECT COUNT(*) AS dup_groups
       FROM (
         SELECT ${normExpr} AS norm_phone
         FROM user_accounts
         GROUP BY norm_phone
         HAVING COUNT(*) > 1
       )`
    )
    .get() as { dup_groups: number } | undefined;

  if ((dupSummary?.dup_groups ?? 0) === 0) {
    db.exec(sql);
    return;
  }

  // Legacy data contains duplicate normalized phone numbers: preserve all existing rows untouched
  // and enforce normalized-phone uniqueness on all subsequent inserts and updates via triggers.
  console.warn(
    `[migrate] Preserving ${dupSummary?.dup_groups} existing duplicate normalized phone group(s) in user_accounts while enforcing uniqueness for new changes.`
  );

  const existingNorm = NORMALIZED_PHONE_EXPR('user_accounts.phone');
  const newNorm = NORMALIZED_PHONE_EXPR('NEW.phone');
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_user_accounts_unique_norm_phone_insert
    BEFORE INSERT ON user_accounts
    FOR EACH ROW
    WHEN EXISTS (
      SELECT 1 FROM user_accounts
      WHERE (${existingNorm}) = (${newNorm})
    )
    BEGIN
      SELECT RAISE(ABORT, 'DUPLICATE_NORMALIZED_PHONE');
    END;

    CREATE TRIGGER IF NOT EXISTS trg_user_accounts_unique_norm_phone_update
    BEFORE UPDATE OF phone ON user_accounts
    FOR EACH ROW
    WHEN EXISTS (
      SELECT 1 FROM user_accounts
      WHERE user_accounts.user_id != NEW.user_id
        AND (${existingNorm}) = (${newNorm})
    )
    BEGIN
      SELECT RAISE(ABORT, 'DUPLICATE_NORMALIZED_PHONE');
    END;
  `);
}

export function runMigrations(db: DatabaseSync): {
  currentVersion: number;
  appliedVersions: number[];
  tables: string[];
} {
  const versionRow = db.prepare('PRAGMA user_version;').get() as { user_version: number } | undefined;
  let currentVersion = versionRow?.user_version ?? 0;
  const appliedVersions: number[] = [];

  const migrationsDir = path.resolve(process.cwd(), 'server', 'db', 'migrations');

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) {
      continue;
    }
    const sqlPath = path.resolve(migrationsDir, migration.filename);
    if (!sqlPath.startsWith(migrationsDir + path.sep)) {
      throw new Error(`Invalid migration path: ${migration.filename}`);
    }
    const sql = fs.readFileSync(sqlPath, 'utf8');
    db.exec('BEGIN;');
    try {
      if (migration.version === 3) {
        applyUniqueNormalizedPhoneMigration(db, sql);
      } else {
        db.exec(sql);
      }
      db.exec(`PRAGMA user_version = ${migration.version};`);
      db.exec('COMMIT;');
      currentVersion = migration.version;
      appliedVersions.push(migration.version);
    } catch (error) {
      db.exec('ROLLBACK;');
      throw error;
    }
  }

  const tableRows = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC;`
    )
    .all() as Array<{ name: string }>;

  return {
    currentVersion,
    appliedVersions,
    tables: tableRows.map((row) => row.name),
  };
}
