import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getServerConfig } from '../config/env.ts';

let sharedDb: DatabaseSync | null = null;

export function createDatabaseConnection(dbPath?: string): DatabaseSync {
  const targetPath = dbPath ?? getServerConfig().databasePath;
  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (targetPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  return db;
}

export function getDatabase(): DatabaseSync {
  if (!sharedDb) {
    sharedDb = createDatabaseConnection();
  }
  return sharedDb;
}

export function closeDatabase(): void {
  if (sharedDb) {
    sharedDb.close();
    sharedDb = null;
  }
}
