import { closeDatabase, createDatabaseConnection } from './connection.ts';
import { runMigrations } from './migrate.ts';

async function main(): Promise<void> {
  const db = createDatabaseConnection();
  try {
    const result = await runMigrations(db);
    console.log(
      JSON.stringify(
        {
          status: 'initialized',
          dialect: db.dialect,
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
    await db.close();
    await closeDatabase();
  }
}

main().catch((err) => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});
