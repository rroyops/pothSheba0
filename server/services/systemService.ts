import { getCurrentSchemaVersion, SRS_ERD_TABLE_NAMES } from '../db/migrate.ts';
import type { AppDatabase } from '../db/types.ts';

export interface DatabaseHealthSummary {
  connected: boolean;
  dialect: 'postgres' | 'sqlite';
  foreignKeysEnabled: boolean;
  schemaVersion: number;
  expectedTableCount: number;
  existingTableCount: number;
  missingTables: string[];
}

async function listSrsTableNames(db: AppDatabase): Promise<string[]> {
  if (db.dialect === 'postgres') {
    const rows = await db.all<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
       ORDER BY table_name ASC`
    );
    return rows.map((r) => r.table_name);
  }

  const rows = await db.all<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC;`
  );
  return rows.map((r) => r.name);
}

export async function getDatabaseHealth(db: AppDatabase): Promise<DatabaseHealthSummary> {
  const ping = await db.get<{ ok: number }>('SELECT 1 AS ok;');
  let foreignKeysEnabled = true;
  if (db.dialect === 'sqlite') {
    const fkRow = await db.get<{ foreign_keys: number }>('PRAGMA foreign_keys;');
    foreignKeysEnabled = Number(fkRow?.foreign_keys ?? 0) === 1;
  }

  const schemaVersion = await getCurrentSchemaVersion(db);
  const existingNames = await listSrsTableNames(db);
  const existingSet = new Set(existingNames);
  const missingTables = SRS_ERD_TABLE_NAMES.filter((name) => !existingSet.has(name));
  const presentSrsCount = SRS_ERD_TABLE_NAMES.length - missingTables.length;

  return {
    connected: Number(ping?.ok ?? 0) === 1,
    dialect: db.dialect,
    foreignKeysEnabled,
    schemaVersion,
    expectedTableCount: SRS_ERD_TABLE_NAMES.length,
    existingTableCount: presentSrsCount,
    missingTables,
  };
}

export async function getSchemaInspection(db: AppDatabase): Promise<{
  tables: Array<{
    name: string;
    columns: Array<{ name: string; type: string; notnull: boolean; pk: boolean }>;
  }>;
}> {
  const existingNames = await listSrsTableNames(db);
  const validTableNames = new Set<string>(SRS_ERD_TABLE_NAMES);
  const filteredNames = existingNames.filter((name) => validTableNames.has(name));

  if (db.dialect === 'postgres') {
    const tables: Array<{
      name: string;
      columns: Array<{ name: string; type: string; notnull: boolean; pk: boolean }>;
    }> = [];

    for (const tableName of filteredNames) {
      const cols = await db.all<{
        column_name: string;
        data_type: string;
        is_nullable: string;
        is_pk: boolean;
      }>(
        `SELECT
           c.column_name,
           c.data_type,
           c.is_nullable,
           EXISTS (
             SELECT 1
             FROM information_schema.table_constraints tc
             JOIN information_schema.key_column_usage kcu
               ON tc.constraint_name = kcu.constraint_name
              AND tc.table_schema = kcu.table_schema
             WHERE tc.table_schema = current_schema()
               AND tc.table_name = c.table_name
               AND tc.constraint_type = 'PRIMARY KEY'
               AND kcu.column_name = c.column_name
           ) AS is_pk
         FROM information_schema.columns c
         WHERE c.table_schema = current_schema()
           AND c.table_name = ?
         ORDER BY c.ordinal_position ASC`,
        tableName
      );

      tables.push({
        name: tableName,
        columns: cols.map((c) => ({
          name: c.column_name,
          type: c.data_type.toUpperCase(),
          notnull: c.is_nullable === 'NO',
          pk: Boolean(c.is_pk),
        })),
      });
    }

    return { tables };
  }

  const tables: Array<{
    name: string;
    columns: Array<{ name: string; type: string; notnull: boolean; pk: boolean }>;
  }> = [];

  for (const tableName of filteredNames) {
    const cols = await db.all<{
      name: string;
      type: string;
      notnull: number;
      pk: number;
    }>(`PRAGMA table_info(${tableName});`);
    tables.push({
      name: tableName,
      columns: cols.map((c) => ({
        name: c.name,
        type: c.type,
        notnull: Number(c.notnull) === 1,
        pk: Number(c.pk) > 0,
      })),
    });
  }

  return { tables };
}
