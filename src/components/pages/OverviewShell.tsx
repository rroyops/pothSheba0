import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  History,
  MapPin,
  Radio,
  RefreshCw,
  Users,
} from 'lucide-react';
import maintenanceIllustrativeImg from '../../assets/images/contextual_road_maintenance_1796552862018.jpg';
import { NAV_ITEMS } from '../../config/navigation';
import { useLanguage } from '../../i18n/useLanguage';
import {
  apiClient,
  type AnalyticsSummaryDto,
  type DashboardKpiCardDto,
  type DashboardOverviewDto,
  type DashboardReportItemDto,
  type SmartMapResponse,
  type TrendGranularity,
} from '../../services/apiClient';
import type { NavPageId, SeverityLevel, UserRole } from '../../types/domain';
import { canAccessPage, getAccessibleNavItems, getRoleDefinition } from '../../utils/rbac';
import {
  AreaRankingBarChart,
  CategoryDistributionChart,
  IotTelemetryChart,
  MaintenancePerformanceChart,
  ReportsTrendLineChart,
  RiskBreakdownCharts,
  StatusDonutChart,
} from '../charts/OperationalCharts';

interface OverviewShellProps {
  activeRole: UserRole | null;
  authLoading?: boolean;
  onSelectPage: (pageId: NavPageId) => void;
  onInspectReport?: (reportId: string) => void;
}

function getSeverityStyle(severity: SeverityLevel | null): string {
  switch (severity) {
    case 'critical':
      return 'text-red-700 font-semibold';
    case 'high':
      return 'text-amber-700 font-semibold';
    case 'medium':
      return 'text-[#102A43] font-medium';
    case 'low':
      return 'text-slate-600 font-medium';
    default:
      return 'text-slate-500 font-normal';
  }
}

function getKpiAccent(kpi: DashboardKpiCardDto): {
  valueClass: string;
  iconClass: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
} {
  switch (kpi.key) {
    case 'waterlogging_reports':
    case 'hazard_high_risk':
    case 'unread_alerts':
      return {
        valueClass: 'text-[#102A43]',
        iconClass: 'text-amber-700',
        Icon: AlertTriangle,
      };
    case 'pending_inspection':
    case 'in_progress_tasks':
    case 'active_maintenance':
    case 'awaiting_assignment':
    case 'my_open_reports':
    case 'my_active_reports':
      return {
        valueClass: 'text-[#102A43]',
        iconClass: 'text-[#102A43]',
        Icon: Clock,
      };
    case 'iot_nodes_online':
    case 'registered_sensors':
      return {
        valueClass: 'text-[#064E3B]',
        iconClass: 'text-[#087A4B]',
        Icon: Radio,
      };
    case 'ingested_readings':
    case 'ai_analyses':
      return {
        valueClass: 'text-[#064E3B]',
        iconClass: 'text-[#087A4B]',
        Icon: Activity,
      };
    case 'resolved_reports':
    case 'my_resolved_reports':
    case 'completed_tasks':
      return {
        valueClass: 'text-[#064E3B]',
        iconClass: 'text-[#087A4B]',
        Icon: CheckCircle2,
      };
    case 'registered_users':
      return {
        valueClass: 'text-[#102A43]',
        iconClass: 'text-[#087A4B]',
        Icon: Users,
      };
    case 'audit_history_records':
      return {
        valueClass: 'text-[#102A43]',
        iconClass: 'text-[#087A4B]',
        Icon: History,
      };
    default:
      return {
        valueClass: 'text-[#102A43]',
        iconClass: 'text-[#087A4B]',
        Icon: FileText,
      };
  }
}

export function OverviewShell({
  activeRole,
  authLoading = false,
  onSelectPage,
  onInspectReport,
}: OverviewShellProps) {
  const { language, t, pick } = useLanguage();
  const nf = new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US');
  const roleDef = activeRole ? getRoleDefinition(activeRole) : null;
  const accessiblePages = getAccessibleNavItems(activeRole).filter((item) => item.id !== 'overview');

  const [overviewData, setOverviewData] = useState<DashboardOverviewDto | null>(null);
  const [guestMapData, setGuestMapData] = useState<SmartMapResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [granularity, setGranularity] = useState<TrendGranularity>('daily');
  const [chartsData, setChartsData] = useState<AnalyticsSummaryDto | null>(null);
  const [chartsLoading, setChartsLoading] = useState<boolean>(false);
  const [chartsError, setChartsError] = useState<string | null>(null);
  const [bannerImgHidden, setBannerImgHidden] = useState(false);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    if (activeRole !== null) {
      apiClient
        .getDashboardOverview()
        .then((res) => {
          if (cancelled) return;
          setOverviewData(res.overview);
          setGuestMapData(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setOverviewData(null);
          setError(err instanceof Error ? err.message : t.overview.loadError);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      apiClient
        .getSmartMapReports()
        .then((res) => {
          if (cancelled) return;
          setGuestMapData(res);
          setOverviewData(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setGuestMapData(null);
          setError(err instanceof Error ? err.message : t.overview.loadError);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeRole, authLoading, reloadNonce, t.overview.loadError]);

  const loadRoleCharts = useCallback(async () => {
    if (authLoading || activeRole === null) {
      setChartsData(null);
      setChartsLoading(false);
      setChartsError(null);
      return;
    }
    setChartsLoading(true);
    setChartsError(null);
    try {
      const res = await apiClient.getDashboardCharts({ granularity });
      setChartsData(res.charts);
    } catch (err) {
      setChartsError(err instanceof Error ? err.message : t.analyticsPage.charts.error);
    } finally {
      setChartsLoading(false);
    }
  }, [activeRole, authLoading, granularity, t.analyticsPage.charts.error]);

  useEffect(() => {
    void loadRoleCharts();
  }, [loadRoleCharts]);

  const scopeKey = overviewData ? overviewData.scope : 'guest_public_map';
  const scopeQueueMeta = t.overview.scopeQueues[scopeKey];

  const guestReportItems: DashboardReportItemDto[] = React.useMemo(() => {
    if (!guestMapData) return [];
    return [...guestMapData.mappedReports, ...guestMapData.unmappedReports]
      .slice(0, 8)
      .map((r) => ({
        kind: 'report',
        report_id: r.report_id,
        title: r.title,
        category_id: r.category_id,
        category_name: r.category_name,
        current_status: r.current_status,
        submitted_at: r.submitted_at,
        area_name: r.location.area_name,
        latitude: r.location.latitude,
        longitude: r.location.longitude,
        severity_level: r.latest_analysis?.severity_level ?? null,
        priority_score: r.latest_analysis?.priority_score ?? null,
        priority_level: r.latest_analysis?.priority_level ?? null,
        target_page: 'smart_map',
      }));
  }, [guestMapData]);

  const guestWaterloggingCount = React.useMemo(() => {
    if (!guestMapData) return 0;
    return [...guestMapData.mappedReports, ...guestMapData.unmappedReports].filter(
      (r) => r.category_id === 'cat_waterlogging'
    ).length;
  }, [guestMapData]);

  const activeItems = overviewData ? overviewData.items : guestReportItems;

  const renderKpiSecondaryText = (kpi: DashboardKpiCardDto): string | null => {
    if (kpi.secondary_value === undefined) return null;
    if (kpi.key === 'active_maintenance') {
      return `${nf.format(kpi.secondary_value)} ${t.overview.kpiSecondaryLabels.awaitingVerificationSuffix}`;
    }
    if (kpi.key === 'completed_tasks') {
      return `${nf.format(kpi.secondary_value)} ${t.overview.kpiSecondaryLabels.verifiedResolvedSuffix}`;
    }
    if (kpi.key === 'total_reports') {
      return `${nf.format(kpi.secondary_value)} ${t.overview.kpiSecondaryLabels.resolvedSuffix}`;
    }
    if (kpi.key === 'registered_sensors') {
      return `${nf.format(kpi.secondary_value)} ${t.overview.kpiSecondaryLabels.simulatedSuffix}`;
    }
    if (kpi.key === 'iot_nodes_online' && kpi.secondary_value > 0) {
      return `${nf.format(kpi.secondary_value)} ${t.overview.kpiSecondaryLabels.simulatedSuffix}`;
    }
    if (kpi.key === 'audit_history_records') {
      return `${nf.format(kpi.secondary_value)} ${t.overview.kpiSecondaryLabels.governanceLogsSuffix}`;
    }
    return null;
  };

  const totalPermittedDenominator =
    activeRole === null
      ? NAV_ITEMS.length
      : NAV_ITEMS.filter((item) => item.id !== 'auth_portal').length;

  const canReportIssue = canAccessPage(activeRole, 'report_issue');

  return (
    <div className="space-y-6">
      {/* Workspace Hero Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <p className="text-xs font-semibold text-[#087A4B]">
              {t.brand.name} · {t.brand.tagline}
            </p>
            <h2 className="text-2xl font-bold text-[#102A43] tracking-tight text-balance">
              {t.overview.heading}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{t.overview.subheading}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {canReportIssue ? (
              <button
                type="button"
                onClick={() => onSelectPage('report_issue')}
                className="px-4 py-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-sm font-semibold text-[#102A43] transition-colors whitespace-nowrap"
              >
                {t.header.primaryCtaReport}
              </button>
            ) : activeRole === null ? (
              <button
                type="button"
                onClick={() => onSelectPage('auth_portal')}
                className="px-4 py-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-sm font-semibold text-[#102A43] transition-colors whitespace-nowrap"
              >
                {t.overview.signInPromptBtn}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onSelectPage('smart_map')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <span>{t.overview.viewAllMap}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Active Role Responsibilities Strip */}
        <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <div className="text-xs font-semibold text-slate-500 mb-1">
              {t.overview.activeRoleLabel}: {roleDef ? pick(roleDef.name) : t.overview.guestRoleName}
            </div>
            <p className="text-sm text-[#102A43] leading-relaxed">
              {roleDef ? pick(roleDef.responsibilities) : t.overview.guestResponsibilities}
            </p>
            {!roleDef && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => onSelectPage('auth_portal')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold transition-colors"
                >
                  <span>{t.overview.signInPromptBtn}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1">
              {t.overview.permittedModulesLabel}
            </div>
            <div className="text-sm font-medium text-[#064E3B] font-mono-tabular">
              {nf.format(accessiblePages.length + 1)} / {nf.format(totalPermittedDenominator)}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <p className="text-sm text-red-800">{error || t.overview.loadError}</p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.overview.retryBtn}</span>
          </button>
        </div>
      )}

      {overviewData?.has_simulated_telemetry && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 text-xs text-amber-900">
          {t.overview.simulatedDisclosure}
        </div>
      )}

      {/* 4-Column Role-Aware Summary KPI Strip */}
      <section
        aria-label={language === 'bn' ? 'সারসংক্ষেপ সূচক' : 'Summary metrics'}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {loading || authLoading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={`kpi-skeleton-${idx}`}
              className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
            >
              <div className="h-3.5 w-32 bg-slate-200 rounded" />
              <div className="mt-4 h-8 w-16 bg-slate-200 rounded" />
            </div>
          ))
        ) : overviewData ? (
          overviewData.kpis.map((kpi) => {
            const { valueClass, iconClass, Icon } = getKpiAccent(kpi);
            const secondaryText = renderKpiSecondaryText(kpi);
            return (
              <div key={kpi.key} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs font-medium text-slate-500">
                  {t.overview.kpiLabels[kpi.key]}
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className={`text-3xl font-bold font-mono-tabular ${valueClass}`}>
                    {kpi.total !== undefined
                      ? `${nf.format(kpi.value)}/${nf.format(kpi.total)}`
                      : nf.format(kpi.value)}
                  </span>
                  <span className={`inline-flex items-center ${iconClass}`}>
                    <Icon className="w-4 h-4" aria-hidden={true} />
                  </span>
                </div>
                {secondaryText && (
                  <div className="mt-1.5 text-xs text-slate-500 font-mono-tabular">
                    {secondaryText}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {t.overview.metrics.totalReports}
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-3xl font-bold text-[#102A43] font-mono-tabular">
                  {nf.format(guestMapData?.summary.totalMatched ?? 0)}
                </span>
                <FileText className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {t.overview.metrics.waterloggingZones}
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-3xl font-bold text-[#102A43] font-mono-tabular">
                  {nf.format(guestWaterloggingCount)}
                </span>
                <AlertTriangle className="w-4 h-4 text-amber-700" aria-hidden="true" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {t.overview.metrics.resolvedIssues}
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-3xl font-bold text-[#064E3B] font-mono-tabular">
                  {nf.format(guestMapData?.summary.byStatus.resolved ?? 0)}
                </span>
                <CheckCircle2 className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {t.overview.metrics.mappedPins}
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-3xl font-bold text-[#064E3B] font-mono-tabular">
                  {nf.format(guestMapData?.summary.mappedCount ?? 0)}
                </span>
                <MapPin className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
              </div>
            </div>
          </>
        )}
      </section>

      {/* Role-Scoped Visual Analytics */}
      <section className="space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#102A43]">{t.overview.chartsSectionTitle}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{t.overview.chartsSectionSubtitle}</p>
        </div>

        {activeRole === null ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <StatusDonutChart
              byStatus={
                guestMapData?.summary.byStatus ?? {
                  submitted: 0,
                  validated: 0,
                  under_review: 0,
                  assigned: 0,
                  in_progress: 0,
                  resolved: 0,
                  rejected: 0,
                }
              }
              loading={loading}
              error={error}
              onRetry={() => setReloadNonce((n) => n + 1)}
            />
            <AreaRankingBarChart
              areas={guestMapData?.affectedAreas ?? []}
              loading={loading}
              error={error}
              onRetry={() => setReloadNonce((n) => n + 1)}
              onSelectArea={() => onSelectPage('smart_map')}
            />
          </div>
        ) : activeRole === 'citizen' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <ReportsTrendLineChart
                  trends={chartsData?.trends_over_time ?? []}
                  granularity={granularity}
                  onGranularityChange={setGranularity}
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
              <div className="lg:col-span-5">
                <StatusDonutChart
                  byStatus={
                    chartsData?.by_status ?? {
                      submitted: 0,
                      validated: 0,
                      under_review: 0,
                      assigned: 0,
                      in_progress: 0,
                      resolved: 0,
                      rejected: 0,
                    }
                  }
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
            </div>
            <AreaRankingBarChart
              testId="chart-citizen-nearby-areas"
              title={t.overview.nearbyAreasTitle}
              subtitle={t.overview.nearbyAreasSubtitle}
              areas={chartsData?.nearby_public_areas ?? []}
              loading={chartsLoading}
              error={chartsError}
              onRetry={() => void loadRoleCharts()}
            />
          </div>
        ) : activeRole === 'maintenance_team' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <ReportsTrendLineChart
                  trends={chartsData?.trends_over_time ?? []}
                  granularity={granularity}
                  onGranularityChange={setGranularity}
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
              <div className="lg:col-span-5">
                <StatusDonutChart
                  byStatus={
                    chartsData?.by_status ?? {
                      submitted: 0,
                      validated: 0,
                      under_review: 0,
                      assigned: 0,
                      in_progress: 0,
                      resolved: 0,
                      rejected: 0,
                    }
                  }
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8">
                <MaintenancePerformanceChart
                  workload={chartsData?.maintenance_workload ?? []}
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
              {!bannerImgHidden && (
                <figure className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                  <img
                    src={maintenanceIllustrativeImg}
                    alt={t.overview.maintenanceBannerTitle}
                    referrerPolicy="no-referrer"
                    onError={() => setBannerImgHidden(true)}
                    className="w-full h-44 object-cover"
                  />
                  <figcaption className="p-4 space-y-1">
                    <div className="text-xs font-bold text-[#102A43]">
                      {t.overview.maintenanceBannerTitle}
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {t.overview.maintenanceBannerCaption}
                    </p>
                  </figcaption>
                </figure>
              )}
            </div>
          </div>
        ) : activeRole === 'iot_data_team' ? (
          <div className="space-y-6">
            <IotTelemetryChart
              iotAnalytics={chartsData?.iot_analytics ?? null}
              loading={chartsLoading}
              error={chartsError}
              onRetry={() => void loadRoleCharts()}
            />
            {chartsData && (
              <RiskBreakdownCharts
                totalReports={chartsData.summary.total_reports}
                bySeverity={chartsData.by_severity}
                byPriority={chartsData.by_priority}
                loading={chartsLoading}
                error={chartsError}
                onRetry={() => void loadRoleCharts()}
              />
            )}
          </div>
        ) : activeRole === 'traffic_safety' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <ReportsTrendLineChart
                  trends={chartsData?.trends_over_time ?? []}
                  granularity={granularity}
                  onGranularityChange={setGranularity}
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
              <div className="lg:col-span-5">
                <AreaRankingBarChart
                  areas={chartsData?.by_area ?? []}
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
            </div>
            {chartsData && (
              <RiskBreakdownCharts
                totalReports={chartsData.summary.total_reports}
                bySeverity={chartsData.by_severity}
                byPriority={chartsData.by_priority}
                loading={chartsLoading}
                error={chartsError}
                onRetry={() => void loadRoleCharts()}
              />
            )}
            <IotTelemetryChart
              iotAnalytics={chartsData?.iot_analytics ?? null}
              loading={chartsLoading}
              error={chartsError}
              onRetry={() => void loadRoleCharts()}
            />
          </div>
        ) : (
          /* Municipal Authority & Administrator: Complete Operational Chart Suite */
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <ReportsTrendLineChart
                  trends={chartsData?.trends_over_time ?? []}
                  granularity={granularity}
                  onGranularityChange={setGranularity}
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
              <div className="lg:col-span-5">
                <StatusDonutChart
                  byStatus={
                    chartsData?.by_status ?? {
                      submitted: 0,
                      validated: 0,
                      under_review: 0,
                      assigned: 0,
                      in_progress: 0,
                      resolved: 0,
                      rejected: 0,
                    }
                  }
                  loading={chartsLoading}
                  error={chartsError}
                  onRetry={() => void loadRoleCharts()}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <AreaRankingBarChart
                areas={chartsData?.by_area ?? []}
                loading={chartsLoading}
                error={chartsError}
                onRetry={() => void loadRoleCharts()}
              />
              <CategoryDistributionChart
                byCategory={chartsData?.by_category ?? []}
                loading={chartsLoading}
                error={chartsError}
                onRetry={() => void loadRoleCharts()}
              />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <MaintenancePerformanceChart
                workload={chartsData?.maintenance_workload ?? []}
                loading={chartsLoading}
                error={chartsError}
                onRetry={() => void loadRoleCharts()}
              />
              <IotTelemetryChart
                iotAnalytics={chartsData?.iot_analytics ?? null}
                loading={chartsLoading}
                error={chartsError}
                onRetry={() => void loadRoleCharts()}
              />
            </div>
          </div>
        )}
      </section>

      {/* Role-Scoped Live Data Table + Quick Role Jump */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Table */}
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#102A43]">{scopeQueueMeta.title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{scopeQueueMeta.subtitle}</p>
            </div>
          </div>

          {loading || authLoading ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.overview.loadingLabel}</div>
          ) : activeItems.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="text-sm font-semibold text-[#102A43]">{scopeQueueMeta.emptyTitle}</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {scopeQueueMeta.emptyBody}
              </p>
              {scopeQueueMeta.emptyCtaLabel && scopeQueueMeta.emptyCtaPage && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectPage(scopeQueueMeta.emptyCtaPage!)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold transition-colors"
                  >
                    <span>{scopeQueueMeta.emptyCtaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          ) : overviewData?.queue_type === 'sensors' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F5F8F6] text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.sensorId}</th>
                    <th className="py-3 px-4">{t.overview.tableHeaders.sensorTypeOrigin}</th>
                    <th className="py-3 px-4">{t.overview.tableHeaders.location}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.lastReading}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.status}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t.overview.tableHeaders.action}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {activeItems.map((item) => {
                    if (item.kind !== 'sensor') return null;
                    return (
                      <tr key={item.sensor_id} className="hover:bg-[#F5F8F6]/60 transition-colors">
                        <td className="py-3 px-4 font-mono-tabular text-xs font-medium text-[#102A43] whitespace-nowrap">
                          {item.sensor_id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#102A43] leading-snug">
                            {t.iotAi.sensorTypes[item.sensor_type]}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {t.iotAi.telemetryOrigins[item.telemetry_origin]}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div className="font-medium text-[#102A43]">{item.area_name}</div>
                          <div className="font-mono-tabular text-slate-500 mt-0.5">
                            {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono-tabular text-[#102A43] whitespace-nowrap">
                          {item.last_reading
                            ? `${item.last_reading.value} ${item.last_reading.unit}`
                            : t.overview.noReadingLabel}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap text-[#102A43]">
                          {t.iotAi.sensorStatuses[item.sensor_status]}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectPage(item.target_page)}
                            className="text-xs font-semibold text-[#087A4B] hover:text-[#064E3B] underline underline-offset-2"
                          >
                            {t.overview.inspectAction}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : overviewData?.queue_type === 'assignments' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F5F8F6] text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.id}</th>
                    <th className="py-3 px-4">{t.overview.tableHeaders.issue}</th>
                    <th className="py-3 px-4">{t.overview.tableHeaders.location}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.severity}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.assignmentStatus}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t.overview.tableHeaders.action}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {activeItems.map((item) => {
                    if (item.kind !== 'assignment') return null;
                    return (
                      <tr key={item.assignment_id} className="hover:bg-[#F5F8F6]/60 transition-colors">
                        <td className="py-3 px-4 font-mono-tabular text-xs font-medium text-[#102A43] whitespace-nowrap">
                          <div>{item.report_id}</div>
                          <div className="text-[11px] text-slate-500">{item.assignment_id}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#102A43] leading-snug">{item.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {pick(item.category_name)} · {t.overview.dueDatePrefix}: {item.due_date}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div className="font-medium text-[#102A43]">{item.area_name}</div>
                          <div className="font-mono-tabular text-slate-500 mt-0.5">
                            {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                          </div>
                        </td>
                        <td
                          className={`py-3 px-4 text-xs whitespace-nowrap ${getSeverityStyle(
                            item.severity_level
                          )}`}
                        >
                          {item.severity_level
                            ? t.severities[item.severity_level]
                            : t.overview.awaitingAiLabel}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap text-[#102A43]">
                          <div className="font-medium">
                            {t.maintenanceQueue.assignmentStatuses[item.assignment_status]}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {t.statuses[item.report_status]}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectPage(item.target_page)}
                            className="text-xs font-semibold text-[#087A4B] hover:text-[#064E3B] underline underline-offset-2"
                          >
                            {t.overview.inspectAction}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F5F8F6] text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.id}</th>
                    <th className="py-3 px-4">{t.overview.tableHeaders.issue}</th>
                    <th className="py-3 px-4">{t.overview.tableHeaders.location}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.severity}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.overview.tableHeaders.status}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t.overview.tableHeaders.action}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {activeItems.map((item) => {
                    if (item.kind !== 'report') return null;
                    return (
                      <tr key={item.report_id} className="hover:bg-[#F5F8F6]/60 transition-colors">
                        <td className="py-3 px-4 font-mono-tabular text-xs font-medium text-[#102A43] whitespace-nowrap">
                          {item.report_id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#102A43] leading-snug">{item.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {pick(item.category_name)}
                            {item.priority_level ? ` · ${t.priorities[item.priority_level]}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div className="font-medium text-[#102A43]">{item.area_name}</div>
                          <div className="font-mono-tabular text-slate-500 mt-0.5">
                            {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                          </div>
                        </td>
                        <td
                          className={`py-3 px-4 text-xs whitespace-nowrap ${getSeverityStyle(
                            item.severity_level
                          )}`}
                        >
                          {item.severity_level
                            ? t.severities[item.severity_level]
                            : t.overview.awaitingAiLabel}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap text-[#102A43]">
                          <span className="inline-flex items-center gap-1">
                            {item.current_status === 'resolved' && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                            )}
                            {t.statuses[item.current_status]}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              if (item.target_page === 'track_reports' && onInspectReport) {
                                onInspectReport(item.report_id);
                              } else {
                                onSelectPage(item.target_page);
                              }
                            }}
                            className="text-xs font-semibold text-[#087A4B] hover:text-[#064E3B] underline underline-offset-2"
                          >
                            {t.overview.inspectAction}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Role-Authorized Quick Routes */}
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-bold text-[#102A43] mb-3">{t.overview.quickJumpTitle}</h3>
          <div className="divide-y divide-slate-200">
            {accessiblePages.map((page) => (
              <button
                key={page.id}
                type="button"
                onClick={() => onSelectPage(page.id)}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F5F8F6] px-2 -mx-2 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#102A43] truncate">
                    {pick(page.label)}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {pick(page.description)}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#087A4B] shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

