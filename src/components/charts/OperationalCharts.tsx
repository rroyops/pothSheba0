import React, { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';
import type {
  AnalyticsAreaItemDto,
  AnalyticsIotSummaryDto,
  AnalyticsSummaryDto,
  TrendGranularity,
} from '../../services/apiClient';
import type { PriorityLevel, ReportStatus, SeverityLevel } from '../../types/domain';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyMessage?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  testId?: string;
}

export function ChartCard({
  title,
  subtitle,
  loading = false,
  error = null,
  onRetry,
  isEmpty = false,
  emptyMessage,
  headerRight,
  children,
  testId,
}: ChartCardProps) {
  const { t } = useLanguage();

  return (
    <section
      data-testid={testId}
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[#102A43] leading-snug">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>}
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      {loading ? (
        <div className="space-y-3 py-2" aria-busy="true" aria-label={t.analyticsPage.charts.loading}>
          <div className="h-4 w-1/3 bg-slate-200/80 rounded animate-pulse" />
          <div className="h-44 w-full bg-[#F5F8F6] border border-slate-200/70 rounded-lg animate-pulse" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="p-4 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-3"
        >
          <span>{error || t.analyticsPage.charts.error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-red-200 text-red-700 font-semibold hover:bg-red-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.analyticsPage.charts.retry}</span>
            </button>
          )}
        </div>
      ) : isEmpty ? (
        <div className="p-6 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600 text-center">
          {emptyMessage || t.analyticsPage.charts.empty}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

function formatTrendBucketLabel(
  bucket: string,
  granularity: TrendGranularity,
  language: 'bn' | 'en'
): string {
  const locale = language === 'bn' ? 'bn-BD' : 'en-GB';
  if (granularity === 'monthly' && /^\d{4}-\d{2}$/.test(bucket)) {
    const [year, month] = bucket.split('-').map(Number);
    const dt = new Date(Date.UTC(year, month - 1, 1));
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  }
  if (granularity === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(bucket)) {
    const [year, month, day] = bucket.split('-').map(Number);
    const dt = new Date(Date.UTC(year, month - 1, day));
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    }).format(dt);
  }
  return bucket;
}

interface ReportsTrendLineChartProps {
  trends: AnalyticsSummaryDto['trends_over_time'];
  granularity: TrendGranularity;
  onGranularityChange: (g: TrendGranularity) => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function ReportsTrendLineChart({
  trends,
  granularity,
  onGranularityChange,
  loading = false,
  error = null,
  onRetry,
}: ReportsTrendLineChartProps) {
  const { language, t } = useLanguage();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const nf = useMemo(
    () => new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US'),
    [language]
  );

  const width = 620;
  const height = 220;
  const pad = { top: 18, right: 20, bottom: 34, left: 38 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxY = Math.max(
    1,
    ...trends.map((d) => Math.max(d.submitted_count, d.resolved_count))
  );
  const yTicks = [0, Math.ceil(maxY / 2), maxY];

  const getX = (idx: number) => {
    if (trends.length <= 1) return pad.left + plotW / 2;
    return pad.left + (idx / (trends.length - 1)) * plotW;
  };
  const getY = (val: number) => pad.top + plotH - (val / maxY) * plotH;

  const submittedPoints = trends.map((d, i) => `${getX(i)},${getY(d.submitted_count)}`).join(' ');
  const resolvedPoints = trends.map((d, i) => `${getX(i)},${getY(d.resolved_count)}`).join(' ');

  const areaPath =
    trends.length > 0
      ? `M ${getX(0)},${pad.top + plotH} ${trends
          .map((d, i) => `L ${getX(i)},${getY(d.submitted_count)}`)
          .join(' ')} L ${getX(trends.length - 1)},${pad.top + plotH} Z`
      : '';

  const activePoint =
    activeIndex !== null && activeIndex >= 0 && activeIndex < trends.length
      ? trends[activeIndex]
      : null;

  const granularitySelector = (
    <div
      role="group"
      aria-label={t.analyticsPage.filters.granularityLabel}
      className="inline-flex items-center rounded-lg border border-slate-200 bg-[#F5F8F6] p-0.5 text-xs"
    >
      {(['daily', 'weekly', 'monthly'] as const).map((g) => {
        const active = granularity === g;
        return (
          <button
            key={g}
            type="button"
            data-testid={`trend-granularity-${g}`}
            onClick={() => onGranularityChange(g)}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
              active
                ? 'bg-[#087A4B] text-white'
                : 'text-slate-600 hover:text-[#102A43]'
            }`}
          >
            {t.analyticsPage.granularities[g]}
          </button>
        );
      })}
    </div>
  );

  return (
    <ChartCard
      testId="chart-reports-trend"
      title={t.analyticsPage.trendsTitle}
      subtitle={t.analyticsPage.trendsSubtitle}
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={trends.length === 0}
      emptyMessage={t.analyticsPage.emptyData}
      headerRight={granularitySelector}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#102A43] font-medium">
              <span className="w-3 h-0.5 bg-[#102A43] inline-block" aria-hidden="true" />
              {t.analyticsPage.submittedLegend}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#064E3B] font-medium">
              <span className="w-3 h-0.5 bg-[#087A4B] inline-block" aria-hidden="true" />
              {t.analyticsPage.resolvedLegend}
            </span>
          </div>
          {activePoint && (
            <div
              data-testid="trend-active-tooltip"
              className="font-mono-tabular text-[11px] bg-[#F5F8F6] border border-slate-200 rounded-md px-2.5 py-1 text-[#102A43]"
            >
              <span className="font-semibold">
                {formatTrendBucketLabel(activePoint.date, granularity, language)}
              </span>
              {' · '}
              {t.analyticsPage.submittedLegend}: {nf.format(activePoint.submitted_count)}
              {' · '}
              <span className="text-[#087A4B] font-semibold">
                {t.analyticsPage.resolvedLegend}: {nf.format(activePoint.resolved_count)}
              </span>
            </div>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[360px] h-auto select-none"
            role="img"
            aria-label={t.analyticsPage.trendsTitle}
            onMouseLeave={() => setActiveIndex(null)}
          >
            {yTicks.map((tick, idx) => {
              const y = getY(tick);
              return (
                <g key={`ytick-${idx}-${tick}`}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={pad.left + plotW}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748B"
                    className="font-mono-tabular"
                  >
                    {nf.format(tick)}
                  </text>
                </g>
              );
            })}

            {areaPath && <path d={areaPath} fill="#102A43" fillOpacity="0.06" />}

            {trends.length > 1 && (
              <>
                <polyline
                  fill="none"
                  stroke="#102A43"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={submittedPoints}
                />
                <polyline
                  fill="none"
                  stroke="#087A4B"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={resolvedPoints}
                />
              </>
            )}

            {activeIndex !== null && (
              <line
                x1={getX(activeIndex)}
                y1={pad.top}
                x2={getX(activeIndex)}
                y2={pad.top + plotH}
                stroke="#087A4B"
                strokeOpacity="0.35"
                strokeDasharray="3 2"
              />
            )}

            {trends.map((d, i) => {
              const x = getX(i);
              const showTickLabel =
                trends.length <= 7 ||
                i === 0 ||
                i === trends.length - 1 ||
                i % Math.ceil(trends.length / 6) === 0;
              const isActive = activeIndex === i;

              return (
                <g
                  key={d.date}
                  tabIndex={0}
                  onMouseEnter={() => setActiveIndex(i)}
                  onFocus={() => setActiveIndex(i)}
                  onBlur={() => setActiveIndex(null)}
                  className="cursor-pointer focus:outline-none"
                >
                  <rect
                    x={x - Math.max(12, plotW / Math.max(trends.length * 2, 2))}
                    y={pad.top}
                    width={Math.max(24, plotW / Math.max(trends.length, 1))}
                    height={plotH}
                    fill="transparent"
                  />
                  <circle
                    cx={x}
                    cy={getY(d.submitted_count)}
                    r={isActive ? 5 : 3.5}
                    fill="#102A43"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={x}
                    cy={getY(d.resolved_count)}
                    r={isActive ? 5 : 3.5}
                    fill="#087A4B"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  {showTickLabel && (
                    <text
                      x={x}
                      y={height - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#475569"
                      className="font-mono-tabular"
                    >
                      {formatTrendBucketLabel(d.date, granularity, language)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </ChartCard>
  );
}

const STATUS_STYLE: Record<ReportStatus, { color: string }> = {
  submitted: { color: '#64748B' },
  validated: { color: '#0284C7' },
  under_review: { color: '#D97706' },
  assigned: { color: '#0D9488' },
  in_progress: { color: '#102A43' },
  resolved: { color: '#087A4B' },
  rejected: { color: '#B91C1C' },
};

const ALL_STATUSES: ReportStatus[] = [
  'submitted',
  'validated',
  'under_review',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];

export function StatusDonutChart({
  byStatus,
  loading = false,
  error = null,
  onRetry,
}: {
  byStatus: Record<ReportStatus, number>;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const { language, t } = useLanguage();
  const [hoveredStatus, setHoveredStatus] = useState<ReportStatus | null>(null);
  const nf = useMemo(
    () => new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US'),
    [language]
  );

  const total = ALL_STATUSES.reduce((sum, st) => sum + (byStatus[st] ?? 0), 0);
  const size = 176;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 64;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const segments = ALL_STATUSES.map((st) => {
    const count = byStatus[st] ?? 0;
    const fraction = total > 0 ? count / total : 0;
    const arcLen = fraction * circumference;
    const offset = cumulativeOffset;
    cumulativeOffset += arcLen;
    return {
      status: st,
      count,
      pct: total > 0 ? Math.round(fraction * 100) : 0,
      arcLen,
      offset,
      color: STATUS_STYLE[st].color,
    };
  });

  const activeSeg = segments.find((s) => s.status === hoveredStatus) ?? null;

  return (
    <ChartCard
      testId="chart-status-donut"
      title={t.analyticsPage.charts.statusChartTitle}
      subtitle={t.analyticsPage.charts.statusChartSubtitle}
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={total === 0}
      emptyMessage={t.analyticsPage.charts.empty}
    >
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative shrink-0">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={t.analyticsPage.charts.statusChartTitle}
          >
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="22"
            />
            {segments.map((seg) =>
              seg.count > 0 ? (
                <circle
                  key={seg.status}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={hoveredStatus === seg.status ? 26 : 22}
                  strokeDasharray={`${seg.arcLen} ${circumference - seg.arcLen}`}
                  strokeDashoffset={-seg.offset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  onMouseEnter={() => setHoveredStatus(seg.status)}
                  onMouseLeave={() => setHoveredStatus(null)}
                  className="cursor-pointer transition-all"
                />
              ) : null
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
            <div className="text-2xl font-bold font-mono-tabular text-[#102A43]">
              {nf.format(activeSeg ? activeSeg.count : total)}
            </div>
            <div className="text-[11px] font-medium text-slate-500 leading-tight">
              {activeSeg
                ? t.statuses[activeSeg.status]
                : t.analyticsPage.charts.totalLabel}
            </div>
          </div>
        </div>

        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
          {segments.map((seg) => (
            <button
              key={seg.status}
              type="button"
              onMouseEnter={() => setHoveredStatus(seg.status)}
              onMouseLeave={() => setHoveredStatus(null)}
              onFocus={() => setHoveredStatus(seg.status)}
              onBlur={() => setHoveredStatus(null)}
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                hoveredStatus === seg.status
                  ? 'bg-[#F5F8F6] border-[#087A4B]'
                  : 'bg-white border-slate-200/80 hover:bg-[#F5F8F6]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                  aria-hidden="true"
                />
                <span className="font-medium text-[#102A43] truncate">
                  {t.statuses[seg.status]}
                </span>
              </span>
              <span className="font-mono-tabular text-slate-600 shrink-0">
                {nf.format(seg.count)} ({nf.format(seg.pct)}%)
              </span>
            </button>
          ))}
        </div>
      </div>
    </ChartCard>
  );
}

export function AreaRankingBarChart({
  areas,
  title,
  subtitle,
  onSelectArea,
  selectedArea,
  loading = false,
  error = null,
  onRetry,
  testId = 'chart-affected-areas',
}: {
  areas: Array<
    Pick<AnalyticsAreaItemDto, 'area_name' | 'total_reports' | 'resolved_reports'> & {
      critical_high_reports?: number;
    }
  >;
  title?: string;
  subtitle?: string;
  onSelectArea?: (areaName: string) => void;
  selectedArea?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
}) {
  const { language, t } = useLanguage();
  const nf = useMemo(
    () => new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US'),
    [language]
  );
  const topAreas = areas.slice(0, 8);
  const maxCount = Math.max(1, ...topAreas.map((a) => a.total_reports));

  return (
    <ChartCard
      testId={testId}
      title={title ?? t.analyticsPage.charts.areaChartTitle}
      subtitle={subtitle ?? t.analyticsPage.charts.areaChartSubtitle}
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={topAreas.length === 0}
      emptyMessage={t.analyticsPage.charts.empty}
    >
      <div className="space-y-3">
        {topAreas.map((item) => {
          const totalPct = Math.round((item.total_reports / maxCount) * 100);
          const resolvedPct = Math.round((item.resolved_reports / maxCount) * 100);
          const isSelected = selectedArea === item.area_name;
          return (
            <div key={item.area_name} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                {onSelectArea ? (
                  <button
                    type="button"
                    onClick={() => onSelectArea(item.area_name)}
                    className={`font-semibold text-left truncate hover:text-[#087A4B] ${
                      isSelected ? 'text-[#087A4B] underline underline-offset-2' : 'text-[#102A43]'
                    }`}
                  >
                    {item.area_name}
                  </button>
                ) : (
                  <span className="font-semibold text-[#102A43] truncate">{item.area_name}</span>
                )}
                <span className="font-mono-tabular text-slate-600 shrink-0">
                  {nf.format(item.total_reports)} ({nf.format(item.resolved_reports)}{' '}
                  {t.analyticsPage.resolvedSuffix})
                </span>
              </div>
              <div
                className="relative h-3 rounded bg-[#F5F8F6] border border-slate-200 overflow-hidden"
                aria-label={`${item.area_name}: ${item.total_reports}`}
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#102A43]/25"
                  style={{ width: `${totalPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#087A4B]"
                  style={{ width: `${resolvedPct}%` }}
                />
              </div>
            </div>
          );
        })}
        <div className="flex items-center gap-4 pt-1 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#102A43]/25 inline-block" />
            {t.analyticsPage.charts.totalLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#087A4B] inline-block" />
            {t.analyticsPage.charts.resolvedLabel}
          </span>
        </div>
      </div>
    </ChartCard>
  );
}

export function CategoryDistributionChart({
  byCategory,
  loading = false,
  error = null,
  onRetry,
}: {
  byCategory: AnalyticsSummaryDto['by_category'];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const { language, t, pick } = useLanguage();
  const nf = useMemo(
    () => new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US'),
    [language]
  );
  const maxCatCount = Math.max(1, ...byCategory.map((c) => c.count));

  return (
    <ChartCard
      testId="chart-category-breakdown"
      title={t.analyticsPage.categoryBreakdownTitle}
      subtitle={t.analyticsPage.charts.categoryChartSubtitle}
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={byCategory.length === 0}
      emptyMessage={t.analyticsPage.emptyData}
    >
      <div className="space-y-3">
        {byCategory.map((cat) => {
          const totalPct = Math.round((cat.count / maxCatCount) * 100);
          const resolvedPct = Math.round((cat.resolved_count / maxCatCount) * 100);
          return (
            <div key={cat.category_id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#102A43] truncate">{pick(cat.category_name)}</span>
                <span className="font-mono-tabular text-slate-600 shrink-0">
                  {nf.format(cat.count)} ({nf.format(cat.resolved_count)} {t.analyticsPage.resolvedSuffix})
                </span>
              </div>
              <div className="relative h-3 rounded bg-[#F5F8F6] overflow-hidden border border-slate-200">
                <div
                  className="absolute inset-y-0 left-0 bg-[#102A43]/25"
                  style={{ width: `${totalPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#087A4B]"
                  style={{ width: `${resolvedPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </ChartCard>
  );
}

const SEVERITY_ORDER: Array<SeverityLevel | 'unclassified'> = [
  'critical',
  'high',
  'medium',
  'low',
  'unclassified',
];
const PRIORITY_ORDER: Array<PriorityLevel | 'unclassified'> = [
  'p1_urgent',
  'p2_high',
  'p3_normal',
  'p4_low',
  'unclassified',
];

export function RiskBreakdownCharts({
  totalReports,
  bySeverity,
  byPriority,
  loading = false,
  error = null,
  onRetry,
}: {
  totalReports: number;
  bySeverity: Record<SeverityLevel | 'unclassified', number>;
  byPriority: Record<PriorityLevel | 'unclassified', number>;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const { language, t } = useLanguage();
  const nf = useMemo(
    () => new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US'),
    [language]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <ChartCard
        testId="chart-severity-breakdown"
        title={t.analyticsPage.severityBreakdownTitle}
        subtitle={t.analyticsPage.charts.severityChartSubtitle}
        loading={loading}
        error={error}
        onRetry={onRetry}
        isEmpty={totalReports === 0}
        emptyMessage={t.analyticsPage.emptyData}
      >
        <div className="space-y-2.5">
          {SEVERITY_ORDER.map((sev) => {
            const count = bySeverity[sev] ?? 0;
            const pct = totalReports > 0 ? Math.round((count / totalReports) * 100) : 0;
            const label =
              sev === 'unclassified' ? t.analyticsPage.unclassifiedLabel : t.severities[sev];
            const barClass =
              sev === 'critical'
                ? 'bg-[#B91C1C]'
                : sev === 'high'
                  ? 'bg-[#D97706]'
                  : sev === 'medium'
                    ? 'bg-[#0284C7]'
                    : sev === 'low'
                      ? 'bg-[#087A4B]'
                      : 'bg-slate-400';

            return (
              <div key={sev} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#102A43]">{label}</span>
                  <span className="font-mono-tabular text-slate-600">
                    {nf.format(count)} ({nf.format(pct)}%)
                  </span>
                </div>
                <div className="h-2.5 rounded bg-[#F5F8F6] overflow-hidden border border-slate-200">
                  <div className={`h-full ${barClass}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </ChartCard>

      <ChartCard
        testId="chart-priority-breakdown"
        title={t.analyticsPage.priorityBreakdownTitle}
        subtitle={t.analyticsPage.charts.priorityChartSubtitle}
        loading={loading}
        error={error}
        onRetry={onRetry}
        isEmpty={totalReports === 0}
        emptyMessage={t.analyticsPage.emptyData}
      >
        <div className="space-y-2.5">
          {PRIORITY_ORDER.map((prio) => {
            const count = byPriority[prio] ?? 0;
            const pct = totalReports > 0 ? Math.round((count / totalReports) * 100) : 0;
            const label =
              prio === 'unclassified' ? t.analyticsPage.unclassifiedLabel : t.priorities[prio];
            const barClass =
              prio === 'p1_urgent'
                ? 'bg-[#B91C1C]'
                : prio === 'p2_high'
                  ? 'bg-[#D97706]'
                  : prio === 'p3_normal'
                    ? 'bg-[#102A43]'
                    : prio === 'p4_low'
                      ? 'bg-[#087A4B]'
                      : 'bg-slate-400';

            return (
              <div key={prio} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#102A43]">{label}</span>
                  <span className="font-mono-tabular text-slate-600">
                    {nf.format(count)} ({nf.format(pct)}%)
                  </span>
                </div>
                <div className="h-2.5 rounded bg-[#F5F8F6] overflow-hidden border border-slate-200">
                  <div className={`h-full ${barClass}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </ChartCard>
    </div>
  );
}

export function MaintenancePerformanceChart({
  workload,
  loading = false,
  error = null,
  onRetry,
}: {
  workload: AnalyticsSummaryDto['maintenance_workload'];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const { language, t } = useLanguage();
  const nf = useMemo(
    () => new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US'),
    [language]
  );
  const maxAssignments = Math.max(1, ...workload.map((w) => w.total_assignments));

  return (
    <ChartCard
      testId="chart-maintenance-performance"
      title={t.analyticsPage.charts.maintenanceChartTitle}
      subtitle={t.analyticsPage.charts.maintenanceChartSubtitle}
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={workload.length === 0}
      emptyMessage={t.analyticsPage.noMaintenanceTeams}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#102A43] inline-block" />
            {t.analyticsPage.charts.assignedLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#0284C7] inline-block" />
            {t.analyticsPage.charts.completedLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#087A4B] inline-block" />
            {t.analyticsPage.charts.verifiedLabel}
          </span>
        </div>

        <div className="space-y-3">
          {workload.map((row) => {
            const totalW = Math.round((row.total_assignments / maxAssignments) * 100);
            const completedW = Math.round((row.completed_count / maxAssignments) * 100);
            const verifiedW = Math.round((row.verified_resolved_count / maxAssignments) * 100);
            const rate =
              row.total_assignments > 0
                ? Math.round((row.verified_resolved_count / row.total_assignments) * 100)
                : 0;

            return (
              <div key={row.user_id} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#102A43]">{row.full_name}</span>
                  <span className="font-mono-tabular text-slate-600">
                    {nf.format(row.verified_resolved_count)}/{nf.format(row.total_assignments)} ·{' '}
                    {t.analyticsPage.charts.rateLabel}: {nf.format(rate)}%
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="h-2 rounded bg-[#F5F8F6] overflow-hidden">
                    <div className="h-full bg-[#102A43]" style={{ width: `${totalW}%` }} />
                  </div>
                  <div className="h-2 rounded bg-[#F5F8F6] overflow-hidden">
                    <div className="h-full bg-[#0284C7]" style={{ width: `${completedW}%` }} />
                  </div>
                  <div className="h-2 rounded bg-[#F5F8F6] overflow-hidden">
                    <div className="h-full bg-[#087A4B]" style={{ width: `${verifiedW}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ChartCard>
  );
}

export function IotTelemetryChart({
  iotAnalytics,
  loading = false,
  error = null,
  onRetry,
}: {
  iotAnalytics: AnalyticsIotSummaryDto | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const { language, t } = useLanguage();
  const nf = useMemo(
    () => new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US'),
    [language]
  );

  const isEmpty =
    !iotAnalytics ||
    (iotAnalytics.total_sensors === 0 && iotAnalytics.total_readings === 0);

  const maxReadingsByType = Math.max(
    1,
    ...(iotAnalytics?.by_sensor_type.map((s) => s.reading_count) ?? [1])
  );
  const maxTrendReadings = Math.max(
    1,
    ...(iotAnalytics?.trend.map((tr) => tr.total_readings) ?? [1])
  );

  return (
    <ChartCard
      testId="chart-iot-telemetry"
      title={t.analyticsPage.charts.iotChartTitle}
      subtitle={t.analyticsPage.charts.iotChartSubtitle}
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={isEmpty}
      emptyMessage={t.analyticsPage.charts.noTelemetry}
    >
      {iotAnalytics && (
        <div className="space-y-5">
          {/* Top summary figures */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
              <div className="text-slate-500">{t.analyticsPage.charts.onlineLabel}</div>
              <div className="text-lg font-bold font-mono-tabular text-[#087A4B] mt-0.5">
                {nf.format(iotAnalytics.online_sensors)} / {nf.format(iotAnalytics.total_sensors)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
              <div className="text-slate-500">{t.analyticsPage.charts.readingsLabel}</div>
              <div className="text-lg font-bold font-mono-tabular text-[#102A43] mt-0.5">
                {nf.format(iotAnalytics.total_readings)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
              <div className="text-amber-900">{t.analyticsPage.charts.elevatedLabel}</div>
              <div className="text-lg font-bold font-mono-tabular text-amber-950 mt-0.5">
                {nf.format(iotAnalytics.elevated_or_critical_readings)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
              <div className="text-slate-500">
                {t.analyticsPage.charts.realSensorsLabel} /{' '}
                {t.analyticsPage.charts.simulatedSensorsLabel}
              </div>
              <div className="text-lg font-bold font-mono-tabular text-[#102A43] mt-0.5">
                {nf.format(iotAnalytics.real_sensors)} / {nf.format(iotAnalytics.simulated_sensors)}
              </div>
            </div>
          </div>

          {/* By sensor type */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-2.5">
              {iotAnalytics.by_sensor_type.map((item) => {
                const totalPct = Math.round((item.reading_count / maxReadingsByType) * 100);
                const elevatedPct = Math.round((item.elevated_count / maxReadingsByType) * 100);
                return (
                  <div key={item.sensor_type} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#102A43]">
                        {t.iotAi.sensorTypes[item.sensor_type]} ({nf.format(item.online_sensors)}/
                        {nf.format(item.total_sensors)} {t.analyticsPage.charts.onlineLabel})
                      </span>
                      <span className="font-mono-tabular text-slate-600">
                        {nf.format(item.reading_count)} ({nf.format(item.elevated_count)}{' '}
                        {t.analyticsPage.charts.elevatedLabel})
                      </span>
                    </div>
                    <div className="relative h-2.5 rounded bg-[#F5F8F6] border border-slate-200 overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 bg-[#102A43]/30"
                        style={{ width: `${totalPct}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 bg-[#D97706]"
                        style={{ width: `${elevatedPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Daily sensor reading volume */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#102A43]">
                {t.analyticsPage.charts.iotVolumeTrendTitle}
              </div>
              {iotAnalytics.trend.length === 0 ? (
                <div className="p-4 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-500 text-center">
                  {t.analyticsPage.charts.noTelemetry}
                </div>
              ) : (
                <div className="space-y-2">
                  {iotAnalytics.trend.slice(-6).map((pt) => (
                    <div key={pt.date} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between font-mono-tabular">
                        <span className="text-[#102A43]">
                          {formatTrendBucketLabel(pt.date, 'daily', language)}
                        </span>
                        <span className="text-slate-600">
                          {nf.format(pt.total_readings)} ({nf.format(pt.elevated_readings)}{' '}
                          {t.analyticsPage.charts.elevatedLabel})
                        </span>
                      </div>
                      <div className="relative h-2 rounded bg-[#F5F8F6] border border-slate-200 overflow-hidden">
                        <div
                          className="absolute inset-y-0 left-0 bg-[#087A4B]/30"
                          style={{
                            width: `${Math.round((pt.total_readings / maxTrendReadings) * 100)}%`,
                          }}
                        />
                        <div
                          className="absolute inset-y-0 left-0 bg-[#D97706]"
                          style={{
                            width: `${Math.round((pt.elevated_readings / maxTrendReadings) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </ChartCard>
  );
}
