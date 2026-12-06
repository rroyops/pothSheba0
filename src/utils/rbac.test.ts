import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV_ITEMS, ROLE_DEFINITIONS } from '../config/navigation';
import { ERD_ENTITIES, SRS_REQUIREMENTS } from '../config/srsFoundationData';
import { SEED_AI_ANALYSES, SEED_REPORTS } from '../data/seedShellData';
import { TRANSLATIONS } from '../i18n/translations';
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
  const criticalOnly = filterReports(SEED_REPORTS, SEED_AI_ANALYSES, { severity: 'critical' });
  assert.equal(criticalOnly.length, 2);

  const iotFRs = filterSrsRequirements('', 'iot_ai');
  assert.equal(iotFRs.length, 7);

  const fr15Search = filterSrsRequirements('FR15', 'all');
  assert.equal(fr15Search.length, 1);
  assert.equal(fr15Search[0].id, 'FR15');
});
