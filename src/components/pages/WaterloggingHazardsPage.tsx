import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Droplets,
  MapPin,
  Radio,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';
import {
  apiClient,
  type AlertRecordDto,
  type HazardMonitorResponse,
  type SmartMapReport,
  type WaterloggingMonitorResponse,
} from '../../services/apiClient';
import type { NavPageId, SeverityLevel, UserAccount } from '../../types/domain';

export type MonitoringSubTab = 'waterlogging' | 'hazards' | 'alerts';

interface WaterloggingHazardsPageProps {
  currentUser: UserAccount;
  initialTab?: MonitoringSubTab;
  onSelectPage: (pageId: NavPageId) => void;
  onViewReportOnMap: (reportId: string) => void;
  onAlertsMutated: () => void;
}

const ALERT_EVALUATE_ROLES = ['municipal_authority', 'traffic_safety', 'administrator'];
const SEVERITY_OPTIONS: SeverityLevel[] = ['critical', 'high', 'medium', 'low'];

export function WaterloggingHazardsPage({
  currentUser,
  initialTab = 'waterlogging',
  onViewReportOnMap,
  onAlertsMutated,
}: WaterloggingHazardsPageProps) {
  const { language, t, pick } = useLanguage();
  const [activeTab, setActiveTab] = useState<MonitoringSubTab>(initialTab);

  // FR18 Waterlogging state
  const [waterData, setWaterData] = useState<WaterloggingMonitorResponse | null>(null);
  const [waterLoading, setWaterLoading] = useState(true);

  // FR19 Hazard state + filters
  const [hazardCategory, setHazardCategory] = useState<string>('all');
  const [hazardSeverity, setHazardSeverity] = useState<string>('all');
  const [hazardData, setHazardData] = useState<HazardMonitorResponse | null>(null);
  const [hazardLoading, setHazardLoading] = useState(true);

  // FR22 Alerts state
  const [alerts, setAlerts] = useState<AlertRecordDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isRecipientRole, setIsRecipientRole] = useState(false);
  const [alertsFilterUnread, setAlertsFilterUnread] = useState(false);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [allReportsForEval, setAllReportsForEval] = useState<SmartMapReport[]>([]);
  const [evalReportId, setEvalReportId] = useState<string>('');
  const [evaluating, setEvaluating] = useState(false);
  const [evalNotice, setEvalNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadWaterlogging = useCallback(async () => {
    setWaterLoading(true);
    try {
      const data = await apiClient.getWaterloggingMonitor();
      setWaterData(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.tracking.errors.DEFAULT);
    } finally {
      setWaterLoading(false);
    }
  }, [t]);

  const loadHazards = useCallback(async () => {
    setHazardLoading(true);
    try {
      const data = await apiClient.getHazardMonitor({
        category_id: hazardCategory,
        severity: hazardSeverity,
      });
      setHazardData(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.tracking.errors.DEFAULT);
    } finally {
      setHazardLoading(false);
    }
  }, [hazardCategory, hazardSeverity, t]);

  const loadAlerts = useCallback(async () => {
    setAlertsLoading(true);
    try {
      const data = await apiClient.listAlerts({
        unread_only: alertsFilterUnread,
        limit: 80,
      });
      setAlerts(data.alerts);
      setUnreadCount(data.unreadCount);
      setIsRecipientRole(data.isAlertRecipientRole);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.tracking.errors.DEFAULT);
    } finally {
      setAlertsLoading(false);
    }
  }, [alertsFilterUnread, t]);

  const canEvaluateAlerts = ALERT_EVALUATE_ROLES.includes(currentUser.role);

  useEffect(() => {
    void loadWaterlogging();
  }, [loadWaterlogging]);

  useEffect(() => {
    void loadHazards();
  }, [loadHazards]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  useEffect(() => {
    if (!canEvaluateAlerts) return;
    apiClient
      .getSmartMapReports()
      .then((res) => {
        const combined = [...res.mappedReports, ...res.unmappedReports];
        setAllReportsForEval(combined);
        if (combined.length > 0) {
          setEvalReportId((prev) => prev || combined[0].report_id);
        }
      })
      .catch(() => {
        // Non-critical list fetch
      });
  }, [canEvaluateAlerts]);

  const handleToggleAlertRead = async (alert: AlertRecordDto) => {
    try {
      const res = await apiClient.markAlertRead(alert.alert_id, !alert.is_read);
      setUnreadCount(res.unreadCount);
      await loadAlerts();
      onAlertsMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.tracking.errors.DEFAULT);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await apiClient.markAllAlertsRead();
      setUnreadCount(res.unreadCount);
      await loadAlerts();
      onAlertsMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.tracking.errors.DEFAULT);
    }
  };

  const handleEvaluateReportAlerts = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!evalReportId) return;
    setEvaluating(true);
    setEvalNotice(null);
    setErrorMsg(null);
    try {
      const res = await apiClient.evaluateReportAlerts(evalReportId);
      setUnreadCount(res.unreadCount);
      setEvalNotice(
        res.createdCount > 0
          ? `${t.monitoringAlerts.alerts.evaluateSuccess} (+${res.createdCount})`
          : t.monitoringAlerts.alerts.evaluateNoNew
      );
      await loadAlerts();
      onAlertsMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.tracking.errors.DEFAULT);
    } finally {
      setEvaluating(false);
    }
  };

  const thresholdBadgeClass = (level: 'normal' | 'elevated' | 'critical') => {
    if (level === 'critical') return 'bg-red-50 text-red-800 border-red-200';
    if (level === 'elevated') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-emerald-50 text-[#064E3B] border-emerald-200';
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Tabs */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-[#102A43]">
            {t.monitoringAlerts.pageTitle}
          </h2>
          <p className="text-sm text-slate-600">{t.monitoringAlerts.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('waterlogging')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'waterlogging'
                ? 'bg-[#087A4B] text-white'
                : 'bg-[#F5F8F6] text-[#102A43] hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.monitoringAlerts.tabs.waterlogging}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('hazards')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'hazards'
                ? 'bg-[#087A4B] text-white'
                : 'bg-[#F5F8F6] text-[#102A43] hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.monitoringAlerts.tabs.hazards}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'alerts'
                ? 'bg-[#087A4B] text-white'
                : 'bg-[#F5F8F6] text-[#102A43] hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {t.monitoringAlerts.tabs.alerts} ({unreadCount})
            </span>
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: Waterlogging Monitoring (FR18) */}
      {activeTab === 'waterlogging' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#102A43]">
                  {t.monitoringAlerts.waterlogging.heading}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  {t.monitoringAlerts.waterlogging.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadWaterlogging()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43] self-start"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                <span>{t.monitoringAlerts.waterlogging.refreshBtn}</span>
              </button>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
              {t.monitoringAlerts.waterlogging.simulatedBanner}
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F5F8F6] p-4 space-y-2">
              <div className="text-xs font-bold text-[#102A43]">
                {t.monitoringAlerts.waterlogging.thresholdTitle}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-medium">
                <div className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[#064E3B]">
                  {t.monitoringAlerts.waterlogging.thresholdNormal}
                </div>
                <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900">
                  {t.monitoringAlerts.waterlogging.thresholdElevated}
                </div>
                <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-red-800">
                  {t.monitoringAlerts.waterlogging.thresholdCritical}
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Waterlogging Reports */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold text-[#102A43]">
                  {t.monitoringAlerts.waterlogging.reportsHeading}
                </h4>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {waterData?.reports.length ?? 0}
                </span>
              </div>

              {waterLoading ? (
                <div className="h-32 rounded-xl bg-[#F5F8F6] animate-pulse" />
              ) : (waterData?.reports.length ?? 0) === 0 ? (
                <div className="p-6 rounded-xl bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600 text-center">
                  {t.monitoringAlerts.waterlogging.noReports}
                </div>
              ) : (
                <div className="space-y-3">
                  {waterData!.reports.map((rep) => (
                    <div
                      key={rep.report_id}
                      className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono-tabular font-bold text-[#087A4B]">
                          {rep.report_id}
                        </span>
                        <span className="font-semibold text-slate-700">
                          {rep.latest_analysis
                            ? t.severities[rep.latest_analysis.severity_level]
                            : t.smartMap.unclassifiedBadge}{' '}
                          · {t.statuses[rep.current_status]}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[#102A43]">{rep.title}</div>
                      <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                          {rep.location.area_name} ({rep.location.latitude.toFixed(4)},{' '}
                          {rep.location.longitude.toFixed(4)})
                        </span>
                        {rep.coordinate_valid && (
                          <button
                            type="button"
                            onClick={() => onViewReportOnMap(rep.report_id)}
                            className="text-[#087A4B] hover:underline font-semibold"
                          >
                            {t.monitoringAlerts.alerts.viewOnMapBtn}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Water Depth IoT Sensors */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold text-[#102A43]">
                  {t.monitoringAlerts.waterlogging.sensorsHeading}
                </h4>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {waterData?.sensors.length ?? 0}
                </span>
              </div>

              {waterLoading ? (
                <div className="h-32 rounded-xl bg-[#F5F8F6] animate-pulse" />
              ) : (waterData?.sensors.length ?? 0) === 0 ? (
                <div className="p-6 rounded-xl bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600 text-center">
                  {t.monitoringAlerts.waterlogging.noSensors}
                </div>
              ) : (
                <div className="space-y-3">
                  {waterData!.sensors.map((sensor) => (
                    <div
                      key={sensor.sensor_id}
                      className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-tabular text-xs font-bold text-[#102A43]">
                          {sensor.sensor_id}
                        </span>
                        <span className="px-2 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-semibold text-[#064E3B]">
                          {t.iotAi.telemetryOrigins[sensor.telemetry_origin]}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {sensor.area_name} · {sensor.address}
                      </div>
                      {sensor.last_reading ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200 text-xs">
                          <span className="font-mono-tabular font-bold text-[#102A43]">
                            {sensor.last_reading.value} {sensor.last_reading.unit}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${thresholdBadgeClass(
                              sensor.last_reading.threshold_level
                            )}`}
                          >
                            {t.monitoringAlerts.thresholdLevels[sensor.last_reading.threshold_level]}
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">{t.iotAi.noReadingYet}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Recent Water Depth Telemetry Readings */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h4 className="text-base font-bold text-[#102A43]">
              {t.monitoringAlerts.waterlogging.readingsHeading}
            </h4>
            {(waterData?.readings.length ?? 0) === 0 ? (
              <div className="p-5 rounded-xl bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600 text-center">
                {t.monitoringAlerts.waterlogging.noReadings}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">{t.iotAi.sensorIdLabel}</th>
                      <th className="py-2 pr-3 font-semibold">{t.reportForm.areaLabel}</th>
                      <th className="py-2 pr-3 font-semibold">{t.iotAi.valueLabel}</th>
                      <th className="py-2 pr-3 font-semibold">{t.iotAi.sourceTypeLabel}</th>
                      <th className="py-2 font-semibold">{t.monitoringAlerts.waterlogging.thresholdTitle}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {waterData!.readings.map((rd) => (
                      <tr key={rd.reading_id}>
                        <td className="py-2.5 pr-3 font-mono-tabular font-semibold text-[#102A43]">
                          {rd.sensor_id}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">{rd.area_name}</td>
                        <td className="py-2.5 pr-3 font-mono-tabular font-bold text-[#102A43]">
                          {rd.value} {rd.unit}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="px-2 py-0.5 rounded border border-slate-200 bg-[#F5F8F6] font-semibold">
                            {t.iotAi.telemetryOrigins[rd.telemetry_origin]}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded border font-semibold ${thresholdBadgeClass(
                              rd.threshold_level
                            )}`}
                          >
                            {t.monitoringAlerts.thresholdLevels[rd.threshold_level]}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Hazard Monitoring (FR19) */}
      {activeTab === 'hazards' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-[#102A43]">
                  {t.monitoringAlerts.hazards.heading}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  {t.monitoringAlerts.hazards.subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
                <div>
                  <label
                    htmlFor="haz-cat"
                    className="block text-xs font-semibold text-slate-600 mb-1"
                  >
                    {t.monitoringAlerts.hazards.filterCategoryLabel}
                  </label>
                  <select
                    id="haz-cat"
                    value={hazardCategory}
                    onChange={(e) => setHazardCategory(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
                  >
                    <option value="all">{t.monitoringAlerts.hazards.allOption}</option>
                    {(hazardData?.categories ?? []).map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        {pick(c.category_name)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="haz-sev"
                    className="block text-xs font-semibold text-slate-600 mb-1"
                  >
                    {t.monitoringAlerts.hazards.filterSeverityLabel}
                  </label>
                  <select
                    id="haz-sev"
                    value={hazardSeverity}
                    onChange={(e) => setHazardSeverity(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
                  >
                    <option value="all">{t.smartMap.filters.allOption}</option>
                    {SEVERITY_OPTIONS.map((sev) => (
                      <option key={sev} value={sev}>
                        {t.severities[sev]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-[#F5F8F6] text-xs text-slate-700 space-y-1">
              <div className="font-semibold text-[#102A43]">
                {t.monitoringAlerts.hazards.inferredNotice}
              </div>
              <div className="text-slate-600">{t.monitoringAlerts.hazards.thresholdsTitle}</div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold text-[#102A43]">
                  {t.monitoringAlerts.hazards.reportsHeading}
                </h4>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {hazardData?.reports.length ?? 0}
                </span>
              </div>

              {hazardLoading ? (
                <div className="h-32 rounded-xl bg-[#F5F8F6] animate-pulse" />
              ) : (hazardData?.reports.length ?? 0) === 0 ? (
                <div className="p-6 rounded-xl bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600 text-center">
                  {t.monitoringAlerts.hazards.noReports}
                </div>
              ) : (
                <div className="space-y-3">
                  {hazardData!.reports.map((rep) => (
                    <div
                      key={rep.report_id}
                      className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono-tabular font-bold text-[#087A4B]">
                          {rep.report_id} · {pick(rep.category_name)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            rep.is_inferred
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-red-200 bg-red-50 text-red-800'
                          }`}
                        >
                          {rep.is_inferred
                            ? t.monitoringAlerts.hazards.originInferredBadge
                            : t.monitoringAlerts.hazards.originReportedBadge}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[#102A43]">{rep.title}</div>
                      <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {rep.location.area_name} ·{' '}
                          {rep.latest_analysis
                            ? `${t.severities[rep.latest_analysis.severity_level]} (${rep.latest_analysis.priority_score}/100)`
                            : t.smartMap.unclassifiedBadge}
                        </span>
                        {rep.coordinate_valid && (
                          <button
                            type="button"
                            onClick={() => onViewReportOnMap(rep.report_id)}
                            className="text-[#087A4B] hover:underline font-semibold"
                          >
                            {t.monitoringAlerts.alerts.viewOnMapBtn}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold text-[#102A43]">
                  {t.monitoringAlerts.hazards.sensorsHeading}
                </h4>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {hazardData?.sensors.length ?? 0}
                </span>
              </div>

              {hazardLoading ? (
                <div className="h-32 rounded-xl bg-[#F5F8F6] animate-pulse" />
              ) : (hazardData?.sensors.length ?? 0) === 0 ? (
                <div className="p-6 rounded-xl bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600 text-center">
                  {t.monitoringAlerts.hazards.noSensors}
                </div>
              ) : (
                <div className="space-y-3">
                  {hazardData!.sensors.map((sensor) => (
                    <div
                      key={sensor.sensor_id}
                      className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono-tabular font-bold text-[#102A43] inline-flex items-center gap-1.5">
                          <Radio className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                          {sensor.sensor_id} · {t.iotAi.sensorTypes[sensor.sensor_type]}
                        </span>
                        <span className="px-2 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-semibold">
                          {t.iotAi.telemetryOrigins[sensor.telemetry_origin]}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">{sensor.area_name}</div>
                      {sensor.last_reading ? (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 text-xs">
                          <span className="font-mono-tabular font-bold text-[#102A43]">
                            {sensor.last_reading.value} {sensor.last_reading.unit}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${thresholdBadgeClass(
                              sensor.last_reading.threshold_level
                            )}`}
                          >
                            {t.monitoringAlerts.thresholdLevels[sensor.last_reading.threshold_level]}
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">{t.iotAi.noReadingYet}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: Alert Management (FR22) */}
      {activeTab === 'alerts' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#102A43]">
                  {t.monitoringAlerts.alerts.drawerTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  {t.monitoringAlerts.alerts.drawerSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAlertsFilterUnread((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43]"
                >
                  {alertsFilterUnread
                    ? t.monitoringAlerts.alerts.filterAll
                    : t.monitoringAlerts.alerts.filterUnread}
                </button>
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  disabled={unreadCount === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold disabled:opacity-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.monitoringAlerts.alerts.markAllReadBtn}</span>
                </button>
              </div>
            </div>

            {!isRecipientRole && (
              <div className="p-3.5 rounded-xl border border-slate-200 bg-[#F5F8F6] text-xs text-slate-700">
                {t.monitoringAlerts.alerts.nonRecipientNote}
              </div>
            )}

            {canEvaluateAlerts && allReportsForEval.length > 0 && (
              <form
                onSubmit={handleEvaluateReportAlerts}
                className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-3"
              >
                <div className="text-xs font-bold text-[#102A43]">
                  {t.monitoringAlerts.alerts.evaluateTitle}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1">
                    <label
                      htmlFor="eval-report-select"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      {t.monitoringAlerts.alerts.selectReportLabel}
                    </label>
                    <select
                      id="eval-report-select"
                      value={evalReportId}
                      onChange={(e) => setEvalReportId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#102A43]"
                    >
                      {allReportsForEval.map((rep) => (
                        <option key={rep.report_id} value={rep.report_id}>
                          {rep.report_id} — {rep.title} ({rep.location.area_name})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={evaluating}
                    className="h-9 px-4 rounded-lg bg-[#102A43] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    {evaluating
                      ? t.monitoringAlerts.alerts.evaluatingBtn
                      : t.monitoringAlerts.alerts.evaluateBtn}
                  </button>
                </div>
                {evalNotice && <div className="text-xs font-semibold text-[#087A4B]">{evalNotice}</div>}
              </form>
            )}

            {alertsLoading ? (
              <div className="h-32 rounded-xl bg-[#F5F8F6] animate-pulse" />
            ) : alerts.length === 0 ? (
              <div className="p-8 rounded-xl border border-slate-200 bg-[#F5F8F6] text-center space-y-1">
                <ShieldAlert className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
                <div className="text-sm font-bold text-[#102A43]">
                  {t.monitoringAlerts.alerts.emptyTitle}
                </div>
                <p className="text-xs text-slate-600">{t.monitoringAlerts.alerts.emptyBody}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {alerts.map((alert) => (
                  <div
                    key={alert.alert_id}
                    data-testid={`alert-row-${alert.alert_id}`}
                    className={`p-4 rounded-xl border space-y-2 ${
                      alert.is_read
                        ? 'border-slate-200 bg-white'
                        : 'border-[#087A4B]/40 bg-[#F5F8F6]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#102A43] text-white font-semibold">
                          {t.monitoringAlerts.alerts.alertTypes[alert.alert_type]}
                        </span>
                        {alert.workflow_event && (
                          <span className="px-2 py-0.5 rounded border border-[#087A4B]/40 bg-emerald-50 text-[#064E3B] font-semibold">
                            {t.monitoringAlerts.alerts.workflowEvents[alert.workflow_event]}
                          </span>
                        )}
                        {alert.is_simulated && (
                          <span className="px-2 py-0.5 rounded border border-amber-300 bg-amber-50 text-amber-900 font-semibold">
                            {t.monitoringAlerts.alerts.simulatedTag}
                          </span>
                        )}
                        <span className="font-mono-tabular font-bold text-[#087A4B]">
                          {alert.report_id}
                        </span>
                      </div>
                      <span className="text-slate-500">
                        {new Date(alert.sent_at).toLocaleString(
                          language === 'bn' ? 'bn-BD' : 'en-GB'
                        )}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-[#102A43]">{alert.message}</div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <span className="text-slate-600">
                        {pick(alert.report.category_name)} · {alert.report.area_name} ·{' '}
                        {t.statuses[alert.report.current_status]}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onViewReportOnMap(alert.report_id)}
                          className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#102A43]"
                        >
                          {t.monitoringAlerts.alerts.viewOnMapBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleAlertRead(alert)}
                          className="px-2.5 py-1 rounded border border-[#087A4B] text-[#087A4B] hover:bg-[#087A4B] hover:text-white text-xs font-semibold transition-colors"
                        >
                          {alert.is_read
                            ? t.monitoringAlerts.alerts.markUnreadBtn
                            : t.monitoringAlerts.alerts.markReadBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
