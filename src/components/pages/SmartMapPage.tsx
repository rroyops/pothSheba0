import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  ExternalLink,
  Filter,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';
import {
  apiClient,
  type SmartMapReport,
  type SmartMapResponse,
} from '../../services/apiClient';
import type { NavPageId, ReportStatus, SeverityLevel, UserAccount } from '../../types/domain';
import { canAccessPage } from '../../utils/rbac';
import { LeafletSmartMap } from '../maps/LeafletSmartMap';

interface SmartMapPageProps {
  currentUser: UserAccount | null;
  initialSelectedReportId?: string | null;
  onSelectPage: (pageId: NavPageId) => void;
  onInspectReport: (reportId: string) => void;
}

const ALL_STATUSES: ReportStatus[] = [
  'submitted',
  'validated',
  'under_review',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];

const ALL_SEVERITIES: SeverityLevel[] = ['critical', 'high', 'medium', 'low'];

export function SmartMapPage({
  currentUser,
  initialSelectedReportId,
  onSelectPage,
  onInspectReport,
}: SmartMapPageProps) {
  const { language, t, pick } = useLanguage();
  const nf = new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US');

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');

  const [mapData, setMapData] = useState<SmartMapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    initialSelectedReportId ?? null
  );

  useEffect(() => {
    if (initialSelectedReportId) {
      setSelectedReportId(initialSelectedReportId);
    }
  }, [initialSelectedReportId]);

  const fetchMapReports = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiClient.getSmartMapReports({
        category_id: categoryFilter,
        severity: severityFilter,
        status: statusFilter,
        area: areaFilter,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        q: appliedSearch || undefined,
      });
      setMapData(data);
      setSelectedReportId((prev) => {
        if (!prev) return null;
        const stillExists =
          data.mappedReports.some((r) => r.report_id === prev) ||
          data.unmappedReports.some((r) => r.report_id === prev);
        return stillExists ? prev : null;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.tracking.errors.DEFAULT);
    } finally {
      setLoading(false);
    }
  }, [areaFilter, categoryFilter, severityFilter, statusFilter, dateFrom, dateTo, appliedSearch, t]);

  useEffect(() => {
    void fetchMapReports();
  }, [fetchMapReports]);

  const handleResetFilters = () => {
    setCategoryFilter('all');
    setSeverityFilter('all');
    setStatusFilter('all');
    setAreaFilter('all');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
    setAppliedSearch('');
    setSelectedReportId(null);
  };

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setAppliedSearch(searchQuery.trim());
  };

  const mappedReports = mapData?.mappedReports ?? [];
  const unmappedReports = mapData?.unmappedReports ?? [];
  const affectedAreas = mapData?.affectedAreas ?? [];
  const selectedReport: SmartMapReport | null =
    mappedReports.find((r) => r.report_id === selectedReportId) ??
    unmappedReports.find((r) => r.report_id === selectedReportId) ??
    null;

  const criticalHighCount =
    (mapData?.summary.bySeverity.critical ?? 0) + (mapData?.summary.bySeverity.high ?? 0);

  const canTrack = canAccessPage(currentUser?.role ?? null, 'track_reports');
  const canOpenMonitoring = canAccessPage(currentUser?.role ?? null, 'waterlogging_hazards');

  const maxAreaReports = Math.max(1, ...affectedAreas.map((a) => a.total_reports));

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-[#102A43]">
              {t.smartMap.pageTitle}
            </h2>
            <p className="text-sm text-slate-600">{t.smartMap.pageSubtitle}</p>
          </div>
          {canOpenMonitoring && (
            <button
              type="button"
              onClick={() => onSelectPage('waterlogging_hazards')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43] self-start whitespace-nowrap"
            >
              <AlertTriangle className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
              <span>{t.smartMap.openMonitoringBtn}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6]">
            <div className="text-xs font-medium text-slate-500">
              {t.smartMap.metrics.totalMatched}
            </div>
            <div className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1">
              {nf.format(mapData?.summary.totalMatched ?? 0)}
            </div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6]">
            <div className="text-xs font-medium text-slate-500">
              {t.smartMap.metrics.mappedPins}
            </div>
            <div className="text-2xl font-bold font-mono-tabular text-[#087A4B] mt-1">
              {nf.format(mapData?.summary.mappedCount ?? 0)}
            </div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6]">
            <div className="text-xs font-medium text-slate-500">
              {t.smartMap.metrics.unmappedCount}
            </div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-700 mt-1">
              {nf.format(mapData?.summary.unmappedCount ?? 0)}
            </div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6]">
            <div className="text-xs font-medium text-slate-500">
              {t.smartMap.metrics.criticalHigh}
            </div>
            <div className="text-2xl font-bold font-mono-tabular text-amber-700 mt-1">
              {nf.format(criticalHighCount)}
            </div>
          </div>
        </div>
      </section>

      {/* Filter Controls Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-[#102A43]">
            <Filter className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
            <span>{t.smartMap.filters.title}</span>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            data-testid="smart-map-reset-filters"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
            <span>{t.smartMap.filters.resetBtn}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          <div>
            <label htmlFor="sm-cat" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.smartMap.filters.categoryLabel}
            </label>
            <select
              id="sm-cat"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            >
              <option value="all">{t.smartMap.filters.allOption}</option>
              {(mapData?.categories ?? []).map((cat) => (
                <option key={cat.category_id} value={cat.category_id}>
                  {pick(cat.category_name)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sm-sev" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.smartMap.filters.severityLabel}
            </label>
            <select
              id="sm-sev"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            >
              <option value="all">{t.smartMap.filters.allOption}</option>
              {ALL_SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {t.severities[sev]}
                </option>
              ))}
              <option value="unclassified">{t.smartMap.filters.unclassifiedOption}</option>
            </select>
          </div>

          <div>
            <label htmlFor="sm-status" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.smartMap.filters.statusLabel}
            </label>
            <select
              id="sm-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            >
              <option value="all">{t.smartMap.filters.allOption}</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {t.statuses[st]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sm-area" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.smartMap.filters.areaLabel}
            </label>
            <select
              id="sm-area"
              data-testid="smart-map-area-filter"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            >
              <option value="all">{t.smartMap.filters.allOption}</option>
              {(mapData?.availableAreas ?? []).map((areaName) => (
                <option key={areaName} value={areaName}>
                  {areaName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sm-from" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.smartMap.filters.dateFromLabel}
            </label>
            <input
              id="sm-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            />
          </div>

          <div>
            <label htmlFor="sm-to" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.smartMap.filters.dateToLabel}
            </label>
            <input
              id="sm-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            />
          </div>

          <form onSubmit={handleSearchSubmit} className="flex flex-col">
            <label htmlFor="sm-q" className="block text-xs font-semibold text-slate-600 mb-1">
              {t.tracking.searchBtn}
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="sm-q"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.smartMap.filters.searchPlaceholder}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
              />
              <button
                type="submit"
                aria-label={t.tracking.searchBtn}
                className="h-9 px-2.5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white shrink-0"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Main Split View: Leaflet Map + Synchronized Report List & Most Affected Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5 bg-white border border-slate-200 rounded-xl p-5">
          <LeafletSmartMap
            reports={mappedReports}
            selectedReportId={selectedReportId}
            onSelectReport={(reportId) => setSelectedReportId(reportId)}
          />

          {/* Selected Report Inspection Card */}
          <div className="rounded-xl border border-slate-200 bg-[#F5F8F6] p-4 space-y-3">
            <div className="text-xs font-bold text-[#064E3B] uppercase tracking-wide">
              {t.smartMap.selectedReportHeading}
            </div>
            {!selectedReport ? (
              <p className="text-xs text-slate-600">{t.smartMap.selectPinHint}</p>
            ) : (
              <div className="space-y-3" data-testid="smart-map-selected-details">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono-tabular font-bold text-[#087A4B]">
                      {selectedReport.report_id} · {pick(selectedReport.category_name)}
                    </div>
                    <h3 className="text-base font-bold text-[#102A43] mt-0.5">
                      {selectedReport.title}
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-[#102A43]">
                    {t.statuses[selectedReport.current_status]}
                  </span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">
                  {selectedReport.description}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200">
                  <div>
                    <div className="text-slate-500 font-medium">{t.smartMap.coordsLabel}</div>
                    <div className="font-mono-tabular font-semibold text-[#102A43] mt-0.5">
                      {selectedReport.location.area_name} (
                      {selectedReport.location.latitude.toFixed(5)},{' '}
                      {selectedReport.location.longitude.toFixed(5)})
                    </div>
                    <div className="text-slate-600 mt-0.5">{selectedReport.location.address}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-medium">{t.smartMap.severityLabel}</div>
                    {selectedReport.latest_analysis ? (
                      <div className="font-semibold text-[#102A43] mt-0.5">
                        {t.severities[selectedReport.latest_analysis.severity_level]} ·{' '}
                        {t.priorities[selectedReport.latest_analysis.priority_level]} (
                        {nf.format(selectedReport.latest_analysis.priority_score)}/100)
                      </div>
                    ) : (
                      <div className="text-slate-600 mt-0.5">
                        {t.smartMap.unclassifiedBadge}
                      </div>
                    )}
                    <div className="text-slate-500 mt-0.5">
                      {t.smartMap.evidenceCountLabel}: {nf.format(selectedReport.evidence_count)} ·{' '}
                      {new Date(selectedReport.submitted_at).toLocaleString(
                        language === 'bn' ? 'bn-BD' : 'en-GB'
                      )}
                    </div>
                  </div>
                </div>

                {canTrack && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onInspectReport(selectedReport.report_id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.smartMap.viewTrackingBtn}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Most Affected Areas + Synchronized Report List */}
        <div className="lg:col-span-5 space-y-6">
          {/* Most Affected Areas Ranked Panel */}
          <section
            data-testid="smart-map-affected-areas"
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <div>
              <h3 className="text-base font-bold text-[#102A43] flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
                <span>{t.smartMap.affectedAreasTitle}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{t.smartMap.affectedAreasSubtitle}</p>
            </div>

            {affectedAreas.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600 text-center">
                {t.smartMap.affectedAreasEmpty}
              </div>
            ) : (
              <div className="space-y-2">
                {affectedAreas.slice(0, 6).map((areaItem) => {
                  const active = areaFilter === areaItem.area_name;
                  const pct = Math.round((areaItem.total_reports / maxAreaReports) * 100);
                  return (
                    <button
                      key={areaItem.area_name}
                      type="button"
                      onClick={() =>
                        setAreaFilter((prev) =>
                          prev === areaItem.area_name ? 'all' : areaItem.area_name
                        )
                      }
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                        active
                          ? 'border-[#087A4B] bg-[#F5F8F6] ring-1 ring-[#087A4B]'
                          : 'border-slate-200 bg-white hover:bg-[#F5F8F6]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#102A43] truncate">
                          {areaItem.area_name}
                        </span>
                        <span className="font-mono-tabular text-slate-600 shrink-0">
                          {nf.format(areaItem.total_reports)} {t.smartMap.totalIssuesLabel} ·{' '}
                          <span className="text-[#087A4B]">
                            {nf.format(areaItem.resolved_reports)} {t.smartMap.resolvedLabel}
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 rounded bg-[#F5F8F6] border border-slate-200 mt-1.5 overflow-hidden">
                        <div className="h-full bg-[#087A4B]" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Synchronized Report List */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#102A43]">{t.smartMap.listHeading}</h3>
              <span className="text-xs font-mono-tabular text-slate-500">
                {nf.format(mappedReports.length)}
              </span>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-24 rounded-lg bg-[#F5F8F6] border border-slate-200 animate-pulse"
                  />
                ))}
              </div>
            ) : mappedReports.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600 text-center">
                {t.smartMap.noMatches}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {mappedReports.map((rep) => {
                  const isSelected = rep.report_id === selectedReportId;
                  const sev = rep.latest_analysis?.severity_level ?? null;
                  return (
                    <button
                      key={rep.report_id}
                      type="button"
                      onClick={() => setSelectedReportId(rep.report_id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                        isSelected
                          ? 'border-[#087A4B] bg-[#F5F8F6] ring-1 ring-[#087A4B]'
                          : 'border-slate-200 bg-white hover:bg-[#F5F8F6]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono-tabular font-bold text-[#087A4B]">
                          {rep.report_id}
                        </span>
                        <span className="font-semibold text-slate-600">
                          {sev ? t.severities[sev] : t.smartMap.unclassifiedBadge} ·{' '}
                          {t.statuses[rep.current_status]}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[#102A43] mt-1">{rep.title}</div>
                      <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#087A4B] shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {pick(rep.category_name)} · {rep.location.area_name} (
                          {rep.location.latitude.toFixed(4)}, {rep.location.longitude.toFixed(4)})
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Unmapped Reports Notice (Never fabricate coordinates!) */}
            {unmappedReports.length > 0 && (
              <div
                data-testid="unmapped-reports-panel"
                className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {t.smartMap.unmappedTitle} ({nf.format(unmappedReports.length)})
                  </span>
                </div>
                <p className="text-xs text-amber-800">{t.smartMap.unmappedHint}</p>
                <div className="space-y-1.5">
                  {unmappedReports.map((rep) => (
                    <button
                      key={rep.report_id}
                      type="button"
                      onClick={() => setSelectedReportId(rep.report_id)}
                      className="w-full text-left p-2.5 rounded-lg bg-white border border-amber-200 text-xs hover:bg-amber-50/50"
                    >
                      <div className="font-mono-tabular font-semibold text-amber-900">
                        {rep.report_id} —{' '}
                        {rep.coordinate_issue === 'outside_bangladesh_bounds'
                          ? t.smartMap.outsideBoundsLabel
                          : t.smartMap.invalidCoordsLabel}
                      </div>
                      <div className="font-medium text-[#102A43]">{rep.title}</div>
                      <div className="text-slate-600 font-mono-tabular">
                        ({rep.location.latitude}, {rep.location.longitude}) · {rep.location.area_name}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

