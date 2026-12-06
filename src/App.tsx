import React, { useEffect, useState } from 'react';
import { SidebarNav } from './components/layout/SidebarNav';
import { TopHeader } from './components/layout/TopHeader';
import { AdminGovernancePage } from './components/pages/AdminGovernancePage';
import { AnalyticsPage } from './components/pages/AnalyticsPage';
import { AuthPortalPage } from './components/pages/AuthPortalPage';
import { AuthorityReviewPage } from './components/pages/AuthorityReviewPage';
import { IotIngestionPage } from './components/pages/IotIngestionPage';
import { MaintenanceQueuePage } from './components/pages/MaintenanceQueuePage';
import { OverviewShell } from './components/pages/OverviewShell';
import { ReportIssuePage } from './components/pages/ReportIssuePage';
import { SmartMapPage } from './components/pages/SmartMapPage';
import { TrackReportsPage } from './components/pages/TrackReportsPage';
import {
  WaterloggingHazardsPage,
  type MonitoringSubTab,
} from './components/pages/WaterloggingHazardsPage';
import { LanguageProvider, useLanguage } from './i18n/useLanguage';
import { apiClient } from './services/apiClient';
import type { NavPageId, UserAccount } from './types/domain';
import { canAccessPage, getDefaultPageForRole } from './utils/rbac';

function PothShebaShell() {
  const { t } = useLanguage();
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activePage, setActivePage] = useState<NavPageId>('overview');
  const [selectedTrackReportId, setSelectedTrackReportId] = useState<string | null>(null);
  const [selectedMapReportId, setSelectedMapReportId] = useState<string | null>(null);
  const [monitoringTab, setMonitoringTab] = useState<MonitoringSubTab>('waterlogging');
  const [alertRefreshSignal, setAlertRefreshSignal] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeRole = currentUser?.role ?? null;

  useEffect(() => {
    let mounted = true;
    apiClient
      .getSession()
      .then((res) => {
        if (!mounted) return;
        setCurrentUser(res.authenticated ? res.user : null);
      })
      .catch(() => {
        if (!mounted) return;
        setCurrentUser(null);
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleAuthenticated = (user: UserAccount) => {
    setCurrentUser(user);
    setSelectedTrackReportId(null);
    setSelectedMapReportId(null);
    setAlertRefreshSignal((n) => n + 1);
    setActivePage(getDefaultPageForRole(user.role));
  };

  const handleLogout = async () => {
    try {
      await apiClient.logout();
    } finally {
      setCurrentUser(null);
      setSelectedTrackReportId(null);
      setSelectedMapReportId(null);
      setActivePage('overview');
    }
  };

  const handleSelectPage = (pageId: NavPageId) => {
    if (pageId !== 'track_reports') {
      setSelectedTrackReportId(null);
    }
    if (pageId !== 'smart_map') {
      setSelectedMapReportId(null);
    }
    if (canAccessPage(activeRole, pageId)) {
      setActivePage(pageId);
    } else if (currentUser === null) {
      setActivePage('auth_portal');
    } else {
      setActivePage(getDefaultPageForRole(activeRole));
    }
  };

  const handleNavigateToTrack = (reportId: string) => {
    setSelectedTrackReportId(reportId);
    setAlertRefreshSignal((n) => n + 1);
    setActivePage('track_reports');
  };

  const handleViewReportOnMap = (reportId: string) => {
    setSelectedMapReportId(reportId);
    setActivePage('smart_map');
  };

  const handleOpenAlertCenter = () => {
    setMonitoringTab('alerts');
    if (canAccessPage(activeRole, 'waterlogging_hazards')) {
      setActivePage('waterlogging_hazards');
    }
  };

  const effectivePage: NavPageId = canAccessPage(activeRole, activePage)
    ? activePage
    : currentUser === null
      ? activePage === 'auth_portal'
        ? 'auth_portal'
        : 'overview'
      : getDefaultPageForRole(activeRole);

  return (
    <div className="min-h-screen flex bg-[#F5F8F6] text-[#102A43]">
      <SidebarNav
        currentUser={currentUser}
        activeRole={activeRole}
        activePage={effectivePage}
        onSelectPage={handleSelectPage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopHeader
          currentUser={currentUser}
          authLoading={authLoading}
          activePage={effectivePage}
          alertRefreshSignal={alertRefreshSignal}
          onSelectPage={handleSelectPage}
          onViewReportOnMap={handleViewReportOnMap}
          onOpenAlertCenter={handleOpenAlertCenter}
          onLogout={handleLogout}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {effectivePage === 'overview' ? (
            <OverviewShell
              activeRole={activeRole}
              authLoading={authLoading}
              onSelectPage={handleSelectPage}
              onInspectReport={handleNavigateToTrack}
            />
          ) : effectivePage === 'auth_portal' && !currentUser ? (
            <AuthPortalPage onAuthenticated={handleAuthenticated} />
          ) : effectivePage === 'admin_governance' && currentUser ? (
            <AdminGovernancePage currentUser={currentUser} />
          ) : effectivePage === 'report_issue' && currentUser ? (
            <ReportIssuePage onNavigateToTrack={handleNavigateToTrack} />
          ) : effectivePage === 'track_reports' && currentUser ? (
            <TrackReportsPage
              currentUser={currentUser}
              initialReportId={selectedTrackReportId}
            />
          ) : effectivePage === 'iot_ingestion' && currentUser ? (
            <IotIngestionPage currentUser={currentUser} onSelectPage={handleSelectPage} />
          ) : effectivePage === 'smart_map' ? (
            <SmartMapPage
              currentUser={currentUser}
              initialSelectedReportId={selectedMapReportId}
              onSelectPage={handleSelectPage}
              onInspectReport={handleNavigateToTrack}
            />
          ) : effectivePage === 'waterlogging_hazards' && currentUser ? (
            <WaterloggingHazardsPage
              currentUser={currentUser}
              initialTab={monitoringTab}
              onSelectPage={handleSelectPage}
              onViewReportOnMap={handleViewReportOnMap}
              onAlertsMutated={() => setAlertRefreshSignal((n) => n + 1)}
            />
          ) : effectivePage === 'authority_review' && currentUser ? (
            <AuthorityReviewPage
              currentUser={currentUser}
              onViewReportOnMap={handleViewReportOnMap}
              onAlertsMutated={() => setAlertRefreshSignal((n) => n + 1)}
            />
          ) : effectivePage === 'maintenance_queue' && currentUser ? (
            <MaintenanceQueuePage
              currentUser={currentUser}
              onViewReportOnMap={handleViewReportOnMap}
              onAlertsMutated={() => setAlertRefreshSignal((n) => n + 1)}
            />
          ) : effectivePage === 'analytics' && currentUser ? (
            <AnalyticsPage />
          ) : (
            <OverviewShell
              activeRole={activeRole}
              authLoading={authLoading}
              onSelectPage={handleSelectPage}
              onInspectReport={handleNavigateToTrack}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <span>{t.footer.academicNote}</span>
          <span>{t.footer.versionNote}</span>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <PothShebaShell />
    </LanguageProvider>
  );
}
