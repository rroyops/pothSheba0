import type { DatabaseSync } from 'node:sqlite';
import { SRS_ERD_TABLE_NAMES } from '../db/migrate.ts';

export interface DatabaseHealthSummary {
  connected: boolean;
  foreignKeysEnabled: boolean;
  schemaVersion: number;
  expectedTableCount: number;
  existingTableCount: number;
  missingTables: string[];
}

export function getDatabaseHealth(db: DatabaseSync): DatabaseHealthSummary {
  const ping = db.prepare('SELECT 1 AS ok;').get() as { ok: number } | undefined;
  const fkRow = db.prepare('PRAGMA foreign_keys;').get() as { foreign_keys: number } | undefined;
  const verRow = db.prepare('PRAGMA user_version;').get() as { user_version: number } | undefined;
  const tableRows = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC;`
    )
    .all() as Array<{ name: string }>;

  const existingSet = new Set(tableRows.map((r) => r.name));
  const missingTables = SRS_ERD_TABLE_NAMES.filter((name) => !existingSet.has(name));

  return {
    connected: ping?.ok === 1,
    foreignKeysEnabled: fkRow?.foreign_keys === 1,
    schemaVersion: verRow?.user_version ?? 0,
    expectedTableCount: SRS_ERD_TABLE_NAMES.length,
    existingTableCount: existingSet.size,
    missingTables,
  };
}

export function getSchemaInspection(db: DatabaseSync): {
  tables: Array<{
    name: string;
    columns: Array<{ name: string; type: string; notnull: boolean; pk: boolean }>;
  }>;
} {
  const tableRows = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC;`
    )
    .all() as Array<{ name: string }>;

  const validTableNames = new Set<string>(SRS_ERD_TABLE_NAMES);

  const tables = tableRows
    .filter((row) => validTableNames.has(row.name))
    .map((row) => {
      const cols = db.prepare(`PRAGMA table_info(${row.name});`).all() as Array<{
        name: string;
        type: string;
        notnull: number;
        pk: number;
      }>;
      return {
        name: row.name,
        columns: cols.map((c) => ({
          name: c.name,
          type: c.type,
          notnull: c.notnull === 1,
          pk: c.pk > 0,
        })),
      };
    });

  return { tables };
}
