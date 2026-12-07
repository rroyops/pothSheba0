import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  History,
  MapPin,
  Search,
  Upload,
} from 'lucide-react';
import {
  ALL_REPORT_STATUSES,
  MAX_EVIDENCE_BATCH_BYTES,
  MAX_EVIDENCE_FILES_PER_REPORT,
  validateEvidenceMetadata,
} from '../../../shared/validation';
import { ROLE_DEFINITIONS } from '../../config/navigation';
import { pickText } from '../../i18n/translations';
import { useLanguage } from '../../i18n/useLanguage';
import {
  ApiClientError,
  apiClient,
  type ReportDetail,
  type ReportSummary,
} from '../../services/apiClient';
import type { ReportStatus, UserAccount } from '../../types/domain';

interface TrackReportsPageProps {
  currentUser: UserAccount;
  initialReportId?: string | null;
}

const OVERSIGHT_ROLES = new Set(['municipal_authority', 'traffic_safety', 'administrator']);
const STATUS_TRANSITION_ROLES = new Set(['municipal_authority', 'administrator']);

function formatTimestamp(iso: string, lang: 'bn' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getStatusBadgeClass(status: ReportStatus): string {
  switch (status) {
    case 'submitted':
      return 'bg-slate-100 text-[#102A43]';
    case 'validated':
      return 'bg-emerald-100 text-[#064E3B]';
    case 'under_review':
      return 'bg-amber-100 text-amber-900';
    case 'assigned':
    case 'in_progress':
      return 'bg-sky-100 text-sky-900';
    case 'resolved':
      return 'bg-[#087A4B] text-white';
    case 'rejected':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

export function TrackReportsPage({ currentUser, initialReportId }: TrackReportsPageProps) {
  const { language, t } = useLanguage();
  const evidenceInputRef = useRef<HTMLInputElement | null>(null);

  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState<ReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [nextStatus, setNextStatus] = useState<ReportStatus>('validated');
  const [remarks, setRemarks] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  const isOversight = OVERSIGHT_ROLES.has(currentUser.role);
  const canRecordStatus = STATUS_TRANSITION_ROLES.has(currentUser.role);

  const resolveErrorText = useCallback(
    (err: unknown): string => {
      if (err instanceof ApiClientError) {
        if (err.code && t.tracking.errors[err.code]) {
          return t.tracking.errors[err.code];
        }
        if (err.code && t.reportForm.validation[err.code]) {
          return t.reportForm.validation[err.code];
        }
        return err.message || t.tracking.errors.DEFAULT;
      }
      return t.tracking.errors.DEFAULT;
    },
    [t.reportForm.validation, t.tracking.errors]
  );

  const loadReportDetail = useCallback(
    async (reportId: string) => {
      setDetailLoading(true);
      setErrorMessage(null);
      setActionSuccess(null);
      try {
        const res = await apiClient.getReportById(reportId);
        setSelectedReport(res.report);
        setNextStatus(res.report.current_status);
      } catch (err) {
        setErrorMessage(resolveErrorText(err));
      } finally {
        setDetailLoading(false);
      }
    },
    [resolveErrorText]
  );

  const loadReportList = useCallback(
    async (query?: string, autoSelectId?: string | null) => {
      setListLoading(true);
      setErrorMessage(null);
      try {
        const res = await apiClient.listReports(query);
        setReports(res.reports);
        if (autoSelectId) {
          await loadReportDetail(autoSelectId);
        } else if (res.reports.length > 0) {
          await loadReportDetail(res.reports[0].report_id);
        } else {
          setSelectedReport(null);
        }
      } catch (err) {
        setErrorMessage(resolveErrorText(err));
      } finally {
        setListLoading(false);
      }
    },
    [loadReportDetail, resolveErrorText]
  );

  useEffect(() => {
    void loadReportList(undefined, initialReportId ?? null);
  }, [initialReportId, loadReportList]);

  const handleSearch = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setActionSuccess(null);

    const trimmed = searchInput.trim();
    if (!trimmed) {
      await loadReportList();
      return;
    }

    // Direct Report ID lookup exercises exact FR23 ownership checks cleanly
    if (/^PS-/i.test(trimmed)) {
      await loadReportDetail(trimmed);
      return;
    }

    await loadReportList(trimmed);
  };

  const handleShowAll = () => {
    setSearchInput('');
    setActionSuccess(null);
    void loadReportList();
  };

  const handleAttachMoreEvidence = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!selectedReport || picked.length === 0) return;

    setErrorMessage(null);
    setActionSuccess(null);

    if (selectedReport.evidence.length + picked.length > MAX_EVIDENCE_FILES_PER_REPORT) {
      setErrorMessage(t.reportForm.validation.TOO_MANY_EVIDENCE_FILES);
      return;
    }

    for (const file of picked) {
      const check = validateEvidenceMetadata({
        file_type: file.type.trim().toLowerCase(),
        file_size_bytes: file.size,
      });
      if (!check.valid) {
        const code = check.issues[0]?.code ?? 'DEFAULT';
        setErrorMessage(t.reportForm.validation[code] ?? t.reportForm.validation.DEFAULT);
        return;
      }
    }

    const totalBatchBytes = picked.reduce((sum, f) => sum + f.size, 0);
    if (totalBatchBytes > MAX_EVIDENCE_BATCH_BYTES) {
      setErrorMessage(t.reportForm.validation.EVIDENCE_BATCH_TOO_LARGE);
      return;
    }

    setUploadingEvidence(true);
    try {
      await apiClient.attachReportEvidence(selectedReport.report_id, picked);
      await loadReportDetail(selectedReport.report_id);
      const refreshedList = await apiClient.listReports(searchInput.trim() || undefined);
      setReports(refreshedList.reports);
      setActionSuccess(t.tracking.evidenceUploadedMsg);
    } catch (err) {
      setErrorMessage(resolveErrorText(err));
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedReport) return;
    setErrorMessage(null);
    setActionSuccess(null);

    if (remarks.trim().length < 3) {
      setErrorMessage(t.tracking.errors.DEFAULT);
      return;
    }

    setSavingStatus(true);
    try {
      const res = await apiClient.updateReportStatus(
        selectedReport.report_id,
        nextStatus,
        remarks.trim()
      );
      setSelectedReport(res.report);
      setRemarks('');
      setActionSuccess(t.tracking.statusUpdatedMsg);
      const refreshed = await apiClient.listReports(searchInput.trim() || undefined);
      setReports(refreshed.reports);
    } catch (err) {
      setErrorMessage(resolveErrorText(err));
    } finally {
      setSavingStatus(false);
    }
  };

  const roleLabel = (roleId: string) => {
    const def = ROLE_DEFINITIONS.find((r) => r.id === roleId);
    return def ? pickText(def.shortName, language) : roleId;
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-2xl font-bold text-[#102A43]">{t.tracking.pageTitle}</h2>
          <p className="text-sm text-slate-600 mt-1">{t.tracking.pageSubtitle}</p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="track-search-input"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t.tracking.searchPlaceholder}
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {t.tracking.searchBtn}
            </button>
            <button
              type="button"
              onClick={handleShowAll}
              className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-[#102A43] transition-colors whitespace-nowrap"
            >
              {t.tracking.showAllBtn}
            </button>
          </div>
        </form>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-[#064E3B] flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#087A4B]" aria-hidden="true" />
          <span>{actionSuccess}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#102A43]">
              {isOversight ? t.tracking.allReportsHeading : t.tracking.myReportsHeading}
            </h3>
            <span className="text-xs font-mono-tabular px-2 py-0.5 rounded bg-[#F5F8F6] text-slate-600">
              {reports.length}
            </span>
          </div>

          {listLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">...</div>
          ) : reports.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">{t.tracking.emptyList}</div>
          ) : (
            <ul className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
              {reports.map((item) => {
                const isSelected = selectedReport?.report_id === item.report_id;
                return (
                  <li key={item.report_id}>
                    <button
                      type="button"
                      onClick={() => void loadReportDetail(item.report_id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors space-y-1.5 ${
                        isSelected
                          ? 'border-[#087A4B] bg-emerald-50/70'
                          : 'border-slate-200 bg-[#F5F8F6] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold font-mono-tabular text-[#064E3B]">
                          {item.report_id}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${getStatusBadgeClass(
                            item.current_status
                          )}`}
                        >
                          {t.statuses[item.current_status]}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-[#102A43] line-clamp-1">
                        {item.title}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{item.location.area_name}</span>
                        <span>{pickText(item.category_name, language)}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {detailLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">...</div>
          ) : !selectedReport ? (
            <div className="py-12 text-center text-sm text-slate-500">{t.tracking.selectPrompt}</div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      data-testid="detail-report-id"
                      className="text-xs font-bold font-mono-tabular px-2.5 py-1 rounded bg-[#F5F8F6] border border-slate-200 text-[#064E3B]"
                    >
                      {selectedReport.report_id}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-[#102A43]">
                      {pickText(selectedReport.category_name, language)}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-[#102A43] pt-1">
                    {selectedReport.title}
                  </h3>
                </div>

                <span
                  data-testid="detail-current-status"
                  className={`px-3 py-1 rounded-md text-xs font-bold ${getStatusBadgeClass(
                    selectedReport.current_status
                  )}`}
                >
                  {t.statuses[selectedReport.current_status]}
                </span>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {selectedReport.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F5F8F6] border border-slate-200 text-xs">
                <div className="space-y-1">
                  <div className="text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                    <span>{t.tracking.locationLabel}</span>
                  </div>
                  <div className="font-semibold text-[#102A43]">
                    {selectedReport.location.area_name} — {selectedReport.location.address}
                  </div>
                  <div className="font-mono-tabular text-slate-600">
                    {selectedReport.location.latitude.toFixed(5)},{' '}
                    {selectedReport.location.longitude.toFixed(5)}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                    <span>{t.tracking.submittedAtLabel}</span>
                  </div>
                  <div className="font-semibold text-[#102A43]">
                    {formatTimestamp(selectedReport.submitted_at, language)}
                  </div>
                  <div className="text-slate-600">
                    {t.tracking.submittedByLabel}: {selectedReport.reporter.full_name} (
                    {roleLabel(selectedReport.reporter.role)})
                  </div>
                </div>
              </div>

              {/* Supporting Evidence (FR6) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#102A43]">
                    {t.tracking.evidenceHeading}
                  </h4>

                  {(currentUser.role !== 'traffic_safety' ||
                    selectedReport.reporter.user_id === currentUser.user_id) &&
                    selectedReport.evidence.length < MAX_EVIDENCE_FILES_PER_REPORT && (
                    <>
                      <input
                        ref={evidenceInputRef}
                        type="file"
                        multiple
                        accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handleAttachMoreEvidence}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingEvidence}
                        onClick={() => evidenceInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:border-[#087A4B] text-xs font-semibold text-[#102A43] transition-colors disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                        <span>
                          {uploadingEvidence
                            ? t.tracking.uploadingBtn
                            : t.tracking.uploadEvidenceBtn}
                        </span>
                      </button>
                    </>
                  )}
                </div>

                {selectedReport.evidence.length === 0 ? (
                  <div className="text-xs text-slate-500 p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
                    {t.tracking.noEvidence}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedReport.evidence.map((ev) => {
                      const fileUrl = apiClient.getEvidenceUrl(
                        selectedReport.report_id,
                        ev.evidence_id
                      );
                      const isPdf = ev.file_type === 'application/pdf';
                      return (
                        <div
                          key={ev.evidence_id}
                          className="rounded-lg border border-slate-200 bg-[#F5F8F6] p-3 space-y-2"
                        >
                          {isPdf ? (
                            <a
                              href={fileUrl}
                              download={`evidence-${ev.evidence_id}.pdf`}
                              className="inline-flex items-center gap-2 text-xs font-semibold text-[#064E3B] hover:underline"
                            >
                              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>{t.tracking.viewPdfLabel}</span>
                            </a>
                          ) : (
                            <img
                              src={fileUrl}
                              alt={`${selectedReport.report_id} ${ev.evidence_id}`}
                              className="w-full h-36 object-cover rounded-md border border-slate-200 bg-white"
                            />
                          )}
                          <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono-tabular">
                            <span>{ev.file_type}</span>
                            <span>{formatTimestamp(ev.uploaded_at, language)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Chronological ReportHistory (FR28) */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
                  <h4 className="text-sm font-bold text-[#102A43]">{t.tracking.historyHeading}</h4>
                </div>

                <ol data-testid="report-history-list" className="space-y-2.5">
                  {selectedReport.history.map((entry) => (
                    <li
                      key={entry.history_id}
                      className="p-3 rounded-lg border border-slate-200 bg-[#F5F8F6] space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                          <span className="text-slate-500">
                            {entry.previous_status
                              ? t.statuses[entry.previous_status]
                              : t.tracking.initialStatusTag}
                          </span>
                          <span className="text-slate-400">→</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${getStatusBadgeClass(
                              entry.new_status
                            )}`}
                          >
                            {t.statuses[entry.new_status]}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono-tabular">
                          {formatTimestamp(entry.changed_at, language)}
                        </span>
                      </div>
                      <p className="text-xs text-[#102A43]">{entry.remarks}</p>
                      <div className="text-[11px] text-slate-500">
                        {entry.changed_by_name} ({roleLabel(entry.changed_by_role)})
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Authority/Admin Status Transition Form (FR28) */}
              {canRecordStatus && (
                <form
                  onSubmit={handleStatusUpdate}
                  className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3"
                >
                  <h4 className="text-sm font-bold text-[#064E3B]">
                    {t.tracking.statusUpdateTitle}
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="track-next-status"
                        className="block text-xs font-semibold text-[#102A43] mb-1"
                      >
                        {t.tracking.newStatusLabel}
                      </label>
                      <select
                        id="track-next-status"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value as ReportStatus)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-[#102A43]"
                      >
                        {ALL_REPORT_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {t.statuses[status]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="track-status-remarks"
                        className="block text-xs font-semibold text-[#102A43] mb-1"
                      >
                        {t.tracking.remarksLabel}
                      </label>
                      <input
                        id="track-status-remarks"
                        type="text"
                        required
                        minLength={3}
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder={t.tracking.remarksPlaceholder}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-[#102A43]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingStatus || remarks.trim().length < 3}
                      className="h-9 px-4 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold transition-colors disabled:opacity-60"
                    >
                      {savingStatus ? t.tracking.savingStatusBtn : t.tracking.saveStatusBtn}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
