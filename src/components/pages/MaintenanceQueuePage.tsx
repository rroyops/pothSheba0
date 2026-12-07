import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  MapPin,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  MAX_EVIDENCE_BATCH_BYTES,
  MAX_EVIDENCE_FILES_PER_REPORT,
  validateEvidenceMetadata,
} from '../../../shared/validation';
import { useLanguage } from '../../i18n/useLanguage';
import {
  ApiClientError,
  apiClient,
  type AssignmentStatusValue,
  type MaintenanceQueueItemDto,
  type MaintenanceUpdateTypeValue,
} from '../../services/apiClient';
import type { UserAccount } from '../../types/domain';

interface MaintenanceQueuePageProps {
  currentUser: UserAccount;
  onViewReportOnMap: (reportId: string) => void;
  onAlertsMutated: () => void;
}

const ASSIGNMENT_FILTER_OPTIONS: AssignmentStatusValue[] = [
  'pending',
  'accepted',
  'in_progress',
  'completed',
];

const UPDATE_TYPES: MaintenanceUpdateTypeValue[] = ['inspection', 'progress', 'resolution'];

export function MaintenanceQueuePage({
  currentUser,
  onViewReportOnMap,
  onAlertsMutated,
}: MaintenanceQueuePageProps) {
  const { t } = useLanguage();
  const isMaintenanceTeam = currentUser.role === 'maintenance_team';
  const evidenceInputRef = useRef<HTMLInputElement | null>(null);

  const [assignments, setAssignments] = useState<MaintenanceQueueItemDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // FR25 progress update form
  const [updateType, setUpdateType] = useState<MaintenanceUpdateTypeValue>('inspection');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // FR6 field evidence upload state
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  const loadAssignments = useCallback(
    async (preserveId?: string | null) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await apiClient.listMaintenanceAssignments({
          assignment_status: filterStatus,
        });
        setAssignments(res.assignments);
        const target = preserveId ?? selectedId;
        if (target && res.assignments.some((a) => a.assignment_id === target)) {
          setSelectedId(target);
        } else if (res.assignments.length > 0) {
          setSelectedId(res.assignments[0].assignment_id);
        } else {
          setSelectedId(null);
        }
      } catch (err) {
        setErrorMessage(
          err instanceof ApiClientError ? err.message : t.maintenanceQueue.errors.DEFAULT
        );
      } finally {
        setLoading(false);
      }
    },
    [filterStatus, selectedId, t.maintenanceQueue.errors.DEFAULT]
  );

  useEffect(() => {
    void loadAssignments();
  }, [filterStatus]);

  const selected = assignments.find((a) => a.assignment_id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) return;
    if (selected.assignment_status === 'pending') {
      setUpdateType('inspection');
    } else if (
      selected.assignment_status === 'accepted' ||
      selected.assignment_status === 'in_progress'
    ) {
      setUpdateType('progress');
    }
    setRemarks('');
    setEvidenceFiles([]);
    if (evidenceInputRef.current) {
      evidenceInputRef.current.value = '';
    }
  }, [selected?.assignment_id, selected?.assignment_status]);

  const resolveError = (err: unknown): string => {
    if (err instanceof ApiClientError) {
      if (err.code && t.maintenanceQueue.errors[err.code]) {
        return t.maintenanceQueue.errors[err.code];
      }
      if (err.code && t.reportForm.validation[err.code]) {
        return t.reportForm.validation[err.code];
      }
      return err.message;
    }
    return t.maintenanceQueue.errors.DEFAULT;
  };

  const handleSubmitUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);
    try {
      const res = await apiClient.submitMaintenanceUpdate(selected.assignment_id, {
        update_type: updateType,
        remarks,
      });
      setRemarks('');
      setSuccessMessage(t.maintenanceQueue.updateSavedMsg);
      await loadAssignments(res.assignment.assignment_id);
      onAlertsMutated();
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectEvidenceFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (!selected || picked.length === 0) {
      setEvidenceFiles([]);
      return;
    }
    setErrorMessage(null);
    setSuccessMessage(null);

    if (selected.report.evidence.length + picked.length > MAX_EVIDENCE_FILES_PER_REPORT) {
      setErrorMessage(t.reportForm.validation.TOO_MANY_EVIDENCE_FILES);
      setEvidenceFiles([]);
      e.target.value = '';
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
        setEvidenceFiles([]);
        e.target.value = '';
        return;
      }
    }

    const totalBatchBytes = picked.reduce((sum, f) => sum + f.size, 0);
    if (totalBatchBytes > MAX_EVIDENCE_BATCH_BYTES) {
      setErrorMessage(t.reportForm.validation.EVIDENCE_BATCH_TOO_LARGE);
      setEvidenceFiles([]);
      e.target.value = '';
      return;
    }

    setEvidenceFiles(picked);
  };

  const handleUploadEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || evidenceFiles.length === 0) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setUploadingEvidence(true);
    try {
      await apiClient.attachReportEvidence(selected.report_id, evidenceFiles);
      setEvidenceFiles([]);
      if (evidenceInputRef.current) {
        evidenceInputRef.current.value = '';
      }
      setSuccessMessage(t.maintenanceQueue.evidenceSavedMsg);
      await loadAssignments(selected.assignment_id);
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setUploadingEvidence(false);
    }
  };

  const pendingCount = assignments.filter(
    (a) => a.assignment_status === 'pending' || a.assignment_status === 'accepted'
  ).length;
  const inProgressCount = assignments.filter((a) => a.assignment_status === 'in_progress').length;
  const awaitingVerificationCount = assignments.filter(
    (a) => a.assignment_status === 'completed' && a.report.current_status !== 'resolved'
  ).length;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-[#102A43]">
              {t.maintenanceQueue.pageTitle}
            </h2>
            <p className="text-sm text-slate-600">{t.maintenanceQueue.pageSubtitle}</p>
          </div>

          <div className="w-full lg:w-64 shrink-0">
            <label
              htmlFor="maint-filter-status"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              {t.maintenanceQueue.filterStatusLabel}
            </label>
            <select
              id="maint-filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-medium text-[#102A43]"
            >
              <option value="all">{t.maintenanceQueue.allAssignmentsOption}</option>
              {ASSIGNMENT_FILTER_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {t.maintenanceQueue.assignmentStatuses[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">{t.maintenanceQueue.metrics.totalAssigned}</div>
            <div className="text-xl font-bold font-mono-tabular text-[#102A43] mt-0.5">
              {assignments.length}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">{t.maintenanceQueue.metrics.pendingAccept}</div>
            <div className="text-xl font-bold font-mono-tabular text-[#102A43] mt-0.5">
              {pendingCount}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200">
            <div className="text-xs text-sky-900">{t.maintenanceQueue.metrics.inProgress}</div>
            <div className="text-xl font-bold font-mono-tabular text-sky-950 mt-0.5">
              {inProgressCount}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
            <div className="text-xs text-amber-900">
              {t.maintenanceQueue.metrics.awaitingVerification}
            </div>
            <div className="text-xl font-bold font-mono-tabular text-amber-950 mt-0.5">
              {awaitingVerificationCount}
            </div>
          </div>
        </div>

        {!isMaintenanceTeam && (
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950">
            {t.maintenanceQueue.authorityOversightBanner}
          </div>
        )}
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
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#102A43] flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
              <span>{t.maintenanceQueue.metrics.totalAssigned}</span>
            </h3>
            <span className="text-xs font-mono-tabular px-2 py-0.5 rounded bg-[#F5F8F6] text-slate-600">
              {assignments.length}
            </span>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">...</div>
          ) : assignments.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              {t.maintenanceQueue.emptyQueue}
            </div>
          ) : (
            <ul className="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
              {assignments.map((item) => {
                const isSelected = selected?.assignment_id === item.assignment_id;
                return (
                  <li key={item.assignment_id}>
                    <button
                      type="button"
                      data-testid={`assignment-card-${item.assignment_id}`}
                      onClick={() => {
                        setErrorMessage(null);
                        setSuccessMessage(null);
                        setSelectedId(item.assignment_id);
                      }}
                      className={`w-full text-left p-3.5 rounded-lg border transition-colors space-y-1.5 ${
                        isSelected
                          ? 'border-[#087A4B] bg-emerald-50/70'
                          : 'border-slate-200 bg-[#F5F8F6] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono-tabular font-bold text-[#064E3B]">
                          {item.report_id} · {item.assignment_id}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-[#102A43]">
                          {t.maintenanceQueue.assignmentStatuses[item.assignment_status]}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-[#102A43] line-clamp-1">
                        {item.report.title}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span>{item.report.location.area_name}</span>
                        <span className="font-mono-tabular">
                          {t.maintenanceQueue.dueDateLabel}: {item.due_date}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {!selected ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {t.maintenanceQueue.selectPrompt}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold font-mono-tabular px-2.5 py-1 rounded bg-[#F5F8F6] border border-slate-200 text-[#064E3B]">
                      {selected.assignment_id}
                    </span>
                    <span className="font-semibold px-2.5 py-1 rounded bg-slate-100 text-[#102A43]">
                      {t.maintenanceQueue.assignmentStatuses[selected.assignment_status]}
                    </span>
                    <span className="font-semibold px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-[#064E3B]">
                      {t.statuses[selected.report.current_status]}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-[#102A43]">{selected.report.title}</h3>
                </div>

                <button
                  type="button"
                  onClick={() => onViewReportOnMap(selected.report_id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43]"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                  <span>{t.maintenanceQueue.openMapBtn}</span>
                </button>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {selected.report.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F5F8F6] border border-slate-200 text-xs">
                <div className="space-y-1">
                  <div className="text-slate-500">{t.maintenanceQueue.locationLabel}</div>
                  <div className="font-semibold text-[#102A43]">
                    {selected.report.location.area_name} — {selected.report.location.address}
                  </div>
                  <div className="font-mono-tabular text-slate-600">
                    {selected.report.location.latitude.toFixed(5)},{' '}
                    {selected.report.location.longitude.toFixed(5)}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-slate-500">
                    {t.maintenanceQueue.assignedToLabel} / {t.maintenanceQueue.dueDateLabel}
                  </div>
                  <div className="font-semibold text-[#102A43]">
                    {selected.assigned_to_name} ({selected.assigned_by_name})
                  </div>
                  <div className="font-mono-tabular text-slate-600 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
                    <span>{selected.due_date}</span>
                  </div>
                </div>
              </div>

              {selected.report.current_status === 'resolved' ? (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-[#064E3B]">
                  {t.maintenanceQueue.resolvedClosedBanner}
                </div>
              ) : selected.assignment_status === 'completed' ? (
                <div
                  data-testid="completion-requested-banner"
                  className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-900"
                >
                  {t.maintenanceQueue.completionRequestedBanner}
                </div>
              ) : null}

              {/* FR25 & FR26 Field Update Form (only assigned Maintenance Team while not closed/completed) */}
              {isMaintenanceTeam &&
                selected.assignment_status !== 'completed' &&
                selected.report.current_status !== 'resolved' &&
                selected.report.current_status !== 'rejected' && (
                  <form
                    onSubmit={handleSubmitUpdate}
                    className="p-4 rounded-xl border border-slate-200 bg-[#F5F8F6] space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
                      <h4 className="text-sm font-bold text-[#102A43]">
                        {t.maintenanceQueue.submitUpdateHeading}
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="maint-update-type"
                          className="block text-xs font-semibold text-[#102A43] mb-1"
                        >
                          {t.maintenanceQueue.updateTypeLabel}
                        </label>
                        <select
                          id="maint-update-type"
                          value={updateType}
                          onChange={(e) =>
                            setUpdateType(e.target.value as MaintenanceUpdateTypeValue)
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                        >
                          {UPDATE_TYPES.map((ut) => (
                            <option key={ut} value={ut}>
                              {t.maintenanceQueue.updateTypes[ut]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="maint-update-remarks"
                          className="block text-xs font-semibold text-[#102A43] mb-1"
                        >
                          {t.maintenanceQueue.remarksLabel}
                        </label>
                        <input
                          id="maint-update-remarks"
                          type="text"
                          value={remarks}
                          onChange={(e) => setRemarks(e.target.value)}
                          placeholder={t.maintenanceQueue.remarksPlaceholder}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#102A43]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || remarks.trim().length < 3}
                      data-testid="submit-maintenance-update-btn"
                      className="h-9 px-4 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {submitting
                        ? t.maintenanceQueue.submittingBtn
                        : updateType === 'resolution'
                          ? t.maintenanceQueue.submitCompletionBtn
                          : t.maintenanceQueue.submitUpdateBtn}
                    </button>
                  </form>
                )}

              {/* Evidence Preview & Field Evidence Upload */}
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#102A43]">
                  {t.maintenanceQueue.evidenceHeading} ({selected.report.evidence.length})
                </h4>

                {selected.report.evidence.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selected.report.evidence.map((ev) => {
                      const url = apiClient.getEvidenceUrl(selected.report_id, ev.evidence_id);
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
                              alt={`${selected.report_id} evidence`}
                              className="w-full h-32 object-cover bg-slate-100"
                            />
                          )}
                          <div className="px-3 py-1.5 text-[11px] font-mono-tabular text-slate-500 border-t border-slate-200">
                            {ev.evidence_id}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600">
                    {t.tracking.noEvidence}
                  </div>
                )}

                {isMaintenanceTeam &&
                  selected.report.current_status !== 'resolved' &&
                  selected.report.current_status !== 'rejected' &&
                  selected.report.evidence.length < MAX_EVIDENCE_FILES_PER_REPORT && (
                  <form
                    onSubmit={handleUploadEvidence}
                    className="p-3.5 rounded-xl border border-slate-200 bg-[#F5F8F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 flex-1">
                      <label
                        htmlFor="maint-evidence-input"
                        className="block text-xs font-semibold text-[#102A43]"
                      >
                        {t.maintenanceQueue.addFieldEvidenceLabel}
                      </label>
                      <input
                        ref={evidenceInputRef}
                        id="maint-evidence-input"
                        type="file"
                        multiple
                        accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handleSelectEvidenceFiles}
                        className="text-xs text-slate-600"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={uploadingEvidence || evidenceFiles.length === 0}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#102A43] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {uploadingEvidence
                          ? t.maintenanceQueue.uploadingEvidenceBtn
                          : t.maintenanceQueue.uploadEvidenceBtn}
                      </span>
                    </button>
                  </form>
                )}
              </div>

              {/* Chronological Field Updates */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <h4 className="text-sm font-bold text-[#102A43]">
                  {t.maintenanceQueue.updatesTimelineHeading}
                </h4>
                {selected.updates.length === 0 ? (
                  <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs text-slate-600">
                    {t.maintenanceQueue.noUpdatesYet}
                  </div>
                ) : (
                  <ol className="space-y-2">
                    {selected.updates.map((upd) => (
                      <li
                        key={upd.update_id}
                        className="p-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#064E3B]">
                            {t.maintenanceQueue.updateTypes[upd.update_type]}
                          </span>
                          <span className="font-mono-tabular text-slate-500">
                            {upd.updated_at.slice(0, 19).replace('T', ' ')}
                          </span>
                        </div>
                        <div className="text-[#102A43]">{upd.remarks}</div>
                        <div className="text-[11px] text-slate-500">{upd.updated_by_name}</div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {/* ReportHistory */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <h4 className="text-sm font-bold text-[#102A43]">
                  {t.maintenanceQueue.reportHistoryHeading}
                </h4>
                <ol className="space-y-2">
                  {selected.history.map((h) => (
                    <li
                      key={h.history_id}
                      className="p-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#102A43]">
                          {h.previous_status
                            ? `${t.statuses[h.previous_status]} → ${t.statuses[h.new_status]}`
                            : `${t.tracking.initialStatusTag}: ${t.statuses[h.new_status]}`}
                        </span>
                        <span className="font-mono-tabular text-slate-500">
                          {h.changed_at.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                      <div className="text-slate-700">{h.remarks}</div>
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
