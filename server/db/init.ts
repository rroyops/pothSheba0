import { getServerConfig } from '../config/env.ts';
import { closeDatabase, createDatabaseConnection } from './connection.ts';
import { runMigrations } from './migrate.ts';

function main(): void {
  const config = getServerConfig();
  const db = createDatabaseConnection(config.databasePath);
  try {
    const result = runMigrations(db);
    console.log(
      JSON.stringify(
        {
          status: 'initialized',
          databasePath: config.databasePath,
          schemaVersion: result.currentVersion,
          appliedVersions: result.appliedVersions,
          tableCount: result.tables.length,
          tables: result.tables,
        },
        null,
        2
      )
    );
  } finally {
    db.close();
    closeDatabase();
  }
}

main();
