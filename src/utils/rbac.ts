import { NAV_ITEMS, ROLE_DEFINITIONS } from '../config/navigation';
import { SRS_REQUIREMENTS } from '../config/srsFoundationData';
import type {
  AIAnalysisRecord,
  NavItemConfig,
  NavPageId,
  ProblemReport,
  ReportStatus,
  RoleDefinition,
  SeverityLevel,
  SrsRequirement,
  UserRole,
} from '../types/domain';
import { validateCoordinates, type CoordinateValidationResult } from '../../shared/validation';

export { validateCoordinates, type CoordinateValidationResult };

export const PUBLIC_GUEST_PAGES: NavPageId[] = [
  'overview',
  'smart_map',
  'auth_portal',
];

export function getRoleDefinition(role: UserRole): RoleDefinition {
  return ROLE_DEFINITIONS.find((item) => item.id === role) ?? ROLE_DEFINITIONS[0];
}

export function getAccessibleNavItems(role: UserRole | null): NavItemConfig[] {
  if (role === null) {
    return NAV_ITEMS.filter((item) => PUBLIC_GUEST_PAGES.includes(item.id));
  }
  return NAV_ITEMS.filter((item) => item.id !== 'auth_portal' && item.allowedRoles.includes(role));
}

export function canAccessPage(role: UserRole | null, pageId: NavPageId): boolean {
  if (role === null) {
    return PUBLIC_GUEST_PAGES.includes(pageId);
  }
  if (pageId === 'auth_portal') {
    return false;
  }
  const page = NAV_ITEMS.find((item) => item.id === pageId);
  if (!page) {
    return false;
  }
  return page.allowedRoles.includes(role);
}

export function getDefaultPageForRole(role: UserRole | null): NavPageId {
  if (role === null) {
    return 'overview';
  }
  const def = getRoleDefinition(role);
  return canAccessPage(role, def.defaultPage) ? def.defaultPage : 'overview';
}

export function filterReports(
  reports: ProblemReport[],
  analyses: AIAnalysisRecord[],
  filters: {
    categoryId?: string;
    severity?: SeverityLevel | 'all';
    status?: ReportStatus | 'all';
  }
): ProblemReport[] {
  const analysisByReportId = new Map<string, AIAnalysisRecord>();
  for (const analysis of analyses) {
    analysisByReportId.set(analysis.report_id, analysis);
  }

  return reports.filter((report) => {
    if (filters.categoryId && filters.categoryId !== 'all' && report.category_id !== filters.categoryId) {
      return false;
    }
    if (filters.severity && filters.severity !== 'all') {
      const analysis = analysisByReportId.get(report.report_id);
      if (!analysis || analysis.severity_level !== filters.severity) {
        return false;
      }
    }
    if (filters.status && filters.status !== 'all' && report.current_status !== filters.status) {
      return false;
    }
    return true;
  });
}

export function filterSrsRequirements(
  query: string,
  moduleGroup: string
): SrsRequirement[] {
  const q = query.trim().toLowerCase();
  return SRS_REQUIREMENTS.filter((req) => {
    if (moduleGroup !== 'all' && req.moduleGroup !== moduleGroup) {
      return false;
    }
    if (!q) {
      return true;
    }
    return (
      req.id.toLowerCase().includes(q) ||
      req.title.bn.toLowerCase().includes(q) ||
      req.title.en.toLowerCase().includes(q) ||
      req.description.bn.toLowerCase().includes(q) ||
      req.description.en.toLowerCase().includes(q)
    );
  });
}
