import React, { useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckSquare,
  ClipboardList,
  Compass,
  Cpu,
  FilePlus2,
  LayoutDashboard,
  Lock,
  MapPin,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';
import type { NavItemConfig, NavPageId, NavSectionId, UserAccount, UserRole } from '../../types/domain';
import { getAccessibleNavItems, getRoleDefinition } from '../../utils/rbac';

interface SidebarNavProps {
  currentUser?: UserAccount | null;
  activeRole: UserRole | null;
  activePage: NavPageId;
  onSelectPage: (pageId: NavPageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SECTION_ORDER: NavSectionId[] = ['core', 'monitoring', 'operations', 'foundation'];

function getNavIcon(pageId: NavPageId) {
  switch (pageId) {
    case 'overview':
      return <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'report_issue':
      return <FilePlus2 className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'track_reports':
      return <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'smart_map':
      return <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'waterlogging_hazards':
      return <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'iot_ingestion':
      return <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'authority_review':
      return <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'maintenance_queue':
      return <CheckSquare className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'analytics':
      return <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'admin_governance':
      return <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'auth_portal':
      return <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export function SidebarNav({
  currentUser = null,
  activeRole,
  activePage,
  onSelectPage,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const { language, t, pick } = useLanguage();
  const accessibleItems = getAccessibleNavItems(activeRole);
  const roleDef = currentUser ? getRoleDefinition(currentUser.role) : null;

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const grouped = SECTION_ORDER.map((sectionId) => ({
    sectionId,
    title: t.navSections[sectionId],
    items: accessibleItems.filter((item) => item.section === sectionId),
  })).filter((group) => group.items.length > 0);

  const handleNavClick = (item: NavItemConfig) => {
    onSelectPage(item.id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 text-[#102A43]">
      {/* Brand Header inside Sidebar */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#087A4B] text-white flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold text-[#064E3B] leading-tight truncate">
              {t.brand.name}
            </div>
            <div className="text-xs text-slate-600 leading-tight truncate">
              {t.brand.tagline}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={t.header.closeMenu}
          className="lg:hidden p-2 rounded-md text-slate-600 hover:text-[#102A43] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#087A4B]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Mobile Active Session Context */}
      {currentUser && roleDef ? (
        <div className="md:hidden px-4 py-2.5 border-b border-slate-200 bg-[#F5F8F6] flex items-center gap-2 text-xs text-[#102A43]">
          <UserCheck className="w-3.5 h-3.5 text-[#087A4B] shrink-0" aria-hidden="true" />
          <span className="font-semibold truncate">{currentUser.full_name}</span>
          <span className="text-slate-400 shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="text-[#064E3B] font-medium whitespace-nowrap shrink-0">
            {pick(roleDef.shortName)}
          </span>
        </div>
      ) : null}

      {/* Role-Filtered Navigation Sections */}
      <nav
        aria-label={language === 'bn' ? 'প্রধান নেভিগেশন' : 'Main navigation'}
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {grouped.map((group) => (
          <div key={group.sectionId}>
            <div className="px-3 mb-1.5 text-xs font-semibold text-slate-500 tracking-tight">
              {group.title}
            </div>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const isActive = activePage === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavClick(item)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#087A4B] ${
                        isActive
                          ? 'bg-[#087A4B] text-white'
                          : 'text-[#102A43] hover:bg-[#F5F8F6] hover:text-[#064E3B]'
                      }`}
                    >
                      {getNavIcon(item.id)}
                      <span className="truncate whitespace-nowrap">{pick(item.label)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Academic Foundation Notice Footer inside Sidebar */}
      <div className="px-4 py-3 border-t border-slate-200 bg-[#F5F8F6]">
        <p className="text-xs font-medium text-[#064E3B] leading-snug">
          {t.brand.prototypeNotice}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[280px] shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label={language === 'bn' ? 'প্রধান নেভিগেশন' : 'Main navigation'}
        >
          <div
            className="fixed inset-0 bg-[#102A43]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[280px] max-w-[85vw] h-full z-10 shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
