import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Droplets,
  Filter,
  RotateCcw,
  Users,
} from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';
import {
  apiClient,
  type AnalyticsSummaryDto,
  type TrendGranularity,
} from '../../services/apiClient';
import type { ReportStatus } from '../../types/domain';
import {
  AreaRankingBarChart,
  CategoryDistributionChart,
  IotTelemetryChart,
  MaintenancePerformanceChart,
  ReportsTrendLineChart,
  RiskBreakdownCharts,
  StatusDonutChart,
} from '../charts/OperationalCharts';

const STATUS_OPTIONS: ReportStatus[] = [
  'submitted',
  'validated',
  'under_review',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];

export function AnalyticsPage() {
  const { language, t, pick } = useLanguage();
  const nf = new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US');

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [status, setStatus] = useState('all');
  const [area, setArea] = useState('all');
  const [granularity, setGranularity] = useState<TrendGranularity>('daily');

  const [data, setData] = useState<AnalyticsSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await apiClient.getAnalytics({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        category_id: categoryId,
        status,
        area,
        granularity,
      });
      setData(res.analytics);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.tracking.errors.DEFAULT);
    } finally {
      setLoading(false);
    }
  }, [area, categoryId, dateFrom, dateTo, granularity, status, t.tracking.errors.DEFAULT]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleToggleAreaFilter = (clickedArea: string) => {
    setArea((prev) => (prev === clickedArea ? 'all' : clickedArea));
  };

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-[#102A43] flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-[#087A4B]" aria-hidden="true" />
              <span>{t.analyticsPage.pageTitle}</span>
            </h2>
            <p className="text-sm text-slate-600">{t.analyticsPage.pageSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDateFrom('');
              setDateTo('');
              setCategoryId('all');
              setStatus('all');
              setArea('all');
              setGranularity('daily');
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43] self-start whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.analyticsPage.filters.resetBtn}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          <div>
            <label htmlFor="an-date-from" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.analyticsPage.filters.dateFromLabel}
            </label>
            <input
              id="an-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43]"
            />
          </div>

          <div>
            <label htmlFor="an-date-to" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.analyticsPage.filters.dateToLabel}
            </label>
            <input
              id="an-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43]"
            />
          </div>

          <div>
            <label htmlFor="an-category" className="block text-xs font-semibold text-slate-600 mb-1">
              <Filter className="w-3 h-3 inline mr-1" aria-hidden="true" />
              {t.analyticsPage.filters.categoryLabel}
            </label>
            <select
              id="an-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
            >
              <option value="all">{t.analyticsPage.filters.allOption}</option>
              {(data?.categories ?? []).map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {pick(c.category_name)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="an-status" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.analyticsPage.filters.statusLabel}
            </label>
            <select
              id="an-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
            >
              <option value="all">{t.analyticsPage.filters.allOption}</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {t.statuses[st]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="an-area" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.analyticsPage.filters.areaLabel}
            </label>
            <select
              id="an-area"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
            >
              <option value="all">{t.analyticsPage.filters.allOption}</option>
              {(data?.available_areas ?? []).map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            {t.analyticsPage.charts.retry}
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Grid */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500">{t.analyticsPage.kpis.totalReports}</div>
              <div
                data-testid="analytics-total-reports"
                className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1"
              >
                {nf.format(data.summary.total_reports)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500">{t.analyticsPage.kpis.openQueue}</div>
              <div className="text-2xl font-bold font-mono-tabular text-amber-900 mt-1">
                {nf.format(data.summary.open_reports)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500">{t.analyticsPage.kpis.assignedActive}</div>
              <div className="text-2xl font-bold font-mono-tabular text-sky-900 mt-1">
                {nf.format(data.summary.assigned_reports + data.summary.in_progress_reports)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs text-[#064E3B]">{t.analyticsPage.kpis.resolvedReports}</div>
              <div
                data-testid="analytics-resolved-reports"
                className="text-2xl font-bold font-mono-tabular text-[#087A4B] mt-1"
              >
                {nf.format(data.summary.resolved_reports)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500">{t.analyticsPage.kpis.resolutionRate}</div>
              <div className="text-2xl font-bold font-mono-tabular text-[#087A4B] mt-1">
                {nf.format(data.summary.resolution_rate_percent)}%
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500">{t.analyticsPage.kpis.avgPriority}</div>
              <div className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1">
                {data.summary.average_priority_score !== null
                  ? nf.format(data.summary.average_priority_score)
                  : '—'}
              </div>
            </div>
          </section>

          {/* 1. Reports Received vs Resolved + 2. Current Report Status Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7">
              <ReportsTrendLineChart
                trends={data.trends_over_time}
                granularity={granularity}
                onGranularityChange={setGranularity}
                loading={loading}
                error={errorMessage}
                onRetry={() => void loadAnalytics()}
              />
            </div>
            <div className="lg:col-span-5">
              <StatusDonutChart
                byStatus={data.by_status}
                loading={loading}
                error={errorMessage}
                onRetry={() => void loadAnalytics()}
              />
            </div>
          </div>

          {/* 3. Most Affected Areas + 4. Road Problem Categories */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AreaRankingBarChart
              areas={data.by_area}
              selectedArea={area === 'all' ? undefined : area}
              onSelectArea={handleToggleAreaFilter}
              loading={loading}
              error={errorMessage}
              onRetry={() => void loadAnalytics()}
            />
            <CategoryDistributionChart
              byCategory={data.by_category}
              loading={loading}
              error={errorMessage}
              onRetry={() => void loadAnalytics()}
            />
          </div>

          {/* 5. Severity & Priority Breakdown */}
          <RiskBreakdownCharts
            totalReports={data.summary.total_reports}
            bySeverity={data.by_severity}
            byPriority={data.by_priority}
            loading={loading}
            error={errorMessage}
            onRetry={() => void loadAnalytics()}
          />

          {/* 6. Maintenance Performance + Waterlogging/Hazard Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <MaintenancePerformanceChart
              workload={data.maintenance_workload}
              loading={loading}
              error={errorMessage}
              onRetry={() => void loadAnalytics()}
            />

            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#102A43] flex items-center gap-2">
                <Droplets className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
                <span>{t.analyticsPage.waterloggingHazardTitle}</span>
              </h3>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
                  <div className="text-slate-500">{t.analyticsPage.waterloggingReportsLabel}</div>
                  <div className="text-lg font-bold font-mono-tabular text-[#102A43] mt-0.5">
                    {nf.format(data.waterlogging_and_hazards.waterlogging_reports)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
                  <div className="text-slate-500">{t.analyticsPage.hazardReportsLabel}</div>
                  <div className="text-lg font-bold font-mono-tabular text-[#102A43] mt-0.5">
                    {nf.format(data.waterlogging_and_hazards.hazard_reports)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="text-amber-900">{t.analyticsPage.highCriticalLabel}</div>
                  <div className="text-lg font-bold font-mono-tabular text-amber-950 mt-0.5">
                    {nf.format(data.waterlogging_and_hazards.high_or_critical_reports)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
                  <div className="text-slate-500">{t.analyticsPage.waterReadingsLabel}</div>
                  <div className="text-lg font-bold font-mono-tabular text-[#102A43] mt-0.5">
                    {nf.format(data.waterlogging_and_hazards.water_depth_readings_total)} (
                    {nf.format(data.waterlogging_and_hazards.water_depth_elevated_or_critical)})
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs flex items-center justify-between">
                <span className="text-slate-600 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  {t.analyticsPage.hazardReadingsLabel}
                </span>
                <span className="font-bold font-mono-tabular text-[#102A43]">
                  {nf.format(data.waterlogging_and_hazards.hazard_sensor_readings_total)}
                </span>
              </div>

              {data.waterlogging_and_hazards.has_simulated_telemetry && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  {t.analyticsPage.simulatedDisclosure}
                </div>
              )}
            </section>
          </div>

          {/* 7. IoT Sensor Network & Reading Summary */}
          <IotTelemetryChart
            iotAnalytics={data.iot_analytics}
            loading={loading}
            error={errorMessage}
            onRetry={() => void loadAnalytics()}
          />

          {/* Maintenance Workload Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#102A43]">{t.analyticsPage.workloadTitle}</h3>
            </div>

            {data.maintenance_workload.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-600">
                {t.analyticsPage.noMaintenanceTeams}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F5F8F6] border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-4">{t.analyticsPage.workloadHeaders.teamMember}</th>
                      <th className="py-3 px-4">{t.analyticsPage.workloadHeaders.status}</th>
                      <th className="py-3 px-4">{t.analyticsPage.workloadHeaders.pending}</th>
                      <th className="py-3 px-4">{t.analyticsPage.workloadHeaders.inProgress}</th>
                      <th className="py-3 px-4">{t.analyticsPage.workloadHeaders.awaitingVerify}</th>
                      <th className="py-3 px-4">{t.analyticsPage.workloadHeaders.resolved}</th>
                      <th className="py-3 px-4">{t.analyticsPage.workloadHeaders.total}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.maintenance_workload.map((row) => (
                      <tr key={row.user_id} className="hover:bg-[#F5F8F6]/60">
                        <td className="py-3 px-4 font-semibold text-[#102A43]">{row.full_name}</td>
                        <td className="py-3 px-4">
                          {t.admin.accountStatuses[
                            row.account_status as 'active' | 'pending' | 'suspended'
                          ] ?? row.account_status}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular">
                          {nf.format(row.pending_count + row.accepted_count)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular">
                          {nf.format(row.in_progress_count)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular">
                          {nf.format(Math.max(0, row.completed_count - row.verified_resolved_count))}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular font-bold text-[#087A4B]">
                          {nf.format(row.verified_resolved_count)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular font-bold text-[#102A43]">
                          {nf.format(row.total_assignments)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

