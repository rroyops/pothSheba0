import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  LocateFixed,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import brokenDrainageImg from '../../assets/images/contextual_broken_drainage_1796552860897.jpg';
import damagedRoadImg from '../../assets/images/contextual_damaged_road_1796552861137.jpg';
import potholeImg from '../../assets/images/contextual_pothole_1796552859494.jpg';
import trafficHazardImg from '../../assets/images/contextual_traffic_hazard_1796552862756.jpg';
import waterloggingImg from '../../assets/images/contextual_waterlogging_1796552860126.jpg';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_BATCH_BYTES,
  MAX_EVIDENCE_FILES_PER_REPORT,
  MAX_EVIDENCE_SIZE_BYTES,
  validateCoordinates,
  validateEvidenceMetadata,
  validateReportPayload,
} from '../../../shared/validation';
import { pickText } from '../../i18n/translations';
import { useLanguage } from '../../i18n/useLanguage';
import {
  ApiClientError,
  apiClient,
  type CategoryRecord,
  type ReportDetail,
} from '../../services/apiClient';
import { BangladeshLocationPicker } from '../maps/BangladeshLocationPicker';

interface ReportIssuePageProps {
  onNavigateToTrack: (reportId: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ReportIssuePage({ onNavigateToTrack }: ReportIssuePageProps) {
  const { language, t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [areaName, setAreaName] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdReport, setCreatedReport] = useState<ReportDetail | null>(null);
  const [failedGuideKeys, setFailedGuideKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    apiClient
      .listCategories()
      .then((res) => {
        if (!active) return;
        setCategories(res.categories);
        if (res.categories.length > 0) {
          setCategoryId((prev) => prev || res.categories[0].category_id);
        }
      })
      .catch(() => {
        if (!active) return;
        setErrorMessage(t.reportForm.validation.DEFAULT);
      })
      .finally(() => {
        if (active) setCategoriesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t.reportForm.validation]);

  const coordStatus = (() => {
    if (!latitude.trim() || !longitude.trim()) return 'pending' as const;
    const lat = Number(latitude);
    const lng = Number(longitude);
    const check = validateCoordinates(lat, lng, { requireBangladeshBounds: true });
    if (!check.valid) {
      return check.reason === 'nan' ? ('nan' as const) : ('outside' as const);
    }
    return 'valid' as const;
  })();

  const handleSelectMapCoordinates = (lat: number, lng: number) => {
    setLatitude(String(lat));
    setLongitude(String(lng));
    setGpsAccuracyMeters(null);
    setGpsNotice(null);
    setErrorMessage(null);
  };

  const handleUseCurrentLocation = () => {
    setGpsNotice(null);
    setGpsAccuracyMeters(null);
    setErrorMessage(null);

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsNotice(t.reportForm.gpsUnavailable);
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsLoading(false);
        const lat = Number(position.coords.latitude.toFixed(5));
        const lng = Number(position.coords.longitude.toFixed(5));
        const check = validateCoordinates(lat, lng, { requireBangladeshBounds: true });
        if (!check.valid) {
          setGpsNotice(t.reportForm.gpsOutsideBangladesh);
          return;
        }
        setLatitude(String(lat));
        setLongitude(String(lng));
        if (Number.isFinite(position.coords.accuracy)) {
          setGpsAccuracyMeters(Math.round(position.coords.accuracy));
        }
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsNotice(t.reportForm.gpsPermissionDenied);
        } else {
          setGpsNotice(t.reportForm.gpsUnavailable);
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleFilesSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (picked.length === 0) return;

    if (files.length + picked.length > MAX_EVIDENCE_FILES_PER_REPORT) {
      setErrorMessage(t.reportForm.validation.TOO_MANY_EVIDENCE_FILES);
      return;
    }

    const accepted: File[] = [];
    for (const file of picked) {
      const mime = file.type.trim().toLowerCase();
      const check = validateEvidenceMetadata({
        file_type: mime,
        file_size_bytes: file.size,
      });
      if (!check.valid) {
        const code = check.issues[0]?.code ?? 'DEFAULT';
        setErrorMessage(t.reportForm.validation[code] ?? t.reportForm.validation.DEFAULT);
        return;
      }
      accepted.push(file);
    }

    const totalBatchBytes = [...files, ...accepted].reduce((sum, f) => sum + f.size, 0);
    if (totalBatchBytes > MAX_EVIDENCE_BATCH_BYTES) {
      setErrorMessage(t.reportForm.validation.EVIDENCE_BATCH_TOO_LARGE);
      return;
    }

    setFiles((prev) => [...prev, ...accepted]);
  };

  const handleRemoveFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
    setErrorMessage(null);
  };

  const resolveApiError = (err: unknown): string => {
    if (err instanceof ApiClientError) {
      if (err.code === 'VALIDATION_ERROR' && err.issues && err.issues.length > 0) {
        const code = err.issues[0].code;
        return t.reportForm.validation[code] ?? err.issues[0].message;
      }
      if (err.code && t.reportForm.validation[err.code]) {
        return t.reportForm.validation[err.code];
      }
      return err.message || t.reportForm.validation.DEFAULT;
    }
    return t.reportForm.validation.DEFAULT;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    const latNum = latitude.trim() === '' ? Number.NaN : Number(latitude);
    const lngNum = longitude.trim() === '' ? Number.NaN : Number(longitude);

    const check = validateReportPayload({
      title,
      description,
      category_id: categoryId,
      latitude: latNum,
      longitude: lngNum,
      address,
      area_name: areaName,
    });

    if (!check.valid) {
      const code = check.issues[0]?.code ?? 'DEFAULT';
      setErrorMessage(t.reportForm.validation[code] ?? t.reportForm.validation.DEFAULT);
      return;
    }

    if (files.length > MAX_EVIDENCE_FILES_PER_REPORT) {
      setErrorMessage(t.reportForm.validation.TOO_MANY_EVIDENCE_FILES);
      return;
    }

    const totalSubmitBytes = files.reduce((sum, f) => sum + f.size, 0);
    if (totalSubmitBytes > MAX_EVIDENCE_BATCH_BYTES) {
      setErrorMessage(t.reportForm.validation.EVIDENCE_BATCH_TOO_LARGE);
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiClient.createReport({
        title: title.trim(),
        description: description.trim(),
        category_id: categoryId,
        latitude: latNum,
        longitude: lngNum,
        address: address.trim(),
        area_name: areaName.trim(),
        files,
      });
      setCreatedReport(response.report);
    } catch (err) {
      setErrorMessage(resolveApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setCreatedReport(null);
    setTitle('');
    setDescription('');
    setAreaName('');
    setAddress('');
    setLatitude('');
    setLongitude('');
    setFiles([]);
    setGpsAccuracyMeters(null);
    setGpsNotice(null);
    setErrorMessage(null);
  };

  if (createdReport) {
    return (
      <div className="max-w-3xl mx-auto">
        <section className="bg-white border border-emerald-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#087A4B] text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-[#102A43]">{t.reportForm.successTitle}</h2>
              <p className="text-sm text-slate-600">{t.reportForm.successBody}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#F5F8F6] border border-slate-200">
            <div>
              <div className="text-xs text-slate-500">{t.reportForm.generatedIdLabel}</div>
              <div
                data-testid="created-report-id"
                className="text-base font-bold font-mono-tabular text-[#064E3B] mt-0.5"
              >
                {createdReport.report_id}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{t.reportForm.categoryLabel}</div>
              <div className="text-sm font-semibold text-[#102A43] mt-0.5">
                {pickText(createdReport.category_name, language)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{t.overview.tableHeaders.status}</div>
              <div className="mt-1">
                <span className="inline-flex px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-100 text-[#064E3B]">
                  {t.statuses[createdReport.current_status]}
                </span>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-[#102A43]">{createdReport.title}</div>
            <div>
              {createdReport.location.area_name} — {createdReport.location.address} (
              <span className="font-mono-tabular">
                {createdReport.location.latitude.toFixed(5)}, {createdReport.location.longitude.toFixed(5)}
              </span>
              )
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigateToTrack(createdReport.report_id)}
              className="inline-flex items-center justify-center h-10 px-5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-sm font-semibold transition-colors"
            >
              {t.reportForm.trackNewReportBtn}
            </button>
            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center justify-center h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-[#102A43] transition-colors"
            >
              {t.reportForm.submitAnotherBtn}
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
        <h2 className="text-2xl font-bold text-[#102A43]">{t.reportForm.pageTitle}</h2>
        <p className="text-sm text-slate-600 leading-relaxed">{t.reportForm.pageSubtitle}</p>
      </section>

      {/* Issue Category Reference Guide (Clearly Labeled Illustrative Examples) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#102A43]">{t.reportForm.referenceGuideTitle}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t.reportForm.referenceGuideSubtitle}</p>
          </div>
          <span className="text-[11px] font-medium text-[#064E3B] bg-[#F5F8F6] border border-slate-200 px-2.5 py-1 rounded-md self-start">
            {t.reportForm.referenceDisclaimer}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { key: 'pothole' as const, src: potholeImg, catId: 'cat_pothole' },
            { key: 'waterlogging' as const, src: waterloggingImg, catId: 'cat_waterlogging' },
            { key: 'damaged_road' as const, src: damagedRoadImg, catId: 'cat_pothole' },
            { key: 'broken_drainage' as const, src: brokenDrainageImg, catId: 'cat_waterlogging' },
            { key: 'traffic_hazard' as const, src: trafficHazardImg, catId: 'cat_hazard' },
          ].map((item) => {
            if (failedGuideKeys[item.key]) return null;
            const label = t.reportForm.referenceCategories[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  if (categories.some((c) => c.category_id === item.catId)) {
                    setCategoryId(item.catId);
                  }
                }}
                className="group text-left rounded-lg border border-slate-200 bg-[#F5F8F6] overflow-hidden hover:border-[#087A4B] transition-colors"
              >
                <img
                  src={item.src}
                  alt={label}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedGuideKeys((prev) => ({ ...prev, [item.key]: true }))}
                  className="w-full h-20 object-cover"
                />
                <div className="px-2.5 py-1.5 text-[11px] font-semibold text-[#102A43] truncate group-hover:text-[#087A4B]">
                  {label}
                </div>
              </button>
            );
          })}
        </div>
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

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label
                htmlFor="report-title"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {t.reportForm.titleLabel}
              </label>
              <input
                id="report-title"
                name="title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.reportForm.titlePlaceholder}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
              />
            </div>

            <div>
              <label
                htmlFor="report-category"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {t.reportForm.categoryLabel}
              </label>
              <select
                id="report-category"
                name="category_id"
                disabled={categoriesLoading || categories.length === 0}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
              >
                {categories.map((cat) => (
                  <option key={cat.category_id} value={cat.category_id}>
                    {pickText(cat.category_name, language)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="report-description"
              className="block text-xs font-semibold text-[#102A43] mb-1.5"
            >
              {t.reportForm.descriptionLabel}
            </label>
            <textarea
              id="report-description"
              name="description"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.reportForm.descriptionPlaceholder}
              className="w-full p-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
            />
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold text-[#102A43]">
              {t.reportForm.locationSectionTitle}
            </h3>

            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={gpsLoading}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#087A4B] bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] text-xs font-semibold transition-colors disabled:opacity-60"
            >
              <LocateFixed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{gpsLoading ? t.reportForm.gpsLoadingBtn : t.reportForm.useGpsBtn}</span>
            </button>
          </div>

          {gpsNotice && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              {gpsNotice}
            </div>
          )}

          {gpsAccuracyMeters !== null && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#064E3B] font-mono-tabular">
              {t.reportForm.gpsAccuracyNote} {gpsAccuracyMeters} m
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="report-area"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {t.reportForm.areaLabel}
              </label>
              <input
                id="report-area"
                name="area_name"
                type="text"
                required
                value={areaName}
                onChange={(e) => setAreaName(e.target.value)}
                placeholder={t.reportForm.areaPlaceholder}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
              />
            </div>

            <div>
              <label
                htmlFor="report-address"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {t.reportForm.addressLabel}
              </label>
              <input
                id="report-address"
                name="address"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t.reportForm.addressPlaceholder}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
              />
            </div>

            <div>
              <label
                htmlFor="report-latitude"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {t.reportForm.latitudeLabel}
              </label>
              <input
                id="report-latitude"
                name="latitude"
                type="number"
                step="0.00001"
                required
                value={latitude}
                onChange={(e) => {
                  setLatitude(e.target.value);
                  setGpsAccuracyMeters(null);
                }}
                placeholder="23.80690"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm font-mono-tabular text-[#102A43] focus:outline-none focus:border-[#087A4B]"
              />
            </div>

            <div>
              <label
                htmlFor="report-longitude"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {t.reportForm.longitudeLabel}
              </label>
              <input
                id="report-longitude"
                name="longitude"
                type="number"
                step="0.00001"
                required
                value={longitude}
                onChange={(e) => {
                  setLongitude(e.target.value);
                  setGpsAccuracyMeters(null);
                }}
                placeholder="90.36870"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm font-mono-tabular text-[#102A43] focus:outline-none focus:border-[#087A4B]"
              />
            </div>
          </div>

          <div
            className={`text-xs px-3 py-2 rounded-lg border ${
              coordStatus === 'valid'
                ? 'bg-emerald-50 border-emerald-200 text-[#064E3B]'
                : coordStatus === 'pending'
                  ? 'bg-slate-50 border-slate-200 text-slate-600'
                  : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {coordStatus === 'valid'
              ? t.reportForm.coordsValidMsg
              : coordStatus === 'pending'
                ? t.reportForm.coordsPendingMsg
                : coordStatus === 'nan'
                  ? t.reportForm.validation.COORDINATES_NAN
                  : t.reportForm.validation.OUTSIDE_BANGLADESH_BOUNDS}
          </div>

          <BangladeshLocationPicker
            latitude={latitude}
            longitude={longitude}
            onSelectCoordinates={handleSelectMapCoordinates}
          />
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#102A43]">
              {t.reportForm.evidenceSectionTitle}
            </h3>
            <p className="text-xs text-slate-600">{t.reportForm.evidenceHint}</p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
            onChange={handleFilesSelected}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={files.length >= MAX_EVIDENCE_FILES_PER_REPORT}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-slate-300 bg-[#F5F8F6] hover:bg-emerald-50 hover:border-[#087A4B] text-xs sm:text-sm font-semibold text-[#102A43] transition-colors disabled:opacity-50"
            >
              <Upload className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
              <span>{t.reportForm.selectFilesBtn}</span>
            </button>
            <span className="text-xs text-slate-500 font-mono-tabular">
              {files.length} / {MAX_EVIDENCE_FILES_PER_REPORT} ·{' '}
              {language === 'bn' ? 'সর্বোচ্চ' : 'max'} {formatBytes(MAX_EVIDENCE_SIZE_BYTES)} ·{' '}
              {ALLOWED_EVIDENCE_MIME_TYPES.map((m) => m.split('/')[1].toUpperCase()).join(', ')}
            </span>
          </div>

          {files.length > 0 && (
            <ul className="space-y-2">
              {files.map((file, idx) => (
                <li
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {file.type === 'application/pdf' ? (
                      <FileText className="w-4 h-4 text-[#102A43] shrink-0" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-[#087A4B] shrink-0" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#102A43] truncate">{file.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono-tabular">
                        {file.type || (language === 'bn' ? 'অজানা' : 'unknown')} ·{' '}
                        {formatBytes(file.size)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFile(idx)}
                    aria-label={`${t.reportForm.removeFileBtn} ${file.name}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.reportForm.removeFileBtn}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="pt-3 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 h-10 px-6 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? t.reportForm.submittingBtn : t.reportForm.submitBtn}</span>
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
