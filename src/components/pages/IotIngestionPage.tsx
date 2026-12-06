import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { validateCoordinates, validateSensorRegistrationPayload } from '../../../shared/validation';
import { pickText } from '../../i18n/translations';
import { useLanguage } from '../../i18n/useLanguage';
import {
  ApiClientError,
  apiClient,
  type AIAnalysisRecordDto,
  type AIReportCandidate,
  type AIStatusResponse,
  type IoTSensorRecord,
  type SensorReadingRecord,
} from '../../services/apiClient';
import type { NavPageId, SensorSourceType, SensorStatus, UserAccount } from '../../types/domain';
import { BangladeshLocationPicker } from '../maps/BangladeshLocationPicker';

interface IotIngestionPageProps {
  currentUser: UserAccount;
  onSelectPage: (pageId: NavPageId) => void;
}

type ActiveTab = 'sensors_telemetry' | 'ai_analysis';
type SensorType = IoTSensorRecord['sensor_type'];

const DEFAULT_TELEMETRY_META: Record<SensorType, { data_type: string; unit: string }> = {
  water_depth: { data_type: 'water_depth_cm', unit: 'cm' },
  road_vibration: { data_type: 'vibration_rms', unit: 'mm/s' },
  traffic_density: { data_type: 'traffic_flow', unit: 'veh/min' },
  visibility: { data_type: 'visibility_range', unit: 'm' },
};

function severityBadgeClass(level: AIAnalysisRecordDto['severity_level']): string {
  switch (level) {
    case 'critical':
      return 'bg-red-100 text-red-900 border-red-200';
    case 'high':
      return 'bg-amber-100 text-amber-900 border-amber-200';
    case 'medium':
      return 'bg-sky-100 text-sky-900 border-sky-200';
    default:
      return 'bg-emerald-100 text-[#064E3B] border-emerald-200';
  }
}

function originBadgeClass(origin: IoTSensorRecord['telemetry_origin']): string {
  if (origin === 'SIMULATED') {
    return 'bg-amber-100 text-amber-900 border-amber-300';
  }
  if (origin === 'EXTERNAL_API') {
    return 'bg-sky-100 text-sky-900 border-sky-300';
  }
  return 'bg-emerald-100 text-[#064E3B] border-emerald-300';
}

function statusBadgeClass(status: SensorStatus): string {
  if (status === 'online') return 'text-[#064E3B] bg-emerald-50 border-emerald-200';
  if (status === 'intermittent') return 'text-amber-900 bg-amber-50 border-amber-200';
  return 'text-red-800 bg-red-50 border-red-200';
}

export function IotIngestionPage({ currentUser, onSelectPage }: IotIngestionPageProps) {
  const { language, t } = useLanguage();

  const canWriteIoT =
    currentUser.role === 'iot_data_team' || currentUser.role === 'administrator';
  const canTriggerAI =
    currentUser.role === 'iot_data_team' ||
    currentUser.role === 'municipal_authority' ||
    currentUser.role === 'traffic_safety' ||
    currentUser.role === 'administrator';

  const [activeTab, setActiveTab] = useState<ActiveTab>('sensors_telemetry');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [sensors, setSensors] = useState<IoTSensorRecord[]>([]);
  const [readings, setReadings] = useState<SensorReadingRecord[]>([]);
  const [aiStatus, setAiStatus] = useState<AIStatusResponse | null>(null);
  const [candidates, setCandidates] = useState<AIReportCandidate[]>([]);
  const [analyses, setAnalyses] = useState<AIAnalysisRecordDto[]>([]);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);

  // Register sensor form
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [regSensorId, setRegSensorId] = useState('');
  const [regSensorType, setRegSensorType] = useState<SensorType>('water_depth');
  const [regSourceType, setRegSourceType] = useState<SensorSourceType>('simulated_iot');
  const [regSensorStatus, setRegSensorStatus] = useState<SensorStatus>('online');
  const [regAreaName, setRegAreaName] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regLat, setRegLat] = useState('23.80690');
  const [regLng, setRegLng] = useState('90.36870');
  const [registering, setRegistering] = useState(false);

  // Manual ingest form
  const [ingestSensorId, setIngestSensorId] = useState('');
  const [ingestDataType, setIngestDataType] = useState('water_depth_cm');
  const [ingestValue, setIngestValue] = useState('28.5');
  const [ingestUnit, setIngestUnit] = useState('cm');
  const [ingestReportId, setIngestReportId] = useState('');
  const [ingesting, setIngesting] = useState(false);

  // Seeding & simulation buttons
  const [seeding, setSeeding] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  // AI Analysis trigger form
  const [analyzeReportId, setAnalyzeReportId] = useState('');
  const [analyzeReadingId, setAnalyzeReadingId] = useState('');
  const [forceReanalyze, setForceReanalyze] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  const resolveError = useCallback(
    (err: unknown): string => {
      if (err instanceof ApiClientError) {
        if (err.code === 'VALIDATION_ERROR' && err.issues && err.issues.length > 0) {
          const code = err.issues[0].code;
          return (
            t.iotAi.errors[code] ??
            t.reportForm.validation[code] ??
            err.issues[0].message
          );
        }
        if (err.code && t.iotAi.errors[err.code]) {
          return t.iotAi.errors[err.code];
        }
        return err.message || t.iotAi.errors.DEFAULT;
      }
      return t.iotAi.errors.DEFAULT;
    },
    [t.iotAi.errors, t.reportForm.validation]
  );

  const loadWorkspaceData = useCallback(async (): Promise<IoTSensorRecord[]> => {
    setErrorMessage(null);
    const [sensorsRes, readingsRes, statusRes, candidatesRes, analysesRes] = await Promise.all([
      apiClient.listIoTSensors(),
      apiClient.listIoTReadings({ limit: 50 }),
      apiClient.getAIStatus(),
      apiClient.listAIReportCandidates(),
      apiClient.listAIAnalyses(),
    ]);

    setSensors(sensorsRes.sensors);
    setReadings(readingsRes.readings);
    setAiStatus(statusRes);
    setCandidates(candidatesRes.reports);
    setAnalyses(analysesRes.analyses);

    setAnalyzeReportId((prev) => {
      if (prev && candidatesRes.reports.some((r) => r.report_id === prev)) return prev;
      return candidatesRes.reports[0]?.report_id ?? '';
    });

    setSelectedAnalysisId((prev) => {
      if (prev && analysesRes.analyses.some((a) => a.analysis_id === prev)) return prev;
      return analysesRes.analyses[0]?.analysis_id ?? null;
    });

    return sensorsRes.sensors;
  }, []);

  useEffect(() => {
    if (sensors.length === 0) {
      if (ingestSensorId !== '') setIngestSensorId('');
      return;
    }
    if (!ingestSensorId || !sensors.some((s) => s.sensor_id === ingestSensorId)) {
      const first = sensors[0];
      const meta = DEFAULT_TELEMETRY_META[first.sensor_type];
      setIngestSensorId(first.sensor_id);
      setIngestDataType(meta.data_type);
      setIngestUnit(meta.unit);
    }
  }, [sensors, ingestSensorId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadWorkspaceData()
      .catch((err) => {
        if (active) setErrorMessage(resolveError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadWorkspaceData, resolveError]);

  const activeSimulatedSensorCount = useMemo(
    () =>
      sensors.filter((s) => s.source_type === 'simulated_iot' && s.sensor_status !== 'offline')
        .length,
    [sensors]
  );

  const onlineSensorCount = useMemo(
    () => sensors.filter((s) => s.sensor_status === 'online').length,
    [sensors]
  );

  const selectedAnalysis = useMemo(
    () => analyses.find((a) => a.analysis_id === selectedAnalysisId) ?? analyses[0] ?? null,
    [analyses, selectedAnalysisId]
  );

  const handleIngestSensorChange = (sensorId: string, overrideSensor?: IoTSensorRecord) => {
    setIngestSensorId(sensorId);
    const sensor = overrideSensor ?? sensors.find((s) => s.sensor_id === sensorId);
    if (sensor) {
      const meta = DEFAULT_TELEMETRY_META[sensor.sensor_type];
      setIngestDataType(meta.data_type);
      setIngestUnit(meta.unit);
    }
  };

  const handleSeedSimulated = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setSeeding(true);
    try {
      const res = await apiClient.seedSimulatedIoTSensors();
      await loadWorkspaceData();
      setSuccessMessage(
        language === 'bn'
          ? `${res.createdCount}টি ডেমো সিমুলেটেড সেন্সর প্রস্তুত হয়েছে।`
          : `Initialized ${res.createdCount} clearly labeled SIMULATED demo sensors.`
      );
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setSeeding(false);
    }
  };

  const handleGenerateSimulatedTelemetry = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setSimulating(true);
    try {
      const res = await apiClient.simulateIoTTelemetry();
      await loadWorkspaceData();
      setSuccessMessage(
        language === 'bn'
          ? `${res.readings.length}টি সিমুলেটেড টেলিমেট্রি রিডিং তৈরি ও সংরক্ষণ করা হয়েছে।`
          : `Generated and stored ${res.readings.length} SIMULATED telemetry readings.`
      );
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setSimulating(false);
    }
  };

  const handleRegisterSensor = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const latNum = Number(regLat);
    const lngNum = Number(regLng);
    const check = validateSensorRegistrationPayload({
      sensor_id: regSensorId,
      sensor_type: regSensorType,
      source_type: regSourceType,
      sensor_status: regSensorStatus,
      latitude: latNum,
      longitude: lngNum,
      address: regAddress,
      area_name: regAreaName,
    });

    if (!check.valid) {
      const code = check.issues[0]?.code;
      setErrorMessage(
        (code && (t.iotAi.errors[code] ?? t.reportForm.validation[code])) ??
          check.issues[0]?.message ??
          t.iotAi.errors.DEFAULT
      );
      return;
    }

    setRegistering(true);
    try {
      const res = await apiClient.registerIoTSensor({
        sensor_id: regSensorId.trim(),
        sensor_type: regSensorType,
        source_type: regSourceType,
        sensor_status: regSensorStatus,
        latitude: latNum,
        longitude: lngNum,
        address: regAddress.trim(),
        area_name: regAreaName.trim(),
      });
      await loadWorkspaceData();
      handleIngestSensorChange(res.sensor.sensor_id, res.sensor);
      setRegSensorId('');
      setRegAreaName('');
      setRegAddress('');
      setShowRegisterForm(false);
      setSuccessMessage(
        language === 'bn'
          ? `সেন্সর ${res.sensor.sensor_id} সফলভাবে নিবন্ধিত হয়েছে।`
          : `Registered sensor ${res.sensor.sensor_id} successfully.`
      );
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setRegistering(false);
    }
  };

  const handleStatusUpdate = async (sensorId: string, nextStatus: SensorStatus) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setUpdatingStatusId(sensorId);
    try {
      await apiClient.updateIoTSensorStatus(sensorId, nextStatus);
      await loadWorkspaceData();
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const valNum = Number(ingestValue);
    if (!ingestSensorId) {
      setErrorMessage(t.iotAi.errors.UNKNOWN_SENSOR);
      return;
    }

    setIngesting(true);
    try {
      const targetSensor = sensors.find((s) => s.sensor_id === ingestSensorId);
      const res = await apiClient.ingestIoTReading({
        sensor_id: ingestSensorId,
        report_id: ingestReportId || null,
        source_type: targetSensor?.source_type,
        data_type: ingestDataType.trim(),
        value: valNum,
        unit: ingestUnit.trim(),
      });
      await loadWorkspaceData();
      setSuccessMessage(`${res.reading.reading_id} (${res.reading.value} ${res.reading.unit})`);
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setIngesting(false);
    }
  };

  const handleRunAnalysis = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!analyzeReportId) {
      setErrorMessage(t.iotAi.noReportsPrompt);
      return;
    }

    setAnalyzing(true);
    try {
      const res = await apiClient.analyzeReport({
        report_id: analyzeReportId,
        reading_id: analyzeReadingId || null,
        force: forceReanalyze,
      });
      await loadWorkspaceData();
      setSelectedAnalysisId(res.analysis.analysis_id);
      setSuccessMessage(
        `${res.analysis.analysis_id} · ${t.severities[res.analysis.severity_level]} (${res.analysis.priority_score}/100)`
      );
    } catch (err) {
      setErrorMessage(resolveError(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const regCoordCheck = validateCoordinates(Number(regLat), Number(regLng), {
    requireBangladeshBounds: true,
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <h2 className="text-2xl font-bold text-[#102A43]">{t.iotAi.pageTitle}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{t.iotAi.pageSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadWorkspaceData()
                .catch((err) => setErrorMessage(resolveError(err)))
                .finally(() => setLoading(false));
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43] self-start shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div className="p-3.5 rounded-lg bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">{t.iotAi.metrics.registeredSensors}</div>
            <div
              data-testid="metric-registered-sensors"
              className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1"
            >
              {sensors.length}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">{t.iotAi.metrics.onlineSensors}</div>
            <div className="text-2xl font-bold font-mono-tabular text-[#087A4B] mt-1">
              {onlineSensorCount}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">{t.iotAi.metrics.totalReadings}</div>
            <div
              data-testid="metric-total-readings"
              className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1"
            >
              {readings.length}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#F5F8F6] border border-slate-200">
            <div className="text-xs text-slate-500">{t.iotAi.metrics.aiAnalyses}</div>
            <div
              data-testid="metric-ai-analyses"
              className="text-2xl font-bold font-mono-tabular text-[#102A43] mt-1"
            >
              {analyses.length}
            </div>
          </div>
        </div>

        {analyses.length === 0 && (readings.length > 0 || candidates.length === 0) && (
          <p className="text-xs text-slate-600 leading-relaxed bg-[#F5F8F6] border border-slate-200 rounded-lg px-3.5 py-2.5">
            {t.iotAi.aiPipelineClarification}
          </p>
        )}

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label={t.iotAi.pageTitle}
          className="flex flex-wrap gap-2 pt-2 border-t border-slate-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sensors_telemetry'}
            onClick={() => {
              setActiveTab('sensors_telemetry');
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'sensors_telemetry'
                ? 'bg-[#087A4B] text-white'
                : 'bg-[#F5F8F6] text-[#102A43] border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Cpu className="w-4 h-4" aria-hidden="true" />
            <span>{t.iotAi.tabs.sensorsTelemetry}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ai_analysis'}
            onClick={() => {
              setActiveTab('ai_analysis');
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'ai_analysis'
                ? 'bg-[#087A4B] text-white'
                : 'bg-[#F5F8F6] text-[#102A43] border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Brain className="w-4 h-4" aria-hidden="true" />
            <span>{t.iotAi.tabs.aiAnalysis}</span>
          </button>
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

      {successMessage && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-[#064E3B] flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#087A4B]" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {activeTab === 'sensors_telemetry' && (
        <div className="space-y-6">
          {!canWriteIoT ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
              {t.iotAi.readOnlyTelemetryNote}
            </div>
          ) : (
            <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSeedSimulated}
                  disabled={seeding}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  <Database className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{seeding ? t.iotAi.seedingBtn : t.iotAi.seedSimulatedBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleGenerateSimulatedTelemetry}
                  disabled={simulating || activeSimulatedSensorCount === 0}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{simulating ? t.iotAi.simulatingBtn : t.iotAi.simulateBatchBtn}</span>
                </button>
              </div>

              <button
                type="button"
                aria-expanded={showRegisterForm}
                onClick={() => setShowRegisterForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#087A4B] bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.iotAi.registerSensorTitle}</span>
              </button>
            </section>
          )}

          {/* Register New Sensor Form (FR11) */}
          {canWriteIoT && showRegisterForm && (
            <section className="bg-white border border-emerald-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#102A43]">
                {t.iotAi.registerSensorTitle}
              </h3>
              <form onSubmit={handleRegisterSensor} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-sensor-id"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.iotAi.sensorIdLabel}
                    </label>
                    <input
                      id="reg-sensor-id"
                      type="text"
                      required
                      value={regSensorId}
                      onChange={(e) => setRegSensorId(e.target.value)}
                      placeholder="IOT-DHK-WL-10"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-sensor-type"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.iotAi.sensorTypeLabel}
                    </label>
                    <select
                      id="reg-sensor-type"
                      value={regSensorType}
                      onChange={(e) => setRegSensorType(e.target.value as SensorType)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                    >
                      <option value="water_depth">{t.iotAi.sensorTypes.water_depth}</option>
                      <option value="road_vibration">{t.iotAi.sensorTypes.road_vibration}</option>
                      <option value="traffic_density">{t.iotAi.sensorTypes.traffic_density}</option>
                      <option value="visibility">{t.iotAi.sensorTypes.visibility}</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-source-type"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.iotAi.sourceTypeLabel}
                    </label>
                    <select
                      id="reg-source-type"
                      value={regSourceType}
                      onChange={(e) => setRegSourceType(e.target.value as SensorSourceType)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                    >
                      <option value="simulated_iot">{t.iotAi.sourceTypes.simulated_iot}</option>
                      <option value="physical_iot">{t.iotAi.sourceTypes.physical_iot}</option>
                      <option value="external_api">{t.iotAi.sourceTypes.external_api}</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-sensor-status"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.iotAi.sensorStatusLabel}
                    </label>
                    <select
                      id="reg-sensor-status"
                      value={regSensorStatus}
                      onChange={(e) => setRegSensorStatus(e.target.value as SensorStatus)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                    >
                      <option value="online">{t.iotAi.sensorStatuses.online}</option>
                      <option value="intermittent">{t.iotAi.sensorStatuses.intermittent}</option>
                      <option value="offline">{t.iotAi.sensorStatuses.offline}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-area"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.reportForm.areaLabel}
                    </label>
                    <input
                      id="reg-area"
                      type="text"
                      required
                      value={regAreaName}
                      onChange={(e) => setRegAreaName(e.target.value)}
                      placeholder={t.reportForm.areaPlaceholder}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-address"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.reportForm.addressLabel}
                    </label>
                    <input
                      id="reg-address"
                      type="text"
                      required
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder={t.reportForm.addressPlaceholder}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-lat"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.reportForm.latitudeLabel}
                    </label>
                    <input
                      id="reg-lat"
                      type="number"
                      step="0.00001"
                      required
                      value={regLat}
                      onChange={(e) => setRegLat(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-lng"
                      className="block text-xs font-semibold text-[#102A43] mb-1"
                    >
                      {t.reportForm.longitudeLabel}
                    </label>
                    <input
                      id="reg-lng"
                      type="number"
                      step="0.00001"
                      required
                      value={regLng}
                      onChange={(e) => setRegLng(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                    />
                  </div>
                </div>

                {!regCoordCheck.valid && (
                  <p className="text-xs text-red-700">{t.reportForm.validation.OUTSIDE_BANGLADESH_BOUNDS}</p>
                )}

                <BangladeshLocationPicker
                  latitude={regLat}
                  longitude={regLng}
                  onSelectCoordinates={(lat, lng) => {
                    setRegLat(String(lat));
                    setRegLng(String(lng));
                  }}
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={registering}
                    className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{registering ? t.iotAi.registeringSensorBtn : t.iotAi.registerSensorBtn}</span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Registered Sensors List */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-[#102A43]">{t.iotAi.sensorsHeading}</h3>
            {sensors.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs sm:text-sm text-slate-600 text-center">
                {t.iotAi.noSensors}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {sensors.map((sensor) => (
                  <article
                    key={sensor.sensor_id}
                    className="p-4 rounded-xl bg-[#F5F8F6] border border-slate-200 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold font-mono-tabular text-[#102A43]">
                          {sensor.sensor_id}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {t.iotAi.sensorTypes[sensor.sensor_type]}
                        </div>
                      </div>
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-bold tracking-wide ${originBadgeClass(
                          sensor.telemetry_origin
                        )}`}
                      >
                        {t.iotAi.telemetryOrigins[sensor.telemetry_origin]}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-0.5">
                      <div className="font-medium text-[#102A43]">{sensor.location.area_name}</div>
                      <div>{sensor.location.address}</div>
                      <div className="font-mono-tabular text-[11px] text-slate-500">
                        {sensor.location.latitude.toFixed(4)}, {sensor.location.longitude.toFixed(4)}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                      <div className="text-xs">
                        <span className="text-slate-500 block">{t.iotAi.lastReadingLabel}</span>
                        {sensor.last_reading ? (
                          <span className="font-mono-tabular font-semibold text-[#102A43]">
                            {sensor.last_reading.value} {sensor.last_reading.unit}
                          </span>
                        ) : (
                          <span className="text-slate-400">{t.iotAi.noReadingYet}</span>
                        )}
                      </div>

                      {canWriteIoT ? (
                        <select
                          aria-label={`${t.iotAi.sensorStatusLabel} ${sensor.sensor_id}`}
                          value={sensor.sensor_status}
                          disabled={updatingStatusId === sensor.sensor_id}
                          onChange={(e) =>
                            handleStatusUpdate(sensor.sensor_id, e.target.value as SensorStatus)
                          }
                          className={`h-8 px-2 rounded-md border text-xs font-semibold ${statusBadgeClass(
                            sensor.sensor_status
                          )}`}
                        >
                          <option value="online">{t.iotAi.sensorStatuses.online}</option>
                          <option value="intermittent">{t.iotAi.sensorStatuses.intermittent}</option>
                          <option value="offline">{t.iotAi.sensorStatuses.offline}</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-semibold ${statusBadgeClass(
                            sensor.sensor_status
                          )}`}
                        >
                          {t.iotAi.sensorStatuses[sensor.sensor_status]}
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Manual Telemetry Ingestion Form (POST /api/iot/ingest) */}
          {canWriteIoT && sensors.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#102A43]">{t.iotAi.ingestTitle}</h3>
              <form onSubmit={handleIngestSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 items-end">
                <div>
                  <label
                    htmlFor="ingest-sensor"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    {t.iotAi.sensorIdLabel}
                  </label>
                  <select
                    id="ingest-sensor"
                    value={ingestSensorId}
                    onChange={(e) => handleIngestSensorChange(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43]"
                  >
                    {sensors.map((s) => (
                      <option key={s.sensor_id} value={s.sensor_id}>
                        {s.sensor_id} ({t.iotAi.sensorStatuses[s.sensor_status]})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ingest-datatype"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    {t.iotAi.dataTypeLabel}
                  </label>
                  <input
                    id="ingest-datatype"
                    type="text"
                    required
                    value={ingestDataType}
                    onChange={(e) => setIngestDataType(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ingest-value"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    {t.iotAi.valueLabel}
                  </label>
                  <input
                    id="ingest-value"
                    type="number"
                    step="0.01"
                    required
                    value={ingestValue}
                    onChange={(e) => setIngestValue(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ingest-unit"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    {t.iotAi.unitLabel}
                  </label>
                  <input
                    id="ingest-unit"
                    type="text"
                    required
                    value={ingestUnit}
                    onChange={(e) => setIngestUnit(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs font-mono-tabular text-[#102A43]"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-2">
                  <label
                    htmlFor="ingest-report"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    {t.iotAi.linkedReportOptionalLabel}
                  </label>
                  <select
                    id="ingest-report"
                    value={ingestReportId}
                    onChange={(e) => setIngestReportId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs text-[#102A43]"
                  >
                    <option value="">{t.iotAi.noLinkedReport}</option>
                    {candidates.map((c) => (
                      <option key={c.report_id} value={c.report_id}>
                        {c.report_id} · {c.area_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={ingesting}
                    className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#102A43] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{ingesting ? t.iotAi.ingestingBtn : t.iotAi.ingestBtn}</span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Readings History Table */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-[#102A43]">{t.iotAi.readingsHeading}</h3>
            {readings.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs sm:text-sm text-slate-600 text-center">
                {t.iotAi.noReadings}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">
                        {language === 'bn' ? 'রিডিং আইডি' : 'Reading ID'}
                      </th>
                      <th className="py-2.5 px-3 font-semibold">{t.iotAi.sensorIdLabel}</th>
                      <th className="py-2.5 px-3 font-semibold">{t.iotAi.dataTypeLabel}</th>
                      <th className="py-2.5 px-3 font-semibold">{t.iotAi.valueLabel}</th>
                      <th className="py-2.5 px-3 font-semibold">{t.iotAi.sourceTypeLabel}</th>
                      <th className="py-2.5 px-3 font-semibold">{t.overview.tableHeaders.location}</th>
                      <th className="py-2.5 pl-3 font-semibold">
                        {language === 'bn' ? 'সময়' : 'Timestamp'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {readings.map((r) => (
                      <tr key={r.reading_id} className="hover:bg-[#F5F8F6]">
                        <td className="py-2.5 pr-3 font-mono-tabular text-[#102A43] font-semibold">
                          {r.reading_id}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-[#102A43]">
                          {r.sensor_id}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-600">
                          {r.data_type}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#102A43]">
                          {r.value} {r.unit}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-bold ${originBadgeClass(
                              r.telemetry_origin
                            )}`}
                          >
                            {t.iotAi.telemetryOrigins[r.telemetry_origin]}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{r.area_name}</td>
                        <td className="py-2.5 pl-3 font-mono-tabular text-slate-500 whitespace-nowrap">
                          {new Date(r.received_at).toLocaleString(
                            language === 'bn' ? 'bn-BD' : 'en-GB'
                          )}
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

      {activeTab === 'ai_analysis' && (
        <div className="space-y-6">
          {/* Honest Server AI Engine Status Banner */}
          {aiStatus && (
            <div
              data-testid="ai-engine-banner"
              className={`p-4 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
                aiStatus.geminiConfigured
                  ? 'bg-emerald-50 border-emerald-200 text-[#064E3B]'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <Sparkles
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  aiStatus.geminiConfigured ? 'text-[#087A4B]' : 'text-amber-700'
                }`}
                aria-hidden="true"
              />
              <span>
                {aiStatus.geminiConfigured
                  ? t.iotAi.aiStatusGeminiReady
                  : t.iotAi.aiStatusFallbackMode}
              </span>
            </div>
          )}

          {/* Trigger AI Analysis Form */}
          {canTriggerAI && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#102A43]">{t.iotAi.analyzeFormTitle}</h3>

              {candidates.length === 0 ? (
                <div className="p-5 rounded-lg bg-[#F5F8F6] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs sm:text-sm text-slate-700 font-medium">
                      {t.iotAi.noReportsPrompt}
                    </p>
                    <p className="text-xs text-slate-600">{t.iotAi.aiPipelineClarification}</p>
                  </div>
                  {currentUser.role !== 'iot_data_team' && (
                    <button
                      type="button"
                      onClick={() => onSelectPage('report_issue')}
                      className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs font-semibold shrink-0"
                    >
                      {t.iotAi.goToReportBtn}
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleRunAnalysis} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="ai-report-select"
                        className="block text-xs font-semibold text-[#102A43] mb-1.5"
                      >
                        {t.iotAi.selectReportLabel}
                      </label>
                      <select
                        id="ai-report-select"
                        value={analyzeReportId}
                        onChange={(e) => setAnalyzeReportId(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs sm:text-sm text-[#102A43]"
                      >
                        {candidates.map((rep) => (
                          <option key={rep.report_id} value={rep.report_id}>
                            {rep.report_id} — {rep.title} ({pickText(rep.category_name, language)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="ai-reading-select"
                        className="block text-xs font-semibold text-[#102A43] mb-1.5"
                      >
                        {t.iotAi.selectReadingOptionalLabel}
                      </label>
                      <select
                        id="ai-reading-select"
                        value={analyzeReadingId}
                        onChange={(e) => setAnalyzeReadingId(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-xs sm:text-sm text-[#102A43]"
                      >
                        <option value="">{t.iotAi.noAutoReadingOption}</option>
                        {readings.map((rd) => (
                          <option key={rd.reading_id} value={rd.reading_id}>
                            [{rd.telemetry_origin}] {rd.sensor_id} · {rd.value} {rd.unit} ({rd.area_name})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={forceReanalyze}
                        onChange={(e) => setForceReanalyze(e.target.checked)}
                        className="w-4 h-4 accent-[#087A4B]"
                      />
                      <span>{t.iotAi.forceReanalyzeLabel}</span>
                    </label>

                    <button
                      type="submit"
                      disabled={analyzing}
                      className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-xs sm:text-sm font-semibold disabled:opacity-60"
                    >
                      <Brain className="w-4 h-4" aria-hidden="true" />
                      <span>{analyzing ? t.iotAi.runningAnalysisBtn : t.iotAi.runAnalysisBtn}</span>
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Selected Analysis Output Card */}
          {selectedAnalysis && (
            <section
              data-testid="selected-ai-analysis"
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono-tabular text-slate-500">
                    {selectedAnalysis.analysis_id} · {selectedAnalysis.report_id}
                  </div>
                  <h3 className="text-lg font-bold text-[#102A43] mt-0.5">
                    {t.iotAi.analysisResultTitle}
                  </h3>
                </div>

                <span
                  data-testid="analysis-source-badge"
                  className={`inline-flex px-2.5 py-1 rounded-md border text-xs font-semibold ${
                    selectedAnalysis.analysis_source === 'gemini_ai'
                      ? 'bg-emerald-50 border-emerald-200 text-[#064E3B]'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {selectedAnalysis.analysis_source === 'gemini_ai'
                    ? t.iotAi.sourceLabelGemini
                    : t.iotAi.sourceLabelFallback}
                </span>
              </div>

              {selectedAnalysis.reused_existing && (
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  {t.iotAi.reusedNotice}
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
                  <div className="text-xs text-slate-500">{t.overview.tableHeaders.severity}</div>
                  <div className="mt-1">
                    <span
                      data-testid="analysis-severity-badge"
                      className={`inline-flex px-2.5 py-0.5 rounded border text-xs font-bold ${severityBadgeClass(
                        selectedAnalysis.severity_level
                      )}`}
                    >
                      {t.severities[selectedAnalysis.severity_level]}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
                  <div className="text-xs text-slate-500">{t.iotAi.priorityScoreLabel}</div>
                  <div
                    data-testid="analysis-priority-score"
                    className="text-base font-bold font-mono-tabular text-[#102A43] mt-0.5"
                  >
                    {selectedAnalysis.priority_score} / 100
                  </div>
                  <div className="text-[11px] font-semibold text-[#064E3B]">
                    {t.priorities[selectedAnalysis.priority_level]}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
                  <div className="text-xs text-slate-500">{t.iotAi.confidenceLabel}</div>
                  <div className="text-base font-bold font-mono-tabular text-[#102A43] mt-0.5">
                    {Math.round(selectedAnalysis.confidence_score * 100)}%
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#F5F8F6] border border-slate-200">
                  <div className="text-xs text-slate-500">{t.iotAi.sensorContextLabel}</div>
                  <div className="text-xs font-mono-tabular text-[#102A43] mt-1 break-words">
                    {selectedAnalysis.sensor_context_label ?? '—'}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="text-sm font-bold text-[#102A43]">
                  {selectedAnalysis.detected_problem}
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  <span className="font-semibold text-[#102A43]">{t.iotAi.reasoningLabel}: </span>
                  {selectedAnalysis.reasoning}
                </p>
              </div>

              {selectedAnalysis.priority_factors.length > 0 && (
                <div className="p-4 rounded-lg bg-[#F5F8F6] border border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-[#102A43]">{t.iotAi.factorsLabel}</div>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                    {selectedAnalysis.priority_factors.map((factor, idx) => (
                      <li key={`${selectedAnalysis.analysis_id}-f-${idx}`}>{factor}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="text-[11px] font-mono-tabular text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <span>
                  {language === 'bn' ? 'মডেল:' : 'Model:'} {selectedAnalysis.model_used}
                  {selectedAnalysis.fallback_reason ? ` (${selectedAnalysis.fallback_reason})` : ''}
                </span>
                <span>
                  {new Date(selectedAnalysis.analyzed_at).toLocaleString(
                    language === 'bn' ? 'bn-BD' : 'en-GB'
                  )}
                </span>
              </div>
            </section>
          )}

          {/* Persisted Analysis History */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-[#102A43]">{t.iotAi.analysisHistoryTitle}</h3>
            {analyses.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#F5F8F6] border border-slate-200 text-xs sm:text-sm text-slate-600 text-center">
                {t.iotAi.noAnalysesYet}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">
                        {language === 'bn' ? 'বিশ্লেষণ আইডি' : 'Analysis ID'}
                      </th>
                      <th className="py-2.5 px-3 font-semibold">{t.overview.tableHeaders.id}</th>
                      <th className="py-2.5 px-3 font-semibold">{t.overview.tableHeaders.issue}</th>
                      <th className="py-2.5 px-3 font-semibold">{t.overview.tableHeaders.severity}</th>
                      <th className="py-2.5 px-3 font-semibold">{t.iotAi.priorityScoreLabel}</th>
                      <th className="py-2.5 px-3 font-semibold">
                        {language === 'bn' ? 'ইঞ্জিন' : 'Engine'}
                      </th>
                      <th className="py-2.5 pl-3 font-semibold">{t.overview.tableHeaders.action}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {analyses.map((item) => {
                      const isSelected = selectedAnalysis?.analysis_id === item.analysis_id;
                      return (
                        <tr
                          key={item.analysis_id}
                          className={isSelected ? 'bg-emerald-50/70' : 'hover:bg-[#F5F8F6]'}
                        >
                          <td className="py-2.5 pr-3 font-mono-tabular font-semibold text-[#102A43]">
                            {item.analysis_id}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-[#064E3B]">
                            {item.report_id}
                          </td>
                          <td className="py-2.5 px-3 text-[#102A43] max-w-xs truncate">
                            {item.report_summary.title}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-bold ${severityBadgeClass(
                                item.severity_level
                              )}`}
                            >
                              {t.severities[item.severity_level]}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#102A43]">
                            {item.priority_score}
                          </td>
                          <td className="py-2.5 px-3">
                            {item.analysis_source === 'gemini_ai'
                              ? t.iotAi.sourceLabelGemini
                              : t.iotAi.sourceLabelFallback}
                          </td>
                          <td className="py-2.5 pl-3">
                            <button
                              type="button"
                              onClick={() => setSelectedAnalysisId(item.analysis_id)}
                              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-emerald-50 text-[#064E3B] font-semibold"
                            >
                              {t.overview.inspectAction}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
