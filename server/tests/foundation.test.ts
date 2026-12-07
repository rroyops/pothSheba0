import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations, SRS_ERD_TABLE_NAMES } from '../db/migrate.ts';
import { getDatabaseHealth, getSchemaInspection } from '../services/systemService.ts';
import {
  validateCoordinates,
  validateEvidenceMetadata,
  validateReportPayload,
  validateSensorReadingPayload,
} from '../validation/validators.ts';

test('database migration creates all 12 SRS ERD tables and enforces normalized ProblemReport/AIAnalysisRecord schema', async () => {
  const db = createDatabaseConnection(':memory:');
  try {
    const result = await runMigrations(db);
    assert.equal(result.currentVersion, 4);
    for (const srsTable of SRS_ERD_TABLE_NAMES) {
      assert.equal(result.tables.includes(srsTable), true, `Missing SRS table ${srsTable}`);
    }
    const catCount = (await db.get<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM categories`))!;
    assert.equal(catCount.cnt, 4);

    const health = await getDatabaseHealth(db);
    assert.equal(health.connected, true);
    assert.equal(health.foreignKeysEnabled, true);
    assert.equal(health.missingTables.length, 0);

    const inspection = await getSchemaInspection(db);
    const problemReportTable = inspection.tables.find((t) => t.name === 'problem_reports');
    const aiTable = inspection.tables.find((t) => t.name === 'ai_analysis_records');
    assert.ok(problemReportTable);
    assert.ok(aiTable);

    const reportCols = problemReportTable.columns.map((c) => c.name);
    assert.equal(reportCols.includes('severity_level'), false, 'severity_level must not live on problem_reports');
    assert.equal(reportCols.includes('priority_score'), false, 'priority_score must not live on problem_reports');

    const aiCols = aiTable.columns.map((c) => c.name);
    assert.equal(aiCols.includes('severity_level'), true);
    assert.equal(aiCols.includes('priority_score'), true);
  } finally {
    await db.close();
  }
});

test('SQLite file persistence writes and reads across reopened connections with foreign key constraints enforced', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pothsheba-db-test-'));
  const dbFile = path.join(tempDir, 'test.sqlite');

  try {
    const db1 = createDatabaseConnection(dbFile);
    await runMigrations(db1);

    await db1.run(
      `INSERT INTO user_accounts (user_id, full_name, email, phone, password_hash, role, account_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'u1',
      'Test Citizen',
      'citizen@test.bd',
      '+8801700000000',
      'scrypt$salt$hash',
      'citizen',
      'active',
      '2026-12-03T10:00:00Z'
    );

    await db1.run(
      `INSERT INTO categories (category_id, category_name, description) VALUES (?, ?, ?) ON CONFLICT (category_id) DO NOTHING`,
      'cat_pothole',
      'Pothole',
      'Road surface damage'
    );

    await db1.run(
      `INSERT INTO location_data (location_id, latitude, longitude, address, area_name) VALUES (?, ?, ?, ?, ?)`,
      'loc1',
      23.8069,
      90.3687,
      'Mirpur 10 Circle',
      'Mirpur, Dhaka'
    );

    await db1.run(
      `INSERT INTO problem_reports (report_id, user_id, category_id, location_id, title, description, current_status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'rep1',
      'u1',
      'cat_pothole',
      'loc1',
      'Broken road segment',
      'Deep pothole near bus stop',
      'submitted',
      '2026-12-03T10:05:00Z'
    );

    await db1.run(
      `INSERT INTO ai_analysis_records (analysis_id, report_id, reading_id, detected_problem, severity_level, priority_score, confidence_score, analyzed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'ai1',
      'rep1',
      null,
      'Deep Pothole',
      'high',
      85,
      0.92,
      '2026-12-03T10:06:00Z'
    );

    // Foreign key constraint must reject an orphan ProblemReport referencing a non-existent user_id
    await assert.rejects(async () => {
      await db1.run(
        `INSERT INTO problem_reports (report_id, user_id, category_id, location_id, title, description, current_status, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        'rep_orphan',
        'missing_user',
        'cat_pothole',
        'loc1',
        'Orphan',
        'Should fail FK check',
        'submitted',
        '2026-12-03T10:07:00Z'
      );
    });

    await db1.close();

    // Reopen the SQLite file to verify persistence on disk
    const db2 = createDatabaseConnection(dbFile);
    const joined = (await db2.get<{
      report_id: string;
      title: string;
      severity_level: string;
      priority_score: number;
    }>(
      `SELECT r.report_id, r.title, a.severity_level, a.priority_score
       FROM problem_reports r
       JOIN ai_analysis_records a ON a.report_id = r.report_id
       WHERE r.report_id = ?`,
      'rep1'
    ))!;

    assert.equal(joined.report_id, 'rep1');
    assert.equal(joined.severity_level, 'high');
    assert.equal(joined.priority_score, 85);
    await db2.close();
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('server-side validation enforces Bangladesh coordinates, report schema, evidence MIME/size, and sensor readings', () => {
  assert.equal(validateCoordinates(23.8103, 90.4125, { requireBangladeshBounds: true }).valid, true);
  assert.equal(validateCoordinates(51.5074, -0.1278, { requireBangladeshBounds: true }).valid, false);

  const validReport = validateReportPayload({
    title: 'Mirpur 10 waterlogging issue',
    description: 'Storm drain blocked causing severe road waterlogging.',
    category_id: 'cat_waterlogging',
    latitude: 23.8069,
    longitude: 90.3687,
    address: 'Begum Rokeya Sarani',
    area_name: 'Mirpur-10, Dhaka',
  });
  assert.equal(validReport.valid, true);

  const invalidReport = validateReportPayload({
    title: 'Hi',
    description: 'Too short',
    category_id: 'bad id!',
    latitude: 40.7128,
    longitude: -74.006,
    address: 'NY',
    area_name: 'A',
  });
  assert.equal(invalidReport.valid, false);
  assert.ok(invalidReport.issues.length >= 4);

  assert.equal(validateEvidenceMetadata({ file_type: 'image/jpeg', file_size_bytes: 1024 }).valid, true);
  assert.equal(validateEvidenceMetadata({ file_type: 'application/x-msdownload', file_size_bytes: 1024 }).valid, false);
  assert.equal(validateSensorReadingPayload({ sensor_id: 'IOT-01', data_type: 'water_depth', value: 25.4, unit: 'cm' }).valid, true);
  assert.equal(validateSensorReadingPayload({ sensor_id: 'IOT-01', data_type: 'water_depth', value: Number.NaN, unit: 'cm' }).valid, false);
});

test('Express /api/health and /api/foundation endpoints respond with real DB and validation status', async () => {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-api-'));
  const prevDbPath = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = path.join(tempDir, 'api-test.sqlite');

  await closeDatabase();
  const db = createDatabaseConnection(process.env.DATABASE_PATH);
  await runMigrations(db);
  await db.close();

  const app = createApiApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });

  try {
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = (await healthRes.json()) as {
      status: string;
      database: { connected: boolean; existingTableCount: number; foreignKeysEnabled: boolean };
    };
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.database.connected, true);
    assert.equal(healthBody.database.existingTableCount, 12);
    assert.equal(healthBody.database.foreignKeysEnabled, true);

    const schemaRes = await fetch(`${baseUrl}/api/foundation/schema`);
    assert.equal(schemaRes.status, 200);
    const schemaBody = (await schemaRes.json()) as { tableCount: number };
    assert.equal(schemaBody.tableCount, 12);

    const coordRes = await fetch(`${baseUrl}/api/foundation/validate/coordinates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 23.8069, longitude: 90.3687, requireBangladeshBounds: true }),
    });
    assert.equal(coordRes.status, 200);
    const coordBody = (await coordRes.json()) as { valid: boolean; withinBangladesh: boolean };
    assert.equal(coordBody.valid, true);
    assert.equal(coordBody.withinBangladesh, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
    if (prevDbPath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = prevDbPath;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
