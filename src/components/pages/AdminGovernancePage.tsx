import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { validateSignUpPayload } from '../../../shared/validation';
import { ROLE_DEFINITIONS } from '../../config/navigation';
import { useLanguage } from '../../i18n/useLanguage';
import {
  ApiClientError,
  apiClient,
  type AdminAuditHistoryResponseDto,
  type AdminUsersDirectoryResponseDto,
} from '../../services/apiClient';
import type { AccountStatus, ReportStatus, UserAccount, UserRole } from '../../types/domain';

interface AdminGovernancePageProps {
  currentUser: UserAccount;
}

type AdminSubTab = 'users' | 'audit';
type AuditSourceFilter = 'all' | 'report_history' | 'governance';
const ACCOUNT_STATUS_OPTIONS: AccountStatus[] = ['active', 'pending', 'suspended'];
const AUDIT_STATUS_OPTIONS: ReportStatus[] = [
  'submitted',
  'validated',
  'under_review',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];

export function AdminGovernancePage({ currentUser }: AdminGovernancePageProps) {
  const { t, pick } = useLanguage();
  const isAdministrator = currentUser.role === 'administrator';
  const defaultErrorRef = useRef(t.auth.errors.DEFAULT);
  defaultErrorRef.current = t.auth.errors.DEFAULT;

  const [activeTab, setActiveTab] = useState<AdminSubTab>('users');
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [directoryTotal, setDirectoryTotal] = useState<number>(0);
  const [directorySummary, setDirectorySummary] = useState<
    AdminUsersDirectoryResponseDto['summary']
  >({
    total_users: 0,
    active_users: 0,
    pending_users: 0,
    suspended_users: 0,
  });
  const [directoryPagination, setDirectoryPagination] = useState<
    AdminUsersDirectoryResponseDto['pagination']
  >({
    page: 1,
    page_size: 20,
    total_pages: 1,
  });

  // Directory filters
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [userSort, setUserSort] = useState('newest');
  const [userPage, setUserPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [municipalVerified, setMunicipalVerified] = useState(false);

  // Create user form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('municipal_authority');
  const [accountStatus, setAccountStatus] = useState<AccountStatus>('active');
  const [creating, setCreating] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // FR28 Audit history state
  const [auditData, setAuditData] = useState<AdminAuditHistoryResponseDto | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditSource, setAuditSource] = useState<AuditSourceFilter>('all');
  const [auditStatus, setAuditStatus] = useState('all');
  const [auditRole, setAuditRole] = useState('all');
  const [auditQuery, setAuditQuery] = useState('');

  const loadDirectory = useCallback(async () => {
    if (!isAdministrator) return;
    setLoading(true);
    setDirectoryError(null);
    try {
      const res = await apiClient.listAdminUsers({
        q: userSearch,
        role: userRoleFilter,
        account_status: userStatusFilter,
        sort: userSort,
        page: userPage,
        page_size: 20,
      });
      setUsers(res.users);
      setDirectoryTotal(res.total);
      setDirectorySummary(res.summary);
      setDirectoryPagination(res.pagination);
    } catch (err) {
      setDirectoryError(
        err instanceof ApiClientError ? err.message : defaultErrorRef.current
      );
    } finally {
      setLoading(false);
    }
  }, [isAdministrator, userPage, userRoleFilter, userSearch, userSort, userStatusFilter]);

  const loadAuditHistory = useCallback(async () => {
    if (!isAdministrator) return;
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await apiClient.listAdminAuditHistory({
        source: auditSource,
        status: auditStatus,
        role: auditRole,
        q: auditQuery,
        limit: 120,
      });
      setAuditData(res);
    } catch (err) {
      setAuditError(
        err instanceof ApiClientError ? err.message : defaultErrorRef.current
      );
    } finally {
      setAuditLoading(false);
    }
  }, [auditQuery, auditRole, auditSource, auditStatus, isAdministrator]);

  useEffect(() => {
    if (isAdministrator) {
      void loadDirectory();
      return;
    }

    let active = true;
    setLoading(true);
    setDirectoryError(null);
    apiClient
      .checkRbacScope('municipal-authority')
      .then((res) => {
        if (active) {
          setMunicipalVerified(res.authorized);
        }
      })
      .catch((err) => {
        if (active) {
          setDirectoryError(
            err instanceof ApiClientError ? err.message : defaultErrorRef.current
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdministrator, loadDirectory]);

  useEffect(() => {
    if (isAdministrator && activeTab === 'audit') {
      void loadAuditHistory();
    }
  }, [activeTab, isAdministrator, loadAuditHistory]);

  const resolveError = (err: unknown): string => {
    if (err instanceof ApiClientError) {
      if (err.code === 'VALIDATION_ERROR' && err.issues && err.issues.length > 0) {
        const code = err.issues[0].code;
        return t.auth.validation[code] ?? err.issues[0].message;
      }
      if (err.code && t.auth.errors[err.code]) {
        return t.auth.errors[err.code];
      }
      return err.message;
    }
    return t.auth.errors.DEFAULT;
  };

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const check = validateSignUpPayload({ full_name: fullName, email, phone, password });
    if (!check.valid) {
      const code = check.issues[0]?.code ?? 'DEFAULT';
      setErrorMessage(t.auth.validation[code] ?? t.auth.errors.DEFAULT);
      return;
    }

    setCreating(true);
    try {
      await apiClient.createAdminUser({
        full_name: fullName,
        email,
        phone,
        password,
        role,
        account_status: accountStatus,
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setUserPage(1);
      await loadDirectory();
      setSuccessMessage(t.admin.createSuccess);
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: { role?: UserRole; account_status?: AccountStatus }
  ) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setUpdatingUserId(userId);
    try {
      const res = await apiClient.updateAdminUser(userId, patch);
      setUsers((prev) => prev.map((u) => (u.user_id === userId ? res.user : u)));
      await loadDirectory();
      setSuccessMessage(t.admin.updateSuccess);
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setUpdatingUserId(null);
    }
  };

  if (!isAdministrator) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-[#087A4B] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-[#102A43]">{t.admin.municipalReadOnlyTitle}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{t.admin.municipalReadOnlyBody}</p>
            {municipalVerified && (
              <p className="text-xs font-semibold text-[#087A4B] inline-flex items-center gap-1.5 pt-1">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{t.admin.rbacCheckVerified}</span>
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-[#102A43]">{t.admin.pageTitle}</h2>
          <p className="text-sm text-slate-600">{t.admin.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            data-testid="admin-tab-users"
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'users'
                ? 'bg-[#087A4B] text-white'
                : 'bg-[#F5F8F6] text-[#102A43] hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>{t.admin.tabs.users}</span>
          </button>

          <button
            type="button"
            data-testid="admin-tab-audit"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'audit'
                ? 'bg-[#087A4B] text-white'
                : 'bg-[#F5F8F6] text-[#102A43] hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            <span>{t.admin.tabs.audit}</span>
          </button>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#064E3B] flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#087A4B]" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {activeTab === 'users' ? (
        <>
          {/* Summary KPI Strip */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500">{t.admin.totalUsersLabel}</div>
              <div
                data-testid="admin-summary-total"
                className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1"
              >
                {directorySummary.total_users}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs text-[#064E3B]">{t.admin.activeUsersLabel}</div>
              <div
                data-testid="admin-summary-active"
                className="text-2xl font-bold font-mono-tabular text-[#087A4B] mt-1"
              >
                {directorySummary.active_users}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-xs text-amber-900">{t.admin.pendingUsersLabel}</div>
              <div className="text-2xl font-bold font-mono-tabular text-amber-800 mt-1">
                {directorySummary.pending_users}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500">{t.admin.suspendedUsersLabel}</div>
              <div className="text-2xl font-bold font-mono-tabular text-red-700 mt-1">
                {directorySummary.suspended_users}
              </div>
            </div>
          </section>

          {/* Create Stakeholder User Form */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#087A4B]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#102A43]">{t.admin.createUserTitle}</h3>
            </div>

            <form onSubmit={handleCreateUser} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="admin-fullname" className="block text-xs font-semibold text-[#102A43] mb-1">
                    {t.auth.fullNameLabel}
                  </label>
                  <input
                    id="admin-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.auth.fullNamePlaceholder}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                  />
                </div>

                <div>
                  <label htmlFor="admin-email" className="block text-xs font-semibold text-[#102A43] mb-1">
                    {t.auth.emailLabel}
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.auth.emailPlaceholder}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                  />
                </div>

                <div>
                  <label htmlFor="admin-phone" className="block text-xs font-semibold text-[#102A43] mb-1">
                    {t.auth.phoneLabel}
                  </label>
                  <input
                    id="admin-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t.auth.phonePlaceholder}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm font-mono-tabular text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                  />
                </div>

                <div>
                  <label htmlFor="admin-password" className="block text-xs font-semibold text-[#102A43] mb-1">
                    {t.auth.passwordLabel}
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.auth.passwordPlaceholder}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                  />
                </div>

                <div>
                  <label htmlFor="admin-role" className="block text-xs font-semibold text-[#102A43] mb-1">
                    {t.admin.roleLabel}
                  </label>
                  <select
                    id="admin-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                  >
                    {ROLE_DEFINITIONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {pick(r.name)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-status" className="block text-xs font-semibold text-[#102A43] mb-1">
                    {t.admin.statusLabel}
                  </label>
                  <select
                    id="admin-status"
                    value={accountStatus}
                    onChange={(e) => setAccountStatus(e.target.value as AccountStatus)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                  >
                    {ACCOUNT_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {t.admin.accountStatuses[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center justify-center h-10 px-5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {creating ? t.admin.creatingBtn : t.admin.createUserBtn}
              </button>
            </form>
          </section>

          {/* Registered Users Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <h3 data-testid="admin-directory-heading" className="text-base font-bold text-[#102A43]">
                {t.admin.directoryTitle} ({directoryTotal})
              </h3>
            </div>

            {/* Directory Search, Role, Status, Sort Controls */}
            <div className="px-6 py-4 border-b border-slate-200 bg-[#F5F8F6]/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="user-search" className="block text-xs font-semibold text-slate-600 mb-1">
                  <Search className="w-3 h-3 inline mr-1" aria-hidden="true" />
                  {t.admin.searchLabel}
                </label>
                <input
                  id="user-search"
                  type="search"
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUserPage(1);
                  }}
                  placeholder={t.admin.searchPlaceholder}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                />
              </div>

              <div>
                <label htmlFor="user-filter-role" className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.admin.filterRoleLabel}
                </label>
                <select
                  id="user-filter-role"
                  value={userRoleFilter}
                  onChange={(e) => {
                    setUserRoleFilter(e.target.value);
                    setUserPage(1);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                >
                  <option value="all">{t.admin.audit.allOption}</option>
                  {ROLE_DEFINITIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {pick(r.shortName)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="user-filter-status" className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.admin.filterStatusLabel}
                </label>
                <select
                  id="user-filter-status"
                  value={userStatusFilter}
                  onChange={(e) => {
                    setUserStatusFilter(e.target.value);
                    setUserPage(1);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                >
                  <option value="all">{t.admin.audit.allOption}</option>
                  {ACCOUNT_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {t.admin.accountStatuses[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="user-sort" className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.admin.sortLabel}
                </label>
                <select
                  id="user-sort"
                  value={userSort}
                  onChange={(e) => {
                    setUserSort(e.target.value);
                    setUserPage(1);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                >
                  <option value="newest">{t.admin.sortOptions.newest}</option>
                  <option value="oldest">{t.admin.sortOptions.oldest}</option>
                  <option value="name_asc">{t.admin.sortOptions.name_asc}</option>
                  <option value="role">{t.admin.sortOptions.role}</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setUserSearch('');
                    setUserRoleFilter('all');
                    setUserStatusFilter('all');
                    setUserSort('newest');
                    setUserPage(1);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-[#102A43]"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.admin.resetFiltersBtn}</span>
                </button>
              </div>
            </div>

            {directoryError && (
              <div
                role="alert"
                className="m-4 p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <span>{directoryError}</span>
                <button
                  type="button"
                  onClick={() => void loadDirectory()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.admin.retryBtn}</span>
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F5F8F6] text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{t.admin.tableHeaders.name}</th>
                    <th className="py-3 px-4">{t.admin.tableHeaders.contact}</th>
                    <th className="py-3 px-4">{t.admin.tableHeaders.role}</th>
                    <th className="py-3 px-4">{t.admin.tableHeaders.status}</th>
                    <th className="py-3 px-4">{t.admin.actionsLabel}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.admin.tableHeaders.created}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-slate-500">
                        ...
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-xs sm:text-sm text-slate-500">
                        {t.admin.emptyDirectory}
                      </td>
                    </tr>
                  ) : (
                    users.map((user) => {
                      const isSelf = user.user_id === currentUser.user_id;
                      const isRowDisabled = updatingUserId === user.user_id || isSelf;
                      return (
                        <tr key={user.user_id} className="hover:bg-[#F5F8F6]/60">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#102A43]">{user.full_name}</div>
                            <div className="font-mono-tabular text-xs text-slate-500">{user.user_id}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="text-[#102A43]">{user.email}</div>
                            <div className="font-mono-tabular text-slate-500 mt-0.5">{user.phone}</div>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`${t.admin.roleLabel} — ${user.full_name}`}
                              value={user.role}
                              disabled={isRowDisabled}
                              title={isSelf ? t.admin.selfProtectedTag : undefined}
                              onChange={(e) =>
                                handleUpdateUser(user.user_id, { role: e.target.value as UserRole })
                              }
                              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43] disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              {ROLE_DEFINITIONS.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {pick(r.shortName)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`${t.admin.statusLabel} — ${user.full_name}`}
                              value={user.account_status}
                              disabled={isRowDisabled}
                              title={isSelf ? t.admin.selfProtectedTag : undefined}
                              onChange={(e) =>
                                handleUpdateUser(user.user_id, {
                                  account_status: e.target.value as AccountStatus,
                                })
                              }
                              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43] disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              {ACCOUNT_STATUS_OPTIONS.map((st) => (
                                <option key={st} value={st}>
                                  {t.admin.accountStatuses[st]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            {isSelf ? (
                              <span className="inline-flex px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-[#064E3B] whitespace-nowrap">
                                {t.admin.selfProtectedTag}
                              </span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {user.account_status !== 'active' && (
                                  <button
                                    type="button"
                                    disabled={updatingUserId === user.user_id}
                                    onClick={() =>
                                      void handleUpdateUser(user.user_id, { account_status: 'active' })
                                    }
                                    className="px-2.5 py-1 rounded border border-[#087A4B] text-[#087A4B] hover:bg-[#087A4B] hover:text-white text-xs font-semibold transition-colors"
                                  >
                                    {t.admin.activateBtn}
                                  </button>
                                )}
                                {user.account_status !== 'suspended' && (
                                  <button
                                    type="button"
                                    disabled={updatingUserId === user.user_id}
                                    onClick={() =>
                                      void handleUpdateUser(user.user_id, { account_status: 'suspended' })
                                    }
                                    className="px-2.5 py-1 rounded border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors"
                                  >
                                    {t.admin.suspendBtn}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                            {user.created_at.slice(0, 10)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {directoryPagination.total_pages > 1 && (
              <div className="px-6 py-3 border-t border-slate-200 bg-[#F5F8F6]/50 flex items-center justify-between text-xs text-slate-600">
                <span className="font-mono-tabular">
                  {t.admin.pageIndicator} {directoryPagination.page} / {directoryPagination.total_pages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={directoryPagination.page <= 1}
                    onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[#102A43] font-semibold disabled:opacity-50"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.admin.prevPageBtn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={directoryPagination.page >= directoryPagination.total_pages}
                    onClick={() =>
                      setUserPage((p) => Math.min(directoryPagination.total_pages, p + 1))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[#102A43] font-semibold disabled:opacity-50"
                  >
                    <span>{t.admin.nextPageBtn}</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="space-y-6">
          {/* Audit Summary Cards */}
          {auditData && (
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="text-xs text-slate-500">{t.admin.audit.totalRecords}</div>
                <div
                  data-testid="audit-total-records"
                  className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1"
                >
                  {auditData.summary.total_history_records}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="text-xs text-slate-500">{t.admin.audit.totalGovernanceLogs}</div>
                <div
                  data-testid="audit-total-governance"
                  className="text-2xl font-bold font-mono-tabular text-[#087A4B] mt-1"
                >
                  {auditData.summary.total_governance_records}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-xs text-[#064E3B]">{t.admin.audit.trackedReports}</div>
                <div className="text-2xl font-bold font-mono-tabular text-[#087A4B] mt-1">
                  {auditData.summary.total_reports_tracked}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="text-xs text-slate-500">
                  {t.admin.audit.activeAccounts} / {t.admin.audit.suspendedAccounts}
                </div>
                <div className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1">
                  {auditData.summary.active_users_count} /{' '}
                  <span className="text-red-700">{auditData.summary.suspended_users_count}</span>
                </div>
              </div>
            </section>
          )}

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-[#102A43]">{t.admin.audit.heading}</h3>
              <p className="text-xs text-slate-600 mt-0.5">{t.admin.audit.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="audit-source" className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.admin.audit.filterSource}
                </label>
                <select
                  id="audit-source"
                  value={auditSource}
                  onChange={(e) => setAuditSource(e.target.value as AuditSourceFilter)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
                >
                  <option value="all">{t.admin.audit.sourceOptions.all}</option>
                  <option value="report_history">{t.admin.audit.sourceOptions.report_history}</option>
                  <option value="governance">{t.admin.audit.sourceOptions.governance}</option>
                </select>
              </div>

              <div>
                <label htmlFor="audit-status" className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.admin.audit.filterStatus}
                </label>
                <select
                  id="audit-status"
                  value={auditStatus}
                  disabled={auditSource === 'governance'}
                  onChange={(e) => setAuditStatus(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43] disabled:opacity-50"
                >
                  <option value="all">{t.admin.audit.allOption}</option>
                  {AUDIT_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {t.statuses[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="audit-role" className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.admin.audit.filterRole}
                </label>
                <select
                  id="audit-role"
                  value={auditRole}
                  onChange={(e) => setAuditRole(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
                >
                  <option value="all">{t.admin.audit.allOption}</option>
                  {ROLE_DEFINITIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {pick(r.shortName)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="audit-q" className="block text-xs font-semibold text-slate-600 mb-1">
                  <Search className="w-3 h-3 inline mr-1" aria-hidden="true" />
                  {t.tracking.searchBtn}
                </label>
                <input
                  id="audit-q"
                  type="search"
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder={t.admin.audit.searchPlaceholder}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setAuditSource('all');
                    setAuditStatus('all');
                    setAuditRole('all');
                    setAuditQuery('');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43]"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.admin.audit.resetBtn}</span>
                </button>
              </div>
            </div>

            {auditError && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <span>{auditError}</span>
                <button
                  type="button"
                  onClick={() => void loadAuditHistory()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.admin.retryBtn}</span>
                </button>
              </div>
            )}

            {/* Governance & IoT Lifecycle Audit Table */}
            {auditSource !== 'report_history' && (
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[#102A43]">{t.admin.audit.governanceHeading}</h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F5F8F6] border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-3 px-3">{t.admin.audit.governanceColumns.timestamp}</th>
                        <th className="py-3 px-3">{t.admin.audit.governanceColumns.action}</th>
                        <th className="py-3 px-3">{t.admin.audit.governanceColumns.actor}</th>
                        <th className="py-3 px-3">{t.admin.audit.governanceColumns.summary}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {auditLoading ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-500">
                            ...
                          </td>
                        </tr>
                      ) : (auditData?.governance_entries.length ?? 0) === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-500">
                            {t.admin.audit.emptyGovernance}
                          </td>
                        </tr>
                      ) : (
                        auditData!.governance_entries.map((entry) => (
                          <tr key={entry.audit_id} className="hover:bg-[#F5F8F6]/60">
                            <td className="py-2.5 px-3 font-mono-tabular text-slate-500 whitespace-nowrap">
                              {entry.timestamp.slice(0, 19).replace('T', ' ')}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-mono-tabular font-bold text-[#087A4B]">
                                {entry.action_type}
                              </div>
                              <div className="text-[11px] font-mono-tabular text-slate-500">
                                {entry.target_entity_type} · {entry.target_entity_id}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-[#102A43]">{entry.actor_name}</div>
                              <div className="text-[11px] text-slate-500">{entry.actor_role}</div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              <div>{entry.summary}</div>
                              <div className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
                                {entry.correlation_id ?? t.admin.audit.noCorrelation}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Report History Audit Table */}
            {auditSource !== 'governance' && (
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[#102A43]">{t.admin.audit.totalRecords}</h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F5F8F6] border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-3 px-3">{t.admin.audit.columns.timestamp}</th>
                        <th className="py-3 px-3">{t.admin.audit.columns.report}</th>
                        <th className="py-3 px-3">{t.admin.audit.columns.transition}</th>
                        <th className="py-3 px-3">{t.admin.audit.columns.actor}</th>
                        <th className="py-3 px-3">{t.admin.audit.columns.remarks}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {auditLoading ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            ...
                          </td>
                        </tr>
                      ) : (auditData?.entries.length ?? 0) === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            {t.admin.audit.emptyHistory}
                          </td>
                        </tr>
                      ) : (
                        auditData!.entries.map((entry) => (
                          <tr key={entry.history_id} className="hover:bg-[#F5F8F6]/60">
                            <td className="py-2.5 px-3 font-mono-tabular text-slate-500 whitespace-nowrap">
                              {entry.changed_at.slice(0, 19).replace('T', ' ')}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-mono-tabular font-bold text-[#087A4B]">
                                {entry.report_id}
                              </div>
                              <div className="text-[#102A43] font-medium line-clamp-1">
                                {entry.report_title} ({entry.area_name})
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-[#102A43]">
                              {entry.previous_status
                                ? `${t.statuses[entry.previous_status]} → ${t.statuses[entry.new_status]}`
                                : `${t.tracking.initialStatusTag}: ${t.statuses[entry.new_status]}`}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-[#102A43]">{entry.changed_by_name}</div>
                              <div className="text-[11px] text-slate-500">{entry.changed_by_role}</div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">{entry.remarks}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
