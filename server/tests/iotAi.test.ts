import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';
import { analyzeRoadProblemReport, parseStoredDetectedProblem } from '../services/aiAnalysisService.ts';
import type { PublicUserAccount } from '../services/authService.ts';
import {
  validateSensorReadingPayload,
  validateSensorRegistrationPayload,
} from '../validation/validators.ts';

function extractCookieValue(res: Response, name = 'pothsheba_sid'): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, `Expected Set-Cookie header for ${name}`);
  return setCookie.split(';')[0];
}

function jsonHeaders(cookie?: string) {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    ...(cookie ? { Cookie: cookie } : {}),
  };
}

async function startIsolatedIotAiServer() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-iot-ai-'));
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGemini = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = path.join(tempDir, 'iot-ai-test.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_iot_ai_test_secret_0123456789';
  delete process.env.GEMINI_API_KEY;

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

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    dbPath: process.env.DATABASE_PATH,
    cleanup: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeDatabase();
      if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
      else process.env.DATABASE_PATH = prevDbPath;
      if (prevUploadsDir === undefined) delete process.env.UPLOADS_DIR;
      else process.env.UPLOADS_DIR = prevUploadsDir;
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
      if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGemini;
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

test('FR13 IoT validation rejects bad sensor IDs, outside-Bangladesh coords, and out-of-range readings', () => {
  const badSensor = validateSensorRegistrationPayload({
    sensor_id: 'bad id!',
    sensor_type: 'water_depth',
    source_type: 'simulated_iot',
    sensor_status: 'online',
    latitude: 51.5074,
    longitude: -0.1278,
    address: 'London Street',
    area_name: 'London',
  });
  assert.equal(badSensor.valid, false);
  assert.ok(badSensor.issues.some((i) => i.code === 'INVALID_SENSOR_ID'));
  assert.ok(badSensor.issues.some((i) => i.code === 'OUTSIDE_BANGLADESH_BOUNDS'));

  const badReading = validateSensorReadingPayload({
    sensor_id: 'SIM-DHK-WL-01',
    data_type: 'water_depth_cm',
    value: -5,
    unit: 'cm',
  });
  assert.equal(badReading.valid, false);
  assert.ok(badReading.issues.some((i) => i.code === 'INVALID_SENSOR_VALUE'));

  const nanReading = validateSensorReadingPayload({
    sensor_id: 'SIM-DHK-WL-01',
    data_type: 'water_depth_cm',
    value: Number.NaN,
    unit: 'cm',
  });
  assert.equal(nanReading.valid, false);
});

test('FR11-FR13 IoT registry, ingestion security, simulation labeling & RBAC', async () => {
  const env = await startIsolatedIotAiServer();
  const { baseUrl } = env;

  try {
    // Unauthenticated rejected
    assert.equal((await fetch(`${baseUrl}/api/iot/sensors`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/iot/ingest`, {
          method: 'POST',
          headers: jsonHeaders(),
          body: JSON.stringify({}),
        })
      ).status,
      401
    );

    // Bootstrap Admin + provision roles
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Root Admin',
        email: 'admin@pothsheba.bd',
        phone: '+8801720000001',
        password: 'AdminPassword123!',
      }),
    });
    assert.equal(bootRes.status, 201);
    const adminCookie = extractCookieValue(bootRes);

    const createAndLogin = async (name: string, email: string, phone: string, role: string) => {
      const res = await fetch(`${baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: jsonHeaders(adminCookie),
        body: JSON.stringify({
          full_name: name,
          email,
          phone,
          password: 'StakeholderPass123!',
          role,
          account_status: 'active',
        }),
      });
      assert.equal(res.status, 201);
      const login = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ email, password: 'StakeholderPass123!' }),
      });
      assert.equal(login.status, 200);
      return extractCookieValue(login);
    };

    const iotCookie = await createAndLogin(
      'IoT Team Lead',
      'iot@pothsheba.bd',
      '+8801720000002',
      'iot_data_team'
    );
    const municipalCookie = await createAndLogin(
      'Municipal Officer',
      'municipal@pothsheba.bd',
      '+8801720000003',
      'municipal_authority'
    );
    const maintCookie = await createAndLogin(
      'Maint Lead',
      'maint@pothsheba.bd',
      '+8801720000004',
      'maintenance_team'
    );

    const citizenRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Citizen Reporter',
        email: 'citizen@pothsheba.bd',
        phone: '+8801720000005',
        password: 'CitizenPass123!',
      }),
    });
    assert.equal(citizenRes.status, 201);
    const citizenCookie = extractCookieValue(citizenRes);

    // RBAC checks: citizen and maintenance cannot read/write IoT endpoints; municipal can read but not write IoT
    assert.equal(
      (await fetch(`${baseUrl}/api/iot/sensors`, { headers: { Cookie: citizenCookie } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/iot/sensors`, { headers: { Cookie: maintCookie } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/iot/sensors`, { headers: { Cookie: municipalCookie } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/iot/readings`, { headers: { Cookie: municipalCookie } })).status,
      200
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/iot/sensors`, {
          method: 'POST',
          headers: jsonHeaders(municipalCookie),
          body: JSON.stringify({ sensor_id: 'IOT-NOPE-1' }),
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/iot/ingest`, {
          method: 'POST',
          headers: jsonHeaders(municipalCookie),
          body: JSON.stringify({ sensor_id: 'IOT-NOPE-1' }),
        })
      ).status,
      403
    );

    // Unknown sensor ingestion rejected 404
    const unknownRes = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({
        sensor_id: 'UNKNOWN-SENSOR-99',
        data_type: 'water_depth_cm',
        value: 20,
        unit: 'cm',
      }),
    });
    assert.equal(unknownRes.status, 404);
    assert.equal(((await unknownRes.json()) as { code: string }).code, 'UNKNOWN_SENSOR');

    // Register a physical_iot sensor in Dhaka
    const regPhysRes = await fetch(`${baseUrl}/api/iot/sensors`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({
        sensor_id: 'IOT-DHK-PHYS-01',
        sensor_type: 'water_depth',
        source_type: 'physical_iot',
        sensor_status: 'online',
        latitude: 23.8069,
        longitude: 90.3687,
        address: 'Begum Rokeya Sarani Culvert',
        area_name: 'Mirpur-10, Dhaka',
      }),
    });
    assert.equal(regPhysRes.status, 201);
    const physBody = (await regPhysRes.json()) as {
      sensor: { is_simulated: boolean; telemetry_origin: string };
    };
    assert.equal(physBody.sensor.is_simulated, false);
    assert.equal(physBody.sensor.telemetry_origin, 'PHYSICAL_IOT');

    // Simulating a physical_iot sensor is strictly refused
    const simPhysRes = await fetch(`${baseUrl}/api/iot/simulate`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({ sensor_id: 'IOT-DHK-PHYS-01' }),
    });
    assert.equal(simPhysRes.status, 400);
    assert.equal(
      ((await simPhysRes.json()) as { code: string }).code,
      'CANNOT_SIMULATE_NON_SIMULATED_SENSOR'
    );

    // Spoofing source_type during ingest rejected cleanly
    const mismatchRes = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({
        sensor_id: 'IOT-DHK-PHYS-01',
        source_type: 'simulated_iot',
        data_type: 'water_depth_cm',
        value: 25,
        unit: 'cm',
      }),
    });
    assert.equal(mismatchRes.status, 400);
    assert.equal(((await mismatchRes.json()) as { code: string }).code, 'SOURCE_TYPE_MISMATCH');

    // Valid ingestion succeeds and updates sensor last_reading
    const ingestRes = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({
        reading_id: 'rd_fixed_test_01',
        sensor_id: 'IOT-DHK-PHYS-01',
        source_type: 'physical_iot',
        data_type: 'water_depth_cm',
        value: 34.5,
        unit: 'cm',
      }),
    });
    assert.equal(ingestRes.status, 201);

    // Duplicate reading_id or rapid identical submission rejected safely (409)
    const dupIdRes = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({
        reading_id: 'rd_fixed_test_01',
        sensor_id: 'IOT-DHK-PHYS-01',
        data_type: 'water_depth_cm',
        value: 34.5,
        unit: 'cm',
      }),
    });
    assert.equal(dupIdRes.status, 409);
    assert.equal(((await dupIdRes.json()) as { code: string }).code, 'DUPLICATE_READING');

    // Rapid identical payload with different/auto reading_id also rejected as duplicate
    const dupRapidRes = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({
        sensor_id: 'IOT-DHK-PHYS-01',
        data_type: 'water_depth_cm',
        value: 34.5,
        unit: 'cm',
      }),
    });
    assert.equal(dupRapidRes.status, 409);

    // Sensor last_reading reflects ingested value
    const listSensorsRes = await fetch(`${baseUrl}/api/iot/sensors`, {
      headers: { Cookie: iotCookie },
    });
    const listSensorsBody = (await listSensorsRes.json()) as {
      sensors: Array<{ sensor_id: string; last_reading: { value: number } | null }>;
    };
    const physListed = listSensorsBody.sensors.find((s) => s.sensor_id === 'IOT-DHK-PHYS-01');
    assert.equal(physListed?.last_reading?.value, 34.5);

    // Offline sensor rejects ingest (409 SENSOR_OFFLINE)
    const offlinePatch = await fetch(`${baseUrl}/api/iot/sensors/IOT-DHK-PHYS-01`, {
      method: 'PATCH',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({ sensor_status: 'offline' }),
    });
    assert.equal(offlinePatch.status, 200);

    const offlineIngest = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({
        sensor_id: 'IOT-DHK-PHYS-01',
        data_type: 'water_depth_cm',
        value: 40,
        unit: 'cm',
      }),
    });
    assert.equal(offlineIngest.status, 409);
    assert.equal(((await offlineIngest.json()) as { code: string }).code, 'SENSOR_OFFLINE');

    // Seed demo simulated sensors & generate strictly SIMULATED telemetry
    const seedRes = await fetch(`${baseUrl}/api/iot/sensors/seed-simulated`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({}),
    });
    assert.equal(seedRes.status, 201);
    const seedBody = (await seedRes.json()) as { createdCount: number };
    assert.equal(seedBody.createdCount, 3);

    const simRes = await fetch(`${baseUrl}/api/iot/simulate`, {
      method: 'POST',
      headers: jsonHeaders(iotCookie),
      body: JSON.stringify({}),
    });
    assert.equal(simRes.status, 201);
    const simBody = (await simRes.json()) as {
      simulated: boolean;
      telemetry_origin: string;
      readings: Array<{ is_simulated: boolean; telemetry_origin: string }>;
    };
    assert.equal(simBody.simulated, true);
    assert.equal(simBody.telemetry_origin, 'SIMULATED');
    assert.equal(simBody.readings.length, 3);
    assert.ok(simBody.readings.every((r) => r.is_simulated && r.telemetry_origin === 'SIMULATED'));
  } finally {
    await env.cleanup();
  }
});

test('FR15-FR17 AI Analysis service handles Gemini success, rate-limit retries, malformed output, fallback, deduplication, and SRS table separation', async () => {
  const db = createDatabaseConnection(':memory:');
  await runMigrations(db);

  try {
    // Verify problem_reports has NO severity/priority columns (SRS separation)
    const reportCols = await db.all<{ name: string }>(`PRAGMA table_info(problem_reports)`);
    assert.equal(
      reportCols.some((c) => c.name === 'severity_level' || c.name === 'priority_score'),
      false
    );

    // Seed citizen, location, report, simulated sensor, and reading
    await db.run(
      `INSERT INTO user_accounts (user_id, full_name, email, phone, password_hash, role, account_status, created_at)
       VALUES ('usr_cit_1', 'Test Citizen', 'cit@test.bd', '+8801711111111', 'hash', 'citizen', 'active', '2026-01-01T00:00:00Z')`
    );
    await db.run(
      `INSERT INTO location_data (location_id, latitude, longitude, address, area_name)
       VALUES ('loc_rep_1', 23.8069, 90.3687, 'Begum Rokeya Sarani', 'Mirpur-10, Dhaka')`
    );
    await db.run(
      `INSERT INTO problem_reports (report_id, user_id, category_id, location_id, title, description, current_status, submitted_at)
       VALUES ('PS-2026-AI01', 'usr_cit_1', 'cat_waterlogging', 'loc_rep_1', 'Knee-deep waterlogging near hospital gate', 'Drainage blocked causing knee-deep water and heavy traffic near school.', 'submitted', '2026-01-01T01:00:00Z')`
    );
    await db.run(
      `INSERT INTO iot_sensors (sensor_id, location_id, sensor_type, source_type, sensor_status)
       VALUES ('SIM-AI-WL-01', 'loc_rep_1', 'water_depth', 'simulated_iot', 'online')`
    );
    await db.run(
      `INSERT INTO incoming_sensor_data (reading_id, sensor_id, report_id, data_type, value, unit, received_at)
       VALUES ('rd_ai_01', 'SIM-AI-WL-01', 'PS-2026-AI01', 'water_depth_cm', 38.5, 'cm', '2026-01-01T01:05:00Z')`
    );

    const actor: PublicUserAccount = {
      user_id: 'usr_iot_1',
      full_name: 'IoT Lead',
      email: 'iot@test.bd',
      phone: '+8801711111112',
      role: 'iot_data_team',
      account_status: 'active',
      created_at: '2026-01-01T00:00:00Z',
    };

    // 1. No API key -> deterministic rule_based_fallback with explicit reason & IoT correlation
    const fallbackResult = await analyzeRoadProblemReport(
      db,
      actor,
      { report_id: 'PS-2026-AI01' },
      { geminiApiKey: null }
    );
    assert.equal(fallbackResult.analysis_source, 'rule_based_fallback');
    assert.equal(fallbackResult.fallback_reason, 'GEMINI_API_KEY_UNAVAILABLE');
    assert.equal(fallbackResult.reading_id, 'rd_ai_01');
    assert.ok(fallbackResult.priority_score >= 60);
    assert.ok(['high', 'critical'].includes(fallbackResult.severity_level));
    assert.ok(fallbackResult.priority_factors.length >= 3);

    // 2. Repeat unchanged call deduplicates safely
    const reusedResult = await analyzeRoadProblemReport(
      db,
      actor,
      { report_id: 'PS-2026-AI01' },
      { geminiApiKey: null }
    );
    assert.equal(reusedResult.analysis_id, fallbackResult.analysis_id);
    assert.equal(reusedResult.reused_existing, true);

    // 3. Injected succeeding Gemini caller persists gemini-4-hydrogen output
    const geminiResult = await analyzeRoadProblemReport(
      db,
      actor,
      { report_id: 'PS-2026-AI01', force: true },
      {
        geminiCaller: async () =>
          JSON.stringify({
            detected_problem: 'Severe arterial road waterlogging confirmed by water_depth telemetry',
            severity_level: 'critical',
            priority_score: 91,
            confidence_score: 0.94,
            reasoning: 'Knee-deep standing water near school/hospital corroborated by 38.5 cm sensor reading.',
            priority_factors: [
              'Waterlogging >= 35 cm threshold',
              'Proximity to hospital & school corridor',
            ],
          }),
      }
    );
    assert.equal(geminiResult.analysis_source, 'gemini_ai');
    assert.equal(geminiResult.model_used, 'gemini-4-hydrogen');
    assert.equal(geminiResult.fallback_reason, null);
    assert.equal(geminiResult.severity_level, 'critical');
    assert.equal(geminiResult.priority_score, 91);
    assert.equal(geminiResult.priority_level, 'p1_urgent');

    // 4. Rate-limit (429) retries and cleanly falls back without crashing
    let retryAttempts = 0;
    const rateLimitedResult = await analyzeRoadProblemReport(
      db,
      actor,
      { report_id: 'PS-2026-AI01', force: true },
      {
        retryDelayMs: 2,
        geminiCaller: async () => {
          retryAttempts += 1;
          throw new Error('429 RESOURCE_EXHAUSTED');
        },
      }
    );
    assert.equal(retryAttempts, 3);
    assert.equal(rateLimitedResult.analysis_source, 'rule_based_fallback');
    assert.equal(rateLimitedResult.fallback_reason, 'GEMINI_RATE_LIMITED');

    // 5. Malformed JSON / invalid severity falls back with GEMINI_INVALID_OUTPUT
    const malformedResult = await analyzeRoadProblemReport(
      db,
      actor,
      { report_id: 'PS-2026-AI01', force: true },
      {
        geminiCaller: async () => JSON.stringify({ detected_problem: 'X', severity_level: 'bogus' }),
      }
    );
    assert.equal(malformedResult.analysis_source, 'rule_based_fallback');
    assert.equal(malformedResult.fallback_reason, 'GEMINI_INVALID_OUTPUT');

    // Legacy plain-text compatibility check
    const legacyParsed = parseStoredDetectedProblem('Plain text pothole summary');
    assert.equal(legacyParsed.summary, 'Plain text pothole summary');
    assert.equal(legacyParsed.analysis_source, 'rule_based_fallback');
  } finally {
    await db.close();
  }
});

test('FR15-FR17 /api/ai/* HTTP endpoints enforce RBAC and persist analyses in SQLite', async () => {
  const env = await startIsolatedIotAiServer();
  const { baseUrl } = env;

  try {
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Admin Root',
        email: 'admin@pothsheba.bd',
        phone: '+8801730000001',
        password: 'AdminPassword123!',
      }),
    });
    const adminCookie = extractCookieValue(bootRes);

    const createAndLogin = async (name: string, email: string, phone: string, role: string) => {
      await fetch(`${baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: jsonHeaders(adminCookie),
        body: JSON.stringify({
          full_name: name,
          email,
          phone,
          password: 'StakeholderPass123!',
          role,
          account_status: 'active',
        }),
      });
      const login = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ email, password: 'StakeholderPass123!' }),
      });
      return extractCookieValue(login);
    };

    const municipalCookie = await createAndLogin(
      'Municipal Officer',
      'municipal@pothsheba.bd',
      '+8801730000002',
      'municipal_authority'
    );
    const iotCookie = await createAndLogin(
      'IoT Engineer',
      'iot@pothsheba.bd',
      '+8801730000003',
      'iot_data_team'
    );

    const citizenSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Citizen User',
        email: 'citizen@pothsheba.bd',
        phone: '+8801730000004',
        password: 'CitizenPass123!',
      }),
    });
    const citizenCookie = extractCookieValue(citizenSignup);

    // Citizen submits a real report
    const form = new FormData();
    form.append('title', 'Exposed manhole hazard in Dhanmondi');
    form.append('description', 'Open manhole near school gate posing severe accident risk.');
    form.append('category_id', 'cat_hazard');
    form.append('latitude', '23.7461');
    form.append('longitude', '90.3742');
    form.append('address', 'Satmasjid Road');
    form.append('area_name', 'Dhanmondi, Dhaka');
    const createReportRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenCookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: form,
    });
    assert.equal(createReportRes.status, 201);
    const reportId = ((await createReportRes.json()) as { report: { report_id: string } }).report
      .report_id;

    // Citizen cannot trigger or view AI analysis endpoint
    assert.equal(
      (
        await fetch(`${baseUrl}/api/ai/analyze`, {
          method: 'POST',
          headers: jsonHeaders(citizenCookie),
          body: JSON.stringify({ report_id: reportId }),
        })
      ).status,
      403
    );

    // Municipal Authority triggers analysis
    const statusRes = await fetch(`${baseUrl}/api/ai/status`, {
      headers: { Cookie: municipalCookie },
    });
    assert.equal(statusRes.status, 200);
    const statusBody = (await statusRes.json()) as { geminiConfigured: boolean; model: string };
    assert.equal(statusBody.geminiConfigured, false);
    assert.equal(statusBody.model, 'gemini-4-hydrogen');

    const analyzeRes = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: jsonHeaders(municipalCookie),
      body: JSON.stringify({ report_id: reportId }),
    });
    assert.equal(analyzeRes.status, 201);
    const analyzeBody = (await analyzeRes.json()) as {
      analysis: {
        analysis_id: string;
        report_id: string;
        severity_level: string;
        priority_score: number;
        analysis_source: string;
      };
    };
    assert.equal(analyzeBody.analysis.report_id, reportId);
    assert.equal(analyzeBody.analysis.analysis_source, 'rule_based_fallback');
    assert.ok(analyzeBody.analysis.priority_score >= 50);

    // IoT/Data Team sees persisted analysis record in GET /api/ai/analyses
    const listRes = await fetch(`${baseUrl}/api/ai/analyses`, {
      headers: { Cookie: iotCookie },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      analyses: Array<{ analysis_id: string; report_id: string }>;
    };
    assert.equal(listBody.analyses.length, 1);
    assert.equal(listBody.analyses[0].analysis_id, analyzeBody.analysis.analysis_id);
  } finally {
    await env.cleanup();
  }
});
