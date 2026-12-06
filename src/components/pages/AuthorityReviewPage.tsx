import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FileText,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';
import {
  ApiClientError,
  apiClient,
  type AuthorityReviewDetailDto,
  type AuthorityReviewSummaryDto,
  type CategoryRecord,
  type MaintenanceTeamMemberDto,
  type ResolutionDecisionValue,
} from '../../services/apiClient';
import type { ReportStatus, SeverityLevel, UserAccount } from '../../types/domain';

interface AuthorityReviewPageProps {
  currentUser: UserAccount;
  onViewReportOnMap: (reportId: string) => void;
  onAlertsMutated: () => void;
}

const MUTATE_ROLES = ['municipal_authority', 'administrator'];
const REPORT_STATUS_OPTIONS: ReportStatus[] = [
  'submitted',
  'validated',
  'under_review',
  'assigned',
  'in_progress',
  'rejected',
];

function getStatusBadgeClass(status: ReportStatus): string {
  switch (status) {
    case 'resolved':
      return 'bg-emerald-100 text-[#064E3B] border border-emerald-300';
    case 'in_progress':
    case 'assigned':
      return 'bg-sky-50 text-sky-900 border border-sky-200';
    case 'rejected':
      return 'bg-red-50 text-red-800 border border-red-200';
    case 'under_review':
    case 'validated':
      return 'bg-amber-50 text-amber-900 border border-amber-200';
    default:
      return 'bg-slate-100 text-[#102A43] border border-slate-200';
  }
}

function getSeverityBadgeClass(severity: SeverityLevel): string {
  switch (severity) {
    case 'critical':
      return 'bg-red-50 text-red-800 border border-red-200';
    case 'high':
      return 'bg-amber-50 text-amber-900 border border-amber-200';
    case 'medium':
      return 'bg-sky-50 text-sky-900 border border-sky-200';
    default:
      return 'bg-emerald-50 text-[#064E3B] border border-emerald-200';
  }
}

function defaultDueDate(): string {
  return new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function AuthorityReviewPage({
  currentUser,
  onViewReportOnMap,
  onAlertsMutated,
}: AuthorityReviewPageProps) {
  const { t, pick } = useLanguage();
  const canMutate = MUTATE_ROLES.includes(currentUser.role);

  const [reports, setReports] = useState<AuthorityReviewSummaryDto[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [teams, setTeams] = useState<MaintenanceTeamMemberDto[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<AuthorityReviewDetailDto | null>(null);

  // Filters
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterQuery, setFilterQuery] = useState<string>('');

  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const listRequestSeqRef = useRef(0);

  // FR10 Edit Report Details state
  const [editTitle, setEditTitle] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);

  // Status update state
  const [nextStatus, setNextStatus] = useState<ReportStatus>('under_review');
  const [statusRemarks, setStatusRemarks] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  // FR24 Assignment state
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState<string>(defaultDueDate());
  const [assignRemarks, setAssignRemarks] = useState('');
  const [assigning, setAssigning] = useState(false);

  // FR26 Resolution verification state
  const [verifyRemarks, setVerifyRemarks] = useState('');
  const [verifying, setVerifying] = useState(false);

  const syncDetailForms = useCallback((detail: AuthorityReviewDetailDto) => {
    setEditTitle(detail.title);
    setEditCategoryId(detail.category_id);
    setEditArea(detail.location.area_name);
    setEditAddress(detail.location.address);
    setEditDescription(detail.description);
    setEditRemarks('');
    setNextStatus(
      detail.current_status === 'resolved' ? 'under_review' : detail.current_status
    );
    setStatusRemarks('');
    setAssignRemarks('');
    setVerifyRemarks('');
  }, []);

  const loadDetail = useCallback(
    async (reportId: string) => {
      setDetailLoading(true);
      setErrorMessage(null);
      try {
        const res = await apiClient.getAuthorityReportDetail(reportId);
        setSelectedDetail(res.detail);
        syncDetailForms(res.detail);
      } catch (err) {
        setErrorMessage(err instanceof ApiClientError ? err.message : t.authorityReview.errors.DEFAULT);
      } finally {
        setDetailLoading(false);
      }
    },
    [syncDetailForms, t.authorityReview.errors.DEFAULT]
  );

  const loadList = useCallback(
    async (preserveSelectionId?: string | null) => {
      const requestSeq = ++listRequestSeqRef.current;
      setListLoading(true);
      try {
        const res = await apiClient.listAuthorityReports({
          status: filterStatus,
          category_id: filterCategory,
          q: filterQuery,
        });
        if (requestSeq !== listRequestSeqRef.current) {
          return;
        }
        setReports(res.reports);
        const targetId = preserveSelectionId ?? selectedDetail?.report_id;
        if (targetId && res.reports.some((r) => r.report_id === targetId)) {
          await loadDetail(targetId);
        } else if (res.reports.length > 0) {
          await loadDetail(res.reports[0].report_id);
        } else {
          setSelectedDetail(null);
        }
      } catch (err) {
        if (requestSeq !== listRequestSeqRef.current) {
          return;
        }
        setErrorMessage(err instanceof ApiClientError ? err.message : t.authorityReview.errors.DEFAULT);
      } finally {
        if (requestSeq === listRequestSeqRef.current) {
          setListLoading(false);
        }
      }
    },
    [filterCategory, filterQuery, filterStatus, loadDetail, selectedDetail?.report_id, t.authorityReview.errors.DEFAULT]
  );

  useEffect(() => {
    apiClient
      .listCategories()
      .then((res) => setCategories(res.categories))
      .catch(() => {});

    if (canMutate) {
      apiClient
        .listMaintenanceTeams()
        .then((res) => {
          setTeams(res.teams);
          if (res.teams.length > 0) {
            setAssigneeId((prev) => prev || res.teams[0].user_id);
          }
        })
        .catch(() => {});
    }
  }, [canMutate]);

  useEffect(() => {
    void loadList();
  }, [filterStatus, filterCategory, filterQuery]);

  const resolveError = (err: unknown): string => {
    if (err instanceof ApiClientError) {
      if (err.code && t.authorityReview.errors[err.code]) {
        return t.authorityReview.errors[err.code];
      }
      return err.message;
    }
    return t.authorityReview.errors.DEFAULT;
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setSavingDetails(true);
    try {
      const res = await apiClient.updateAuthorityReportDetails(selectedDetail.report_id, {
        title: editTitle,
        category_id: editCategoryId,
        area_name: editArea,
        address: editAddress,
        description: editDescription,
        remarks: editRemarks,
      });
      setSelectedDetail(res.detail);
      syncDetailForms(res.detail);
      setSuccessMessage(t.authorityReview.detailsSavedMsg);
      await loadList(res.detail.report_id);
      onAlertsMutated();
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setSavingDetails(false);
    }
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setSavingStatus(true);
    try {
      const res = await apiClient.updateAuthorityReportStatus(
        selectedDetail.report_id,
        nextStatus,
        statusRemarks
      );
      setSelectedDetail(res.detail);
      syncDetailForms(res.detail);
      setSuccessMessage(t.authorityReview.statusSavedMsg);
      await loadList(res.detail.report_id);
      onAlertsMutated();
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setSavingStatus(false);
    }
  };

  const handleAssignTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !assigneeId) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setAssigning(true);
    try {
      await apiClient.createMaintenanceAssignment({
        report_id: selectedDetail.report_id,
        assigned_to: assigneeId,
        due_date: dueDate,
        remarks: assignRemarks,
      });
      setSuccessMessage(t.authorityReview.assignedMsg);
      await loadList(selectedDetail.report_id);
      if (canMutate) {
        const refreshedTeams = await apiClient.listMaintenanceTeams();
        setTeams(refreshedTeams.teams);
      }
      onAlertsMutated();
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setAssigning(false);
    }
  };

  const handleVerifyResolution = async (decision: ResolutionDecisionValue) => {
    if (!selectedDetail) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setVerifying(true);
    try {
      const res = await apiClient.verifyAuthorityResolution(
        selectedDetail.report_id,
        decision,
        verifyRemarks
      );
      setSelectedDetail(res.detail);
      syncDetailForms(res.detail);
      setSuccessMessage(
        decision === 'approve_resolved'
          ? t.authorityReview.approvedMsg
          : t.authorityReview.returnedMsg
      );
      await loadList(res.detail.report_id);
      onAlertsMutated();
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setVerifying(false);
    }
  };

  // Summary KPIs from loaded dataset
  const awaitingAssignmentCount = reports.filter(
    (r) =>
      r.current_status !== 'resolved' &&
      r.current_status !== 'rejected' &&
      !r.latest_assignment
  ).length;
  const inMaintenanceCount = reports.filter(
    (r) => r.current_status === 'assigned' || r.current_status === 'in_progress'
  ).length;
  const awaitingVerificationCount = reports.filter((r) => r.needs_resolution_verification).length;
  const resolvedCount = reports.filter((r) => r.current_status === 'resolved').length;

  const hasOpenOrCompletedUnverifiedAssignment = Boolean(
    selectedDetail?.assignments.some(
      (a) =>
        a.assignment_status === 'pending' ||
        a.assignment_status === 'accepted' ||
        a.assignment_status === 'in_progress' ||
        (a.assignment_status === 'completed' && selectedDetail.current_status !== 'resolved')
    )
  );

  return (
    <div className="space-y-6">
      {/* Header & KPI Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-[#102A43]">
            {t.authorityReview.pageTitle}
          </h2>
          <p className="text-sm text-slate-600">{t.authorityReview.pageSubtitle}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-xl bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">{t.authorityReview.metrics.totalReports}</div>
            <div className="text-xl font-bold font-mono-tabular text-[#102A43] mt-0.5">
              {reports.length}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">
              {t.authorityReview.metrics.awaitingAssignment}
            </div>
            <div className="text-xl font-bold font-mono-tabular text-[#102A43] mt-0.5">
              {awaitingAssignmentCount}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">{t.authorityReview.metrics.inMaintenance}</div>
            <div className="text-xl font-bold font-mono-tabular text-sky-900 mt-0.5">
              {inMaintenanceCount}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
            <div className="text-xs text-amber-900">
              {t.authorityReview.metrics.awaitingVerification}
            </div>
            <div
              data-testid="kpi-awaiting-verification"
              className="text-xl font-bold font-mono-tabular text-amber-950 mt-0.5"
            >
              {awaitingVerificationCount}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="text-xs text-[#064E3B]">{t.authorityReview.metrics.resolvedTotal}</div>
            <div className="text-xl font-bold font-mono-tabular text-[#087A4B] mt-0.5">
              {resolvedCount}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#087A4B] shrink-0" aria-hidden="true" />
            <span>{t.authorityReview.privacyBanner}</span>
          </div>
        </div>

        {!canMutate && (
          <div
            role="note"
            className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950"
          >
            {t.authorityReview.readOnlyBanner}
          </div>
        )}

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label
              htmlFor="auth-filter-status"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              {t.authorityReview.filters.statusLabel}
            </label>
            <select
              id="auth-filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            >
              <option value="all">{t.authorityReview.filters.allOption}</option>
              {(
                [
                  'submitted',
                  'validated',
                  'under_review',
                  'assigned',
                  'in_progress',
                  'resolved',
                  'rejected',
                ] as ReportStatus[]
              ).map((st) => (
                <option key={st} value={st}>
                  {t.statuses[st]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="auth-filter-category"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              {t.authorityReview.filters.categoryLabel}
            </label>
            <select
              id="auth-filter-category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            >
              <option value="all">{t.authorityReview.filters.allOption}</option>
              {categories.map((cat) => (
                <option key={cat.category_id} value={cat.category_id}>
                  {pick(cat.category_name)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="auth-filter-q"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              <Search className="w-3 h-3 inline mr-1" aria-hidden="true" />
              {t.tracking.searchBtn}
            </label>
            <input
              id="auth-filter-q"
              type="search"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder={t.authorityReview.filters.searchPlaceholder}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setFilterStatus('all');
                setFilterCategory('all');
                setFilterQuery('');
              }}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43] w-full sm:w-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.authorityReview.filters.resetBtn}</span>
            </button>
          </div>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#064E3B] flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#087A4B]" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Queue */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#102A43]">
              {t.authorityReview.queueHeading}
            </h3>
            <span className="text-xs font-mono-tabular px-2 py-0.5 rounded bg-[#F5F8F6] text-slate-600">
              {reports.length}
            </span>
          </div>

          {listLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">...</div>
          ) : reports.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              {t.authorityReview.emptyList}
            </div>
          ) : (
            <ul className="space-y-2 max-h-[680px] overflow-y-auto pr-0.5">
              {reports.map((rep) => {
                const isSelected = selectedDetail?.report_id === rep.report_id;
                return (
                  <li key={rep.report_id}>
                    <button
                      type="button"
                      data-testid={`authority-report-${rep.report_id}`}
                      onClick={() => {
                        setSuccessMessage(null);
                        void loadDetail(rep.report_id);
                      }}
                      className={`w-full text-left p-3.5 rounded-lg border transition-colors space-y-1.5 ${
                        isSelected
                          ? 'border-[#087A4B] bg-emerald-50/70'
                          : 'border-slate-200 bg-[#F5F8F6] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold font-mono-tabular text-[#064E3B]">
                          {rep.report_id}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${getStatusBadgeClass(
                            rep.current_status
                          )}`}
                        >
                          {t.statuses[rep.current_status]}
                        </span>
                      </div>

                      <div className="text-sm font-semibold text-[#102A43] line-clamp-1">
                        {rep.title}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
                        <span>
                          {pick(rep.category_name)} · {rep.location.area_name}
                        </span>
                        {rep.latest_analysis ? (
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${getSeverityBadgeClass(
                              rep.latest_analysis.severity_level
                            )}`}
                          >
                            {t.severities[rep.latest_analysis.severity_level]} (
                            {rep.latest_analysis.priority_score})
                          </span>
                        ) : (
                          <span className="text-slate-500">{t.smartMap.unclassifiedBadge}</span>
                        )}
                      </div>

                      {rep.needs_resolution_verification && (
                        <div className="text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 rounded px-2 py-0.5 inline-block">
                          {t.authorityReview.verificationRequiredBadge}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Right Detail & Actions */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {detailLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">...</div>
          ) : !selectedDetail ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {t.authorityReview.selectPrompt}
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold font-mono-tabular px-2.5 py-1 rounded bg-[#F5F8F6] border border-slate-200 text-[#064E3B]">
                      {selectedDetail.report_id}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-[#102A43]">
                      {pick(selectedDetail.category_name)}
                    </span>
                    <span
                      data-testid="authority-detail-status"
                      className={`text-xs font-bold px-2.5 py-1 rounded ${getStatusBadgeClass(
                        selectedDetail.current_status
                      )}`}
                    >
                      {t.statuses[selectedDetail.current_status]}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-[#102A43]">{selectedDetail.title}</h3>
                </div>

                <button
                  type="button"
                  onClick={() => onViewReportOnMap(selectedDetail.report_id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43]"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                  <span>{t.authorityReview.openMapBtn}</span>
                </button>
              </div>

              {/* FR26 Resolution Verification Panel (when completion requested) */}
              {selectedDetail.needs_resolution_verification && (
                <section
                  data-testid="resolution-verification-panel"
                  className="p-5 rounded-xl border-2 border-amber-300 bg-amber-50 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="w-5 h-5 text-amber-800" aria-hidden="true" />
                    <h4 className="text-base font-bold text-amber-950">
                      {t.authorityReview.verifySectionHeading}
                    </h4>
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    {t.authorityReview.verifyPrompt}
                  </p>

                  {canMutate && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label
                          htmlFor="verify-remarks"
                          className="block text-xs font-semibold text-amber-950 mb-1"
                        >
                          {t.authorityReview.verifyRemarksLabel}
                        </label>
                        <input
                          id="verify-remarks"
                          type="text"
                          value={verifyRemarks}
                          onChange={(e) => setVerifyRemarks(e.target.value)}
                          placeholder={t.authorityReview.verifyRemarksPlaceholder}
                          className="w-full h-9 px-3 rounded-lg border border-amber-300 bg-white text-xs text-[#102A43]"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={verifying || verifyRemarks.trim().length < 3}
                          onClick={() => void handleVerifyResolution('approve_resolved')}
                          data-testid="approve-resolved-btn"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {verifying
                              ? t.authorityReview.verifyingBtn
                              : t.authorityReview.approveResolvedBtn}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={verifying || verifyRemarks.trim().length < 3}
                          onClick={() => void handleVerifyResolution('return_to_in_progress')}
                          data-testid="return-rework-btn"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 text-xs font-semibold disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.authorityReview.returnWorkBtn}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Summary & Metadata (No reporter email/phone) */}
              <div className="space-y-3">
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {selectedDetail.description}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F5F8F6] border border-slate-200 text-xs">
                  <div className="space-y-1">
                    <div className="text-slate-500">{t.tracking.locationLabel}</div>
                    <div className="font-semibold text-[#102A43]">
                      {selectedDetail.location.area_name} — {selectedDetail.location.address}
                    </div>
                    <div className="font-mono-tabular text-slate-600">
                      {selectedDetail.location.latitude.toFixed(5)},{' '}
                      {selectedDetail.location.longitude.toFixed(5)}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-slate-500">{t.authorityReview.submittedByLabel}</div>
                    <div className="font-semibold text-[#102A43]">
                      {selectedDetail.reporter.full_name}
                    </div>
                    <div className="font-mono-tabular text-slate-600">
                      {selectedDetail.submitted_at.slice(0, 19).replace('T', ' ')} UTC
                    </div>
                  </div>
                </div>
              </div>

              {/* AI Analysis Summary */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[#102A43] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
                  <span>{t.authorityReview.aiSectionHeading}</span>
                </h4>
                {selectedDetail.latest_analysis ? (
                  <div className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${getSeverityBadgeClass(
                          selectedDetail.latest_analysis.severity_level
                        )}`}
                      >
                        {t.severities[selectedDetail.latest_analysis.severity_level]}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-bold text-[#102A43]">
                        {t.priorities[selectedDetail.latest_analysis.priority_level]} (
                        {selectedDetail.latest_analysis.priority_score}/100)
                      </span>
                    </div>
                    {selectedDetail.analyses[0]?.reasoning && (
                      <p className="text-slate-700 leading-relaxed">
                        {selectedDetail.analyses[0].reasoning}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600">
                    {t.authorityReview.noAiYet}
                  </div>
                )}
              </div>

              {/* Evidence Preview */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[#102A43]">
                  {t.authorityReview.evidenceHeading} ({selectedDetail.evidence.length})
                </h4>
                {selectedDetail.evidence.length === 0 ? (
                  <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600">
                    {t.authorityReview.noEvidence}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedDetail.evidence.map((ev) => {
                      const url = apiClient.getEvidenceUrl(selectedDetail.report_id, ev.evidence_id);
                      const isPdf = ev.file_type === 'application/pdf';
                      return (
                        <div
                          key={ev.evidence_id}
                          className="rounded-lg border border-slate-200 bg-[#F5F8F6] overflow-hidden"
                        >
                          {isPdf ? (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-3 flex items-center gap-2 text-xs font-semibold text-[#087A4B] hover:underline"
                            >
                              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>{t.tracking.viewPdfLabel}</span>
                            </a>
                          ) : (
                            <img
                              src={url}
                              alt={`${selectedDetail.report_id} evidence`}
                              className="w-full h-36 object-cover bg-slate-100"
                            />
                          )}
                          <div className="px-3 py-1.5 text-[11px] font-mono-tabular text-slate-500 border-t border-slate-200">
                            {ev.evidence_id}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* FR24 Assign Maintenance Team */}
              {canMutate && (
                <form
                  onSubmit={handleAssignTeam}
                  className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
                    <h4 className="text-sm font-bold text-[#102A43]">
                      {t.authorityReview.assignSectionHeading}
                    </h4>
                  </div>

                  {selectedDetail.current_status === 'resolved' ||
                  selectedDetail.current_status === 'rejected' ? null : hasOpenOrCompletedUnverifiedAssignment ? (
                    <div className="text-xs text-slate-700">
                      {t.authorityReview.activeAssignmentNotice}
                    </div>
                  ) : teams.length === 0 ? (
                    <div className="text-xs text-amber-800">{t.authorityReview.noActiveTeams}</div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="assign-team-select"
                            className="block text-xs font-semibold text-[#102A43] mb-1"
                          >
                            {t.authorityReview.assigneeLabel}
                          </label>
                          <select
                            id="assign-team-select"
                            value={assigneeId}
                            onChange={(e) => setAssigneeId(e.target.value)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                          >
                            {teams.map((tm) => (
                              <option key={tm.user_id} value={tm.user_id}>
                                {tm.full_name} ({tm.active_assignment_count})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="assign-due-date"
                            className="block text-xs font-semibold text-[#102A43] mb-1"
                          >
                            {t.authorityReview.dueDateLabel}
                          </label>
                          <input
                            id="assign-due-date"
                            type="date"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-mono-tabular text-[#102A43]"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="assign-remarks"
                          className="block text-xs font-semibold text-[#102A43] mb-1"
                        >
                          {t.authorityReview.assignRemarksLabel}
                        </label>
                        <input
                          id="assign-remarks"
                          type="text"
                          value={assignRemarks}
                          onChange={(e) => setAssignRemarks(e.target.value)}
                          placeholder={t.authorityReview.assignRemarksPlaceholder}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={assigning}
                        data-testid="assign-maintenance-btn"
                        className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {assigning ? t.authorityReview.assigningBtn : t.authorityReview.assignBtn}
                        </span>
                      </button>
                    </div>
                  )}
                </form>
              )}

              {/* Status Update Form */}
              {canMutate && selectedDetail.current_status !== 'resolved' && (
                <form
                  onSubmit={handleSaveStatus}
                  className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-3"
                >
                  <h4 className="text-sm font-bold text-[#102A43]">
                    {t.authorityReview.statusSectionHeading}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="auth-status-select"
                        className="block text-xs font-semibold text-[#102A43] mb-1"
                      >
                        {t.authorityReview.newStatusLabel}
                      </label>
                      <select
                        id="auth-status-select"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value as ReportStatus)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                      >
                        {REPORT_STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {t.statuses[st]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="auth-status-remarks"
                        className="block text-xs font-semibold text-[#102A43] mb-1"
                      >
                        {t.authorityReview.statusRemarksLabel}
                      </label>
                      <input
                        id="auth-status-remarks"
                        type="text"
                        value={statusRemarks}
                        onChange={(e) => setStatusRemarks(e.target.value)}
                        placeholder={t.authorityReview.statusRemarksPlaceholder}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingStatus || statusRemarks.trim().length < 3}
                    className="h-9 px-4 rounded-lg bg-[#102A43] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {savingStatus
                      ? t.authorityReview.savingStatusBtn
                      : t.authorityReview.saveStatusBtn}
                  </button>
                </form>
              )}

              {/* FR10 Update Report Details Form */}
              {canMutate && (
                <form
                  onSubmit={handleSaveDetails}
                  className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
                    <h4 className="text-sm font-bold text-[#102A43]">
                      {t.authorityReview.editSectionHeading}
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="edit-title"
                        className="block text-xs font-semibold text-[#102A43] mb-1"
                      >
                        {t.authorityReview.titleLabel}
                      </label>
                      <input
                        id="edit-title"
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-category"
                        className="block text-xs font-semibold text-[#102A43] mb-1"
                      >
                        {t.authorityReview.categoryLabel}
                      </label>
                      <select
                        id="edit-category"
                        value={editCategoryId}
                        onChange={(e) => setEditCategoryId(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                      >
                        {categories.map((cat) => (
                          <option key={cat.category_id} value={cat.category_id}>
                            {pick(cat.category_name)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-area"
                        className="block text-xs font-semibold text-[#102A43] mb-1"
                      >
                        {t.authorityReview.areaLabel}
                      </label>
                      <input
                        id="edit-area"
                        type="text"
                        value={editArea}
                        onChange={(e) => setEditArea(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-address"
                        className="block text-xs font-semibold text-[#102A43] mb-1"
                      >
                        {t.authorityReview.addressLabel}
                      </label>
                      <input
                        id="edit-address"
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-desc"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.authorityReview.descriptionLabel}
                    </label>
                    <textarea
                      id="edit-desc"
                      rows={2}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="edit-remarks"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.authorityReview.editRemarksLabel}
                    </label>
                    <input
                      id="edit-remarks"
                      type="text"
                      value={editRemarks}
                      onChange={(e) => setEditRemarks(e.target.value)}
                      placeholder={t.authorityReview.editRemarksPlaceholder}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingDetails || editRemarks.trim().length < 3}
                    className="h-9 px-4 rounded-lg border border-[#087A4B] text-[#087A4B] hover:bg-[#087A4B] hover:text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {savingDetails
                      ? t.authorityReview.savingDetailsBtn
                      : t.authorityReview.saveDetailsBtn}
                  </button>
                </form>
              )}

              {/* Assignments & Field Updates Log */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <h4 className="text-sm font-bold text-[#102A43]">
                  {t.authorityReview.assignmentsHistoryHeading}
                </h4>
                {selectedDetail.assignments.length === 0 ? (
                  <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600">
                    {t.authorityReview.noAssignmentsYet}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedDetail.assignments.map((asg) => (
                      <div
                        key={asg.assignment_id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-tabular font-bold text-[#102A43]">
                            {asg.assignment_id} · {asg.assigned_to_name}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold text-[#064E3B]">
                            {t.maintenanceQueue.assignmentStatuses[asg.assignment_status]}
                          </span>
                        </div>
                        <div className="text-slate-600 font-mono-tabular">
                          {t.maintenanceQueue.dueDateLabel}: {asg.due_date}
                        </div>

                        {asg.updates.length > 0 && (
                          <ul className="space-y-1.5 pt-1.5 border-t border-slate-200">
                            {asg.updates.map((upd) => (
                              <li key={upd.update_id} className="text-xs text-slate-700">
                                <span className="font-semibold text-[#102A43]">
                                  [{t.maintenanceQueue.updateTypes[upd.update_type]}]
                                </span>{' '}
                                {upd.remarks}{' '}
                                <span className="text-slate-500 font-mono-tabular">
                                  ({upd.updated_at.slice(0, 16).replace('T', ' ')})
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ReportHistory Timeline */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <h4 className="text-sm font-bold text-[#102A43]">
                  {t.authorityReview.historyHeading}
                </h4>
                <ol className="space-y-2">
                  {selectedDetail.history.map((item) => (
                    <li
                      key={item.history_id}
                      className="p-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#102A43]">
                          {item.previous_status
                            ? `${t.statuses[item.previous_status]} → ${t.statuses[item.new_status]}`
                            : `${t.tracking.initialStatusTag}: ${t.statuses[item.new_status]}`}
                        </span>
                        <span className="font-mono-tabular text-slate-500">
                          {item.changed_at.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                      <div className="text-slate-700">{item.remarks}</div>
                      <div className="text-[11px] text-slate-500">{item.changed_by_name}</div>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
