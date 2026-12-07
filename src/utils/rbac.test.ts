import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV_ITEMS, ROLE_DEFINITIONS } from '../config/navigation';
import { ERD_ENTITIES, SRS_REQUIREMENTS } from '../config/srsFoundationData';
import { TRANSLATIONS } from '../i18n/translations';
import type { AIAnalysisRecord, ProblemReport } from '../types/domain';
import {
  canAccessPage,
  filterReports,
  filterSrsRequirements,
  getAccessibleNavItems,
  getDefaultPageForRole,
  validateCoordinates,
} from './rbac';

test('all 28 SRS functional requirements FR1-FR28 are mapped with bilingual text', () => {
  assert.equal(SRS_REQUIREMENTS.length, 28);
  for (let i = 1; i <= 28; i += 1) {
    const id = `FR${i}`;
    const found = SRS_REQUIREMENTS.find((item) => item.id === id);
    assert.ok(found, `Missing requirement ${id}`);
    assert.ok(found.title.bn.trim().length > 0, `Missing Bangla title for ${id}`);
    assert.ok(found.title.en.trim().length > 0, `Missing English title for ${id}`);
    assert.ok(found.description.bn.trim().length > 0, `Missing Bangla description for ${id}`);
    assert.ok(found.description.en.trim().length > 0, `Missing English description for ${id}`);
  }
});

test('all 6 SRS application roles exist and resolve valid default pages', () => {
  assert.equal(ROLE_DEFINITIONS.length, 6);
  for (const role of ROLE_DEFINITIONS) {
    const defaultPage = getDefaultPageForRole(role.id);
    assert.equal(canAccessPage(role.id, defaultPage), true);
    const items = getAccessibleNavItems(role.id);
    assert.ok(items.length >= 3, `Expected at least 3 accessible routes for ${role.id}`);
  }
});

test('RBAC restricts unauthenticated guests and separates citizen from privileged modules', () => {
  assert.equal(canAccessPage(null, 'overview'), true);
  assert.equal(canAccessPage(null, 'smart_map'), true);
  assert.equal(canAccessPage(null, 'auth_portal'), true);
  assert.equal(NAV_ITEMS.some((item) => (item.id as string) === 'srs_architecture'), false);
  assert.equal(canAccessPage(null, 'analytics'), false);
  assert.equal(canAccessPage(null, 'report_issue'), false);
  assert.equal(canAccessPage(null, 'admin_governance'), false);
  assert.equal(canAccessPage(null, 'iot_ingestion'), false);

  assert.equal(canAccessPage('citizen', 'report_issue'), true);
  assert.equal(canAccessPage('citizen', 'smart_map'), true);
  assert.equal(canAccessPage('citizen', 'auth_portal'), false);
  assert.equal(canAccessPage('citizen', 'authority_review'), false);
  assert.equal(canAccessPage('citizen', 'iot_ingestion'), false);
  assert.equal(canAccessPage('citizen', 'admin_governance'), false);
  assert.equal(canAccessPage('iot_data_team', 'iot_ingestion'), true);
  assert.equal(canAccessPage('maintenance_team', 'maintenance_queue'), true);
});

test('all navigation items and 12 ERD entities provide bilingual metadata', () => {
  assert.equal(ERD_ENTITIES.length, 12);
  for (const nav of NAV_ITEMS) {
    assert.ok(nav.label.bn.length > 0);
    assert.ok(nav.label.en.length > 0);
  }
  assert.ok(TRANSLATIONS.bn.brand.name.length > 0);
  assert.ok(TRANSLATIONS.en.brand.name.length > 0);
});

test('coordinate validation checks global bounds and Bangladesh bounds', () => {
  const dhaka = validateCoordinates(23.8103, 90.4125);
  assert.equal(dhaka.valid, true);
  assert.equal(dhaka.withinBangladesh, true);

  const outsideBd = validateCoordinates(51.5074, -0.1278);
  assert.equal(outsideBd.valid, true);
  assert.equal(outsideBd.withinBangladesh, false);

  const invalid = validateCoordinates(120, 90.4);
  assert.equal(invalid.valid, false);
});

test('report and SRS requirement filters narrow records accurately', () => {
  const sampleReports: ProblemReport[] = [
    {
      report_id: 'RPT-TEST-1',
      user_id: 'USR-1',
      location_id: 'LOC-1',
      category_id: 'cat_pothole',
      title: { bn: 'গভীর গর্ত', en: 'Deep pothole at intersection' },
      description: { bn: 'বাম লেন বন্ধ হয়ে গেছে', en: 'Asphalt crater blocking left lane' },
      current_status: 'submitted',
      submitted_at: '2026-12-01T10:00:00.000Z',
    },
    {
      report_id: 'RPT-TEST-2',
      user_id: 'USR-1',
      location_id: 'LOC-2',
      category_id: 'cat_waterlogging',
      title: { bn: 'তীব্র জলাবদ্ধতা', en: 'Severe waterlogging near culvert' },
      description: { bn: 'হাঁটু সমান জমে থাকা পানি', en: 'Knee-deep stagnant water' },
      current_status: 'validated',
      submitted_at: '2026-12-01T11:00:00.000Z',
    },
    {
      report_id: 'RPT-TEST-3',
      user_id: 'USR-2',
      location_id: 'LOC-3',
      category_id: 'cat_streetlight',
      title: { bn: 'অন্ধকার মোড়', en: 'Unlit street junction' },
      description: { bn: 'সড়কবাতি তিন রাত ধরে নষ্ট', en: 'Pole light off for 3 nights' },
      current_status: 'resolved',
      submitted_at: '2026-12-01T12:00:00.000Z',
    },
  ];
  const sampleAnalyses: AIAnalysisRecord[] = [
    {
      analysis_id: 'AI-1',
      report_id: 'RPT-TEST-1',
      reading_id: null,
      detected_problem: { bn: 'গর্ত', en: 'pothole' },
      severity_level: 'critical',
      confidence_score: 0.94,
      priority_score: 92,
      analyzed_at: '2026-12-01T10:05:00.000Z',
    },
    {
      analysis_id: 'AI-2',
      report_id: 'RPT-TEST-2',
      reading_id: null,
      detected_problem: { bn: 'জলাবদ্ধতা', en: 'waterlogging' },
      severity_level: 'critical',
      confidence_score: 0.91,
      priority_score: 88,
      analyzed_at: '2026-12-01T11:05:00.000Z',
    },
    {
      analysis_id: 'AI-3',
      report_id: 'RPT-TEST-3',
      reading_id: null,
      detected_problem: { bn: 'সড়কবাতি', en: 'streetlight' },
      severity_level: 'low',
      confidence_score: 0.85,
      priority_score: 30,
      analyzed_at: '2026-12-01T12:05:00.000Z',
    },
  ];

  const criticalOnly = filterReports(sampleReports, sampleAnalyses, { severity: 'critical' });
  assert.equal(criticalOnly.length, 2);

  const iotFRs = filterSrsRequirements('', 'iot_ai');
  assert.equal(iotFRs.length, 7);

  const fr15Search = filterSrsRequirements('FR15', 'all');
  assert.equal(fr15Search.length, 1);
  assert.equal(fr15Search[0].id, 'FR15');
});
