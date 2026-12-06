import React, { useState } from 'react';
import { LogIn, LogOut, Menu, PlusCircle, UserCheck } from 'lucide-react';
import { NAV_ITEMS } from '../../config/navigation';
import { useLanguage } from '../../i18n/useLanguage';
import type { NavPageId, UserAccount } from '../../types/domain';
import { canAccessPage, getRoleDefinition } from '../../utils/rbac';
import { AlertNotificationBell } from './AlertNotificationBell';

interface TopHeaderProps {
  currentUser: UserAccount | null;
  authLoading: boolean;
  activePage: NavPageId;
  alertRefreshSignal: number;
  onSelectPage: (page: NavPageId) => void;
  onViewReportOnMap: (reportId: string) => void;
  onOpenAlertCenter: () => void;
  onLogout: () => Promise<void>;
  onOpenMobileMenu: () => void;
}

export function TopHeader({
  currentUser,
  authLoading,
  activePage,
  alertRefreshSignal,
  onSelectPage,
  onViewReportOnMap,
  onOpenAlertCenter,
  onLogout,
  onOpenMobileMenu,
}: TopHeaderProps) {
  const { language, setLanguage, t, pick } = useLanguage();
  const [loggingOut, setLoggingOut] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === activePage);
  const activeRole = currentUser?.role ?? null;
  const canReport = canAccessPage(activeRole, 'report_issue');
  const roleDef = currentUser ? getRoleDefinition(currentUser.role) : null;

  const handleLogoutClick = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Mobile Menu Button + Breadcrumb Title */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t.header.openMenu}
          className="lg:hidden p-2 -ml-1 rounded-lg text-[#102A43] hover:bg-[#F5F8F6] focus-visible:outline-2 focus-visible:outline-[#087A4B] shrink-0"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm">
          <span className="hidden sm:inline text-slate-500 font-medium whitespace-nowrap shrink-0">
            {t.brand.name}
          </span>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <h1 className="font-semibold text-[#102A43] truncate">
            {currentNav ? pick(currentNav.label) : t.brand.name}
          </h1>
        </div>
      </div>

      {/* Right: Alert Bell + Authenticated User Session + Language Switcher + Primary Action */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {currentUser && roleDef ? (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <AlertNotificationBell
              currentUser={currentUser}
              refreshSignal={alertRefreshSignal}
              onViewReportOnMap={onViewReportOnMap}
              onOpenAlertCenter={onOpenAlertCenter}
            />
            <div className="hidden md:flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]">
              <UserCheck className="w-3.5 h-3.5 text-[#087A4B] shrink-0" aria-hidden="true" />
              <span className="font-semibold truncate max-w-[120px]">{currentUser.full_name}</span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="text-[#064E3B] font-medium whitespace-nowrap">
                {pick(roleDef.shortName)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogoutClick}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 bg-white hover:bg-[#F5F8F6] text-xs font-semibold text-[#102A43] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
              <span>{loggingOut ? t.header.signingOut : t.header.signOut}</span>
            </button>
          </div>
        ) : (
          !authLoading && (
            <span className="hidden md:inline-flex items-center h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-slate-600 whitespace-nowrap">
              {t.header.guestBadge}
            </span>
          )
        )}

        {/* Language Switcher: বাংলা | English */}
        <div
          role="group"
          aria-label={t.header.languageLabel}
          className="flex items-center p-0.5 rounded-lg bg-[#F5F8F6] border border-slate-200 shrink-0"
        >
          <button
            type="button"
            onClick={() => setLanguage('bn')}
            aria-pressed={language === 'bn'}
            className={`px-2 sm:px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              language === 'bn'
                ? 'bg-[#087A4B] text-white'
                : 'text-[#102A43] hover:text-[#087A4B]'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => setLanguage('en')}
            aria-pressed={language === 'en'}
            className={`px-2 sm:px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              language === 'en'
                ? 'bg-[#087A4B] text-white'
                : 'text-[#102A43] hover:text-[#087A4B]'
            }`}
          >
            English
          </button>
        </div>

        {/* Single Primary Action */}
        {currentUser ? (
          canReport && (
            <button
              type="button"
              onClick={() => onSelectPage('report_issue')}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087A4B]"
            >
              <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.header.primaryCtaReport}</span>
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={() => onSelectPage('auth_portal')}
            className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3.5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087A4B]"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.header.primaryCtaAuth}</span>
          </button>
        )}
      </div>
    </header>
  );
}
