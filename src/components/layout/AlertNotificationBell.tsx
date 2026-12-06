import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, ExternalLink, MapPin, X } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';
import { apiClient, type AlertRecordDto } from '../../services/apiClient';
import type { UserAccount } from '../../types/domain';

interface AlertNotificationBellProps {
  currentUser: UserAccount;
  refreshSignal: number;
  onViewReportOnMap: (reportId: string) => void;
  onOpenAlertCenter: () => void;
}

export function AlertNotificationBell({
  currentUser,
  refreshSignal,
  onViewReportOnMap,
  onOpenAlertCenter,
}: AlertNotificationBellProps) {
  const { t, pick } = useLanguage();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [alerts, setAlerts] = useState<AlertRecordDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isRecipientRole, setIsRecipientRole] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.listAlerts({ limit: 30 });
      setAlerts(res.alerts);
      setUnreadCount(res.unreadCount);
      setIsRecipientRole(res.isAlertRecipientRole);
    } catch {
      // Quietly ignore transient poll failures
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [currentUser.user_id, refreshSignal, loadAlerts]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void loadAlerts();
    }, 25000);
    return () => window.clearInterval(interval);
  }, [loadAlerts]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const handleOpenDrawer = () => {
    setDrawerOpen(true);
    void loadAlerts();
  };

  const handleMarkSingleRead = async (alert: AlertRecordDto) => {
    try {
      const res = await apiClient.markAlertRead(alert.alert_id, !alert.is_read);
      setUnreadCount(res.unreadCount);
      setAlerts((prev) =>
        prev.map((item) => (item.alert_id === alert.alert_id ? res.alert : item))
      );
    } catch {
      // Ignore error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await apiClient.markAllAlertsRead();
      setUnreadCount(res.unreadCount);
      setAlerts((prev) => prev.map((item) => ({ ...item, is_read: true })));
    } catch {
      // Ignore error
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpenDrawer}
        data-testid="alert-bell-button"
        aria-label={t.monitoringAlerts.alerts.bellLabel}
        className="relative inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-[#102A43] transition-colors shrink-0"
      >
        <Bell className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-testid="alert-bell-badge"
            className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center border border-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
          role="dialog"
          aria-modal="true"
          aria-label={t.monitoringAlerts.alerts.drawerTitle}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setDrawerOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            {/* Drawer Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#102A43]">
                  {t.monitoringAlerts.alerts.drawerTitle}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {unreadCount} {t.monitoringAlerts.alerts.unreadSuffix} ·{' '}
                  {t.monitoringAlerts.alerts.drawerSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t.header.closeMenu}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Action Strip */}
            <div className="px-4 py-2.5 border-b border-slate-200 bg-[#F5F8F6] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenAlertCenter();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087A4B] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.monitoringAlerts.alerts.openAlertsCenterBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold disabled:opacity-40"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.monitoringAlerts.alerts.markAllReadBtn}</span>
              </button>
            </div>

            {/* Alert List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {!isRecipientRole && (
                <div className="p-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-slate-700">
                  {t.monitoringAlerts.alerts.nonRecipientNote}
                </div>
              )}

              {loading && alerts.length === 0 ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-20 rounded-xl bg-[#F5F8F6] animate-pulse" />
                  ))}
                </div>
              ) : alerts.length === 0 ? (
                <div className="p-8 text-center space-y-1">
                  <div className="text-sm font-bold text-[#102A43]">
                    {t.monitoringAlerts.alerts.emptyTitle}
                  </div>
                  <p className="text-xs text-slate-600">{t.monitoringAlerts.alerts.emptyBody}</p>
                </div>
              ) : (
                alerts.map((alert) => (
                  <div
                    key={alert.alert_id}
                    className={`p-3.5 rounded-xl border space-y-2 ${
                      alert.is_read
                        ? 'border-slate-200 bg-white'
                        : 'border-[#087A4B]/40 bg-[#F5F8F6]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-[#102A43] text-white font-semibold">
                          {t.monitoringAlerts.alerts.alertTypes[alert.alert_type]}
                        </span>
                        {alert.workflow_event && (
                          <span className="px-1.5 py-0.5 rounded border border-[#087A4B]/40 bg-emerald-50 text-[#064E3B] font-semibold">
                            {t.monitoringAlerts.alerts.workflowEvents[alert.workflow_event]}
                          </span>
                        )}
                        {alert.is_simulated && (
                          <span className="px-1.5 py-0.5 rounded border border-amber-300 bg-amber-50 text-amber-900 font-semibold">
                            {t.monitoringAlerts.alerts.simulatedTag}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tabular font-bold text-[#087A4B]">
                        {alert.report_id}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-[#102A43] leading-relaxed">
                      {alert.message}
                    </div>

                    <div className="text-[11px] text-slate-600 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#087A4B] shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {pick(alert.report.category_name)} · {alert.report.area_name}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          onViewReportOnMap(alert.report_id);
                        }}
                        className="text-[11px] font-semibold text-[#087A4B] hover:underline"
                      >
                        {t.monitoringAlerts.alerts.viewOnMapBtn}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleMarkSingleRead(alert)}
                        className="text-[11px] font-semibold text-[#102A43] hover:text-[#087A4B]"
                      >
                        {alert.is_read
                          ? t.monitoringAlerts.alerts.markUnreadBtn
                          : t.monitoringAlerts.alerts.markReadBtn}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
