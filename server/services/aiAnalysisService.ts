import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, Type } from '@google/genai';
import { getBilingualCategoryMeta } from '../../shared/categories.ts';
import type { BilingualText, PriorityLevel } from '../../src/types/domain.ts';
import { getConfiguredGeminiApiKey } from '../config/env.ts';
import {
  ALL_SEVERITY_LEVELS,
  getPriorityLevelFromScore,
  type ReportStatusValue,
  type SensorSourceTypeValue,
  type SensorTypeValue,
  type SeverityLevelValue,
  type SrsRoleValue,
} from '../validation/validators.ts';
import type { PublicUserAccount } from './authService.ts';
import { dispatchAlertsForReport } from './alertService.ts';
import { getTelemetryOrigin, type TelemetryOrigin } from './iotService.ts';

export class AIAnalysisServiceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const AI_TRIGGER_ROLES: SrsRoleValue[] = [
  'iot_data_team',
  'municipal_authority',
  'traffic_safety',
  'administrator',
];

export const AI_READ_ROLES: SrsRoleValue[] = [
  'iot_data_team',
  'municipal_authority',
  'traffic_safety',
  'administrator',
  'maintenance_team',
];

export type AnalysisSource = 'gemini_ai' | 'rule_based_fallback';

export interface StructuredAnalysisDetails {
  summary: string;
  reasoning: string;
  priority_factors: string[];
  analysis_source: AnalysisSource;
  model_used: string;
  fallback_reason: string | null;
  input_fingerprint: string;
  sensor_context_label: string | null;
}

export interface AIAnalysisDto {
  analysis_id: string;
  report_id: string;
  reading_id: string | null;
  detected_problem: string;
  reasoning: string;
  priority_factors: string[];
  severity_level: SeverityLevelValue;
  priority_score: number;
  priority_level: PriorityLevel;
  confidence_score: number;
  analysis_source: AnalysisSource;
  model_used: string;
  fallback_reason: string | null;
  sensor_context_label: string | null;
  analyzed_at: string;
  reused_existing?: boolean;
  report_summary: {
    title: string;
    category_id: string;
    category_name: BilingualText;
    current_status: ReportStatusValue;
    area_name: string;
  };
  reading_summary: {
    reading_id: string;
    sensor_id: string;
    data_type: string;
    value: number;
    unit: string;
    is_simulated: boolean;
    telemetry_origin: TelemetryOrigin;
  } | null;
}

export interface AIReportCandidateDto {
  report_id: string;
  title: string;
  category_id: string;
  category_name: BilingualText;
  current_status: ReportStatusValue;
  area_name: string;
  latitude: number;
  longitude: number;
  submitted_at: string;
  evidence_count: number;
  latest_analysis: {
    analysis_id: string;
    severity_level: SeverityLevelValue;
    priority_score: number;
    priority_level: PriorityLevel;
    analysis_source: AnalysisSource;
    analyzed_at: string;
  } | null;
}

export interface GeminiAnalysisOutput {
  detected_problem: string;
  severity_level: SeverityLevelValue;
  priority_score: number;
  confidence_score: number;
  reasoning: string;
  priority_factors: string[];
}

export type GeminiCaller = (prompt: string) => Promise<string>;

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function serializeStructuredAnalysis(details: StructuredAnalysisDetails): string {
  return JSON.stringify(details);
}

export function parseStoredDetectedProblem(raw: string): StructuredAnalysisDetails {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<StructuredAnalysisDetails>;
      if (typeof parsed.summary === 'string' && parsed.summary.trim().length > 0) {
        return {
          summary: parsed.summary,
          reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '',
          priority_factors: Array.isArray(parsed.priority_factors)
            ? parsed.priority_factors.filter((x): x is string => typeof x === 'string')
            : [],
          analysis_source:
            parsed.analysis_source === 'gemini_ai' ? 'gemini_ai' : 'rule_based_fallback',
          model_used:
            typeof parsed.model_used === 'string' ? parsed.model_used : 'deterministic-srs-rules',
          fallback_reason:
            typeof parsed.fallback_reason === 'string' ? parsed.fallback_reason : null,
          input_fingerprint:
            typeof parsed.input_fingerprint === 'string' ? parsed.input_fingerprint : '',
          sensor_context_label:
            typeof parsed.sensor_context_label === 'string' ? parsed.sensor_context_label : null,
        };
      }
    } catch {
      // Fallback to legacy string format below
    }
  }

  return {
    summary: trimmed,
    reasoning: trimmed,
    priority_factors: [],
    analysis_source: 'rule_based_fallback',
    model_used: 'legacy-record',
    fallback_reason: null,
    input_fingerprint: '',
    sensor_context_label: null,
  };
}

export function validateGeminiJsonOutput(rawText: string): GeminiAnalysisOutput {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '');

  const parsed = JSON.parse(cleaned) as Record<string, unknown>;

  const detectedProblem =
    typeof parsed.detected_problem === 'string' ? parsed.detected_problem.trim() : '';
  const reasoning = typeof parsed.reasoning === 'string' ? parsed.reasoning.trim() : '';
  const severity = typeof parsed.severity_level === 'string' ? parsed.severity_level.trim() : '';
  const priorityNum = Number(parsed.priority_score);
  const confidenceNum = Number(parsed.confidence_score);
  const factors = Array.isArray(parsed.priority_factors)
    ? parsed.priority_factors
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 6)
    : [];

  if (detectedProblem.length < 3 || reasoning.length < 5) {
    throw new Error('GEMINI_SCHEMA_TEXT_EMPTY');
  }
  if (!ALL_SEVERITY_LEVELS.includes(severity as SeverityLevelValue)) {
    throw new Error('GEMINI_SCHEMA_INVALID_SEVERITY');
  }
  if (!Number.isFinite(priorityNum) || priorityNum < 1 || priorityNum > 100) {
    throw new Error('GEMINI_SCHEMA_INVALID_PRIORITY');
  }
  if (!Number.isFinite(confidenceNum) || confidenceNum < 0 || confidenceNum > 1) {
    throw new Error('GEMINI_SCHEMA_INVALID_CONFIDENCE');
  }
  if (factors.length === 0) {
    throw new Error('GEMINI_SCHEMA_MISSING_FACTORS');
  }

  return {
    detected_problem: detectedProblem.slice(0, 240),
    severity_level: severity as SeverityLevelValue,
    priority_score: Math.round(priorityNum),
    confidence_score: Number(confidenceNum.toFixed(2)),
    reasoning: reasoning.slice(0, 800),
    priority_factors: factors,
  };
}

export function runRuleBasedRoadAnalysis(context: {
  title: string;
  description: string;
  category_id: string;
  area_name: string;
  evidence_count: number;
  evidence_types: string[];
  reading: {
    sensor_id: string;
    sensor_type: SensorTypeValue;
    source_type: SensorSourceTypeValue;
    data_type: string;
    value: number;
    unit: string;
  } | null;
}): GeminiAnalysisOutput {
  const factors: string[] = [];
  let score = 25;

  switch (context.category_id) {
    case 'cat_hazard':
      score += 30;
      factors.push('Category baseline: Accident-prone road hazard (+30)');
      break;
    case 'cat_waterlogging':
      score += 26;
      factors.push('Category baseline: Road waterlogging risk (+26)');
      break;
    case 'cat_pothole':
      score += 20;
      factors.push('Category baseline: Pothole / asphalt surface damage (+20)');
      break;
    case 'cat_streetlight':
      score += 12;
      factors.push('Category baseline: Streetlight visibility issue (+12)');
      break;
    default:
      score += 15;
      factors.push('Category baseline: General road infrastructure issue (+15)');
  }

  const combinedText = `${context.title} ${context.description}`.toLowerCase();
  const severeKeywords = [
    'manhole',
    'collapse',
    'sinkhole',
    'accident',
    'crash',
    'knee-deep',
    'waist',
    'highway',
    'hospital',
    'school',
    'ম্যানহোল',
    'দুর্ঘটনা',
    'গভীর',
    'ধস',
    'হাঁটুসমান',
  ];
  const moderateKeywords = [
    'deep',
    'blocked',
    'drain',
    'slowing',
    'traffic',
    'dark',
    'crater',
    'জলাবদ্ধতা',
    'ভাঙা',
    'বিকল',
    'যানজট',
  ];

  const matchedSevere = severeKeywords.filter((kw) => combinedText.includes(kw));
  const matchedModerate = moderateKeywords.filter((kw) => combinedText.includes(kw));

  if (matchedSevere.length > 0) {
    const bonus = Math.min(24, matchedSevere.length * 10);
    score += bonus;
    factors.push(`Critical hazard cues detected (${matchedSevere.slice(0, 3).join(', ')}) (+${bonus})`);
  } else if (matchedModerate.length > 0) {
    const bonus = Math.min(14, matchedModerate.length * 6);
    score += bonus;
    factors.push(`Operational impact cues detected (${matchedModerate.slice(0, 3).join(', ')}) (+${bonus})`);
  }

  if (context.evidence_count > 0) {
    const evBonus = Math.min(8, context.evidence_count * 4);
    score += evBonus;
    factors.push(
      `Supporting evidence attached (${context.evidence_count} file(s): ${context.evidence_types.join(', ')}) (+${evBonus})`
    );
  } else {
    factors.push('No supporting file evidence attached (+0)');
  }

  let sensorDetailText = '';
  if (context.reading) {
    const originTag = getTelemetryOrigin(context.reading.source_type);
    const val = context.reading.value;
    let sensorBonus = 4;

    if (context.reading.sensor_type === 'water_depth') {
      if (val >= 30) sensorBonus = 28;
      else if (val >= 15) sensorBonus = 18;
      else sensorBonus = 6;
    } else if (context.reading.sensor_type === 'road_vibration') {
      if (val >= 11) sensorBonus = 24;
      else if (val >= 7) sensorBonus = 14;
      else sensorBonus = 6;
    } else if (context.reading.sensor_type === 'traffic_density') {
      if (val >= 75) sensorBonus = 18;
      else if (val >= 50) sensorBonus = 10;
      else sensorBonus = 4;
    } else if (context.reading.sensor_type === 'visibility') {
      if (val <= 150) sensorBonus = 20;
      else if (val <= 300) sensorBonus = 10;
      else sensorBonus = 4;
    }

    score += sensorBonus;
    sensorDetailText = ` Correlated ${originTag} reading (${context.reading.sensor_id}: ${val} ${context.reading.unit}).`;
    factors.push(
      `Correlated ${originTag} sensor ${context.reading.sensor_id} (${context.reading.data_type} = ${val} ${context.reading.unit}) (+${sensorBonus})`
    );
  } else {
    factors.push('No IoT sensor reading linked (+0)');
  }

  const priorityScore = Math.max(1, Math.min(100, Math.round(score)));
  const severityLevel: SeverityLevelValue =
    priorityScore >= 85
      ? 'critical'
      : priorityScore >= 60
        ? 'high'
        : priorityScore >= 30
          ? 'medium'
          : 'low';

  const confidence = Number(
    Math.min(
      0.92,
      0.56 + (context.evidence_count > 0 ? 0.14 : 0) + (context.reading ? 0.16 : 0)
    ).toFixed(2)
  );

  const catMeta = getBilingualCategoryMeta(context.category_id);
  const catLabel = catMeta?.category_name.en ?? context.category_id;

  return {
    detected_problem: `${catLabel} at ${context.area_name}: ${context.title}`.slice(0, 200),
    severity_level: severityLevel,
    priority_score: priorityScore,
    confidence_score: confidence,
    reasoning:
      `Rule-based SRS evaluation classified this ${catLabel.toLowerCase()} issue as "${severityLevel}" severity (priority score ${priorityScore}/100) based on category risk, report description indicators, and ${context.evidence_count} attached evidence file(s).` +
      sensorDetailText,
    priority_factors: factors,
  };
}

function createDefaultGeminiCaller(apiKey: string): GeminiCaller {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return async (prompt: string) => {
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          'You are the PothSheba road infrastructure AI triage subsystem in Bangladesh. Classify road issues strictly into severity_level (low|medium|high|critical), priority_score (1-100), confidence_score (0-1), detected_problem summary, concise reasoning, and explicit priority_factors. Never invent external facts beyond the supplied report, evidence metadata, and sensor reading.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detected_problem: { type: Type.STRING },
            severity_level: { type: Type.STRING },
            priority_score: { type: Type.INTEGER },
            confidence_score: { type: Type.NUMBER },
            reasoning: { type: Type.STRING },
            priority_factors: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    });
    return response.text ?? '';
  };
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('timeout') ||
    msg.includes('fetch') ||
    msg.includes('network')
  );
}

function classifyGeminiFallbackReason(err: unknown): string {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  if (msg.includes('429') || msg.includes('resource_exhausted')) {
    return 'GEMINI_RATE_LIMITED';
  }
  if (msg.includes('gemini_schema') || msg.includes('json')) {
    return 'GEMINI_INVALID_OUTPUT';
  }
  if (msg.includes('403') || msg.includes('400') || msg.includes('api_key')) {
    return 'GEMINI_KEY_REJECTED';
  }
  return 'GEMINI_UPSTREAM_ERROR';
}

function buildGeminiPrompt(context: {
  report_id: string;
  title: string;
  description: string;
  category_label: string;
  area_name: string;
  address: string;
  latitude: number;
  longitude: number;
  evidence_count: number;
  evidence_types: string[];
  reading: {
    reading_id: string;
    sensor_id: string;
    sensor_type: SensorTypeValue;
    source_type: SensorSourceTypeValue;
    data_type: string;
    value: number;
    unit: string;
    received_at: string;
  } | null;
}): string {
  return JSON.stringify(
    {
      task: 'Analyze road infrastructure report for SRS FR15 (Problem Analysis), FR16 (Severity), and FR17 (Priority).',
      report: {
        report_id: context.report_id,
        title: context.title,
        category: context.category_label,
        description: context.description,
        location: {
          area_name: context.area_name,
          address: context.address,
          latitude: context.latitude,
          longitude: context.longitude,
        },
        supporting_evidence: {
          file_count: context.evidence_count,
          mime_types: context.evidence_types,
        },
      },
      correlated_sensor_reading: context.reading
        ? {
            reading_id: context.reading.reading_id,
            sensor_id: context.reading.sensor_id,
            sensor_type: context.reading.sensor_type,
            telemetry_origin: getTelemetryOrigin(context.reading.source_type),
            data_type: context.reading.data_type,
            value: context.reading.value,
            unit: context.reading.unit,
            received_at: context.reading.received_at,
          }
        : null,
      scoring_rubric: {
        severity_levels: ['low', 'medium', 'high', 'critical'],
        priority_scale: '1-29=p4_low, 30-59=p3_normal, 60-84=p2_high, 85-100=p1_urgent',
      },
    },
    null,
    2
  );
}

interface RawJoinedAnalysisRow {
  analysis_id: string;
  report_id: string;
  reading_id: string | null;
  detected_problem: string;
  severity_level: SeverityLevelValue;
  priority_score: number;
  confidence_score: number;
  analyzed_at: string;
  report_title: string;
  category_id: string;
  category_name: string;
  category_description: string;
  current_status: ReportStatusValue;
  area_name: string;
  sensor_id: string | null;
  data_type: string | null;
  value: number | null;
  unit: string | null;
  source_type: SensorSourceTypeValue | null;
}

function mapRawAnalysisRow(row: RawJoinedAnalysisRow): AIAnalysisDto {
  const details = parseStoredDetectedProblem(row.detected_problem);
  const catMeta = getBilingualCategoryMeta(row.category_id);

  return {
    analysis_id: row.analysis_id,
    report_id: row.report_id,
    reading_id: row.reading_id,
    detected_problem: details.summary,
    reasoning: details.reasoning,
    priority_factors: details.priority_factors,
    severity_level: row.severity_level,
    priority_score: row.priority_score,
    priority_level: getPriorityLevelFromScore(row.priority_score),
    confidence_score: row.confidence_score,
    analysis_source: details.analysis_source,
    model_used: details.model_used,
    fallback_reason: details.fallback_reason,
    sensor_context_label: details.sensor_context_label,
    analyzed_at: row.analyzed_at,
    report_summary: {
      title: row.report_title,
      category_id: row.category_id,
      category_name: catMeta?.category_name ?? { bn: row.category_name, en: row.category_name },
      current_status: row.current_status,
      area_name: row.area_name,
    },
    reading_summary:
      row.reading_id && row.sensor_id && row.data_type && row.value !== null && row.unit && row.source_type
        ? {
            reading_id: row.reading_id,
            sensor_id: row.sensor_id,
            data_type: row.data_type,
            value: row.value,
            unit: row.unit,
            is_simulated: row.source_type === 'simulated_iot',
            telemetry_origin: getTelemetryOrigin(row.source_type),
          }
        : null,
  };
}

export function listAnalysisReportCandidates(
  db: DatabaseSync,
  actor: PublicUserAccount
): AIReportCandidateDto[] {
  if (!AI_READ_ROLES.includes(actor.role)) {
    throw new AIAnalysisServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to view AI analysis candidates.'
    );
  }

  const rows = db
    .prepare(
      `SELECT
         r.report_id,
         r.title,
         r.category_id,
         c.category_name,
         r.current_status,
         l.area_name,
         l.latitude,
         l.longitude,
         r.submitted_at,
         (SELECT COUNT(*) FROM supporting_evidence se WHERE se.report_id = r.report_id) AS evidence_count,
         a.analysis_id,
         a.severity_level,
         a.priority_score,
         a.detected_problem,
         a.analyzed_at
       FROM problem_reports r
       JOIN categories c ON c.category_id = r.category_id
       JOIN location_data l ON l.location_id = r.location_id
       LEFT JOIN ai_analysis_records a ON a.analysis_id = (
         SELECT a2.analysis_id
         FROM ai_analysis_records a2
         WHERE a2.report_id = r.report_id
         ORDER BY a2.analyzed_at DESC, a2.rowid DESC
         LIMIT 1
       )
       ORDER BY r.submitted_at DESC`
    )
    .all() as unknown as Array<{
    report_id: string;
    title: string;
    category_id: string;
    category_name: string;
    current_status: ReportStatusValue;
    area_name: string;
    latitude: number;
    longitude: number;
    submitted_at: string;
    evidence_count: number;
    analysis_id: string | null;
    severity_level: SeverityLevelValue | null;
    priority_score: number | null;
    detected_problem: string | null;
    analyzed_at: string | null;
  }>;

  return rows.map((row) => {
    const catMeta = getBilingualCategoryMeta(row.category_id);
    const parsed = row.detected_problem ? parseStoredDetectedProblem(row.detected_problem) : null;
    return {
      report_id: row.report_id,
      title: row.title,
      category_id: row.category_id,
      category_name: catMeta?.category_name ?? { bn: row.category_name, en: row.category_name },
      current_status: row.current_status,
      area_name: row.area_name,
      latitude: row.latitude,
      longitude: row.longitude,
      submitted_at: row.submitted_at,
      evidence_count: row.evidence_count,
      latest_analysis:
        row.analysis_id && row.severity_level && row.priority_score !== null && row.analyzed_at
          ? {
              analysis_id: row.analysis_id,
              severity_level: row.severity_level,
              priority_score: row.priority_score,
              priority_level: getPriorityLevelFromScore(row.priority_score),
              analysis_source: parsed?.analysis_source ?? 'rule_based_fallback',
              analyzed_at: row.analyzed_at,
            }
          : null,
    };
  });
}

export function listAIAnalyses(
  db: DatabaseSync,
  actor: PublicUserAccount,
  reportIdFilter?: string
): AIAnalysisDto[] {
  if (!AI_READ_ROLES.includes(actor.role)) {
    throw new AIAnalysisServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to view AI analysis records.'
    );
  }

  const trimmed = reportIdFilter?.trim() ?? '';
  const whereClause = trimmed ? 'WHERE a.report_id = ?' : '';
  const params = trimmed ? [trimmed] : [];

  const rows = db
    .prepare(
      `SELECT
         a.analysis_id, a.report_id, a.reading_id, a.detected_problem,
         a.severity_level, a.priority_score, a.confidence_score, a.analyzed_at,
         r.title AS report_title, r.category_id, c.category_name, c.description AS category_description,
         r.current_status, l.area_name,
         d.sensor_id, d.data_type, d.value, d.unit, s.source_type
       FROM ai_analysis_records a
       JOIN problem_reports r ON r.report_id = a.report_id
       JOIN categories c ON c.category_id = r.category_id
       JOIN location_data l ON l.location_id = r.location_id
       LEFT JOIN incoming_sensor_data d ON d.reading_id = a.reading_id
       LEFT JOIN iot_sensors s ON s.sensor_id = d.sensor_id
       ${whereClause}
       ORDER BY a.analyzed_at DESC, a.rowid DESC
       LIMIT 100`
    )
    .all(...params) as unknown as RawJoinedAnalysisRow[];

  return rows.map(mapRawAnalysisRow);
}

export async function analyzeRoadProblemReport(
  db: DatabaseSync,
  actor: PublicUserAccount,
  input: {
    report_id: unknown;
    reading_id?: unknown;
    force?: unknown;
  },
  deps?: {
    geminiCaller?: GeminiCaller;
    geminiApiKey?: string | null;
    retryDelayMs?: number;
  }
): Promise<AIAnalysisDto> {
  if (!AI_TRIGGER_ROLES.includes(actor.role)) {
    throw new AIAnalysisServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to execute AI road issue analysis.'
    );
  }

  const reportId = typeof input.report_id === 'string' ? input.report_id.trim() : '';
  if (!reportId) {
    throw new AIAnalysisServiceError(400, 'INVALID_REPORT_ID', 'report_id is required.');
  }

  const requestedReadingId =
    typeof input.reading_id === 'string' && input.reading_id.trim() !== ''
      ? input.reading_id.trim()
      : null;

  const force = input.force === true;

  const reportRow = db
    .prepare(
      `SELECT
         r.report_id, r.title, r.description, r.category_id, r.current_status, r.submitted_at,
         c.category_name,
         l.latitude, l.longitude, l.address, l.area_name
       FROM problem_reports r
       JOIN categories c ON c.category_id = r.category_id
       JOIN location_data l ON l.location_id = r.location_id
       WHERE upper(r.report_id) = upper(?)`
    )
    .get(reportId) as
    | {
        report_id: string;
        title: string;
        description: string;
        category_id: string;
        current_status: ReportStatusValue;
        submitted_at: string;
        category_name: string;
        latitude: number;
        longitude: number;
        address: string;
        area_name: string;
      }
    | undefined;

  if (!reportRow) {
    throw new AIAnalysisServiceError(404, 'REPORT_NOT_FOUND', 'ProblemReport not found.');
  }

  const evidenceRows = db
    .prepare(`SELECT file_type FROM supporting_evidence WHERE report_id = ?`)
    .all(reportRow.report_id) as Array<{ file_type: string }>;
  const evidenceTypes = Array.from(new Set(evidenceRows.map((e) => e.file_type)));

  interface LinkedReadingRow {
    reading_id: string;
    sensor_id: string;
    sensor_type: SensorTypeValue;
    source_type: SensorSourceTypeValue;
    data_type: string;
    value: number;
    unit: string;
    received_at: string;
  }

  let linkedReading: LinkedReadingRow | null = null;

  if (requestedReadingId) {
    const found = db
      .prepare(
        `SELECT d.reading_id, d.sensor_id, s.sensor_type, s.source_type, d.data_type, d.value, d.unit, d.received_at
         FROM incoming_sensor_data d
         JOIN iot_sensors s ON s.sensor_id = d.sensor_id
         WHERE d.reading_id = ?`
      )
      .get(requestedReadingId) as LinkedReadingRow | undefined;

    if (!found) {
      throw new AIAnalysisServiceError(
        404,
        'UNKNOWN_READING_ID',
        'Specified sensor reading was not found.'
      );
    }
    linkedReading = found;
  } else {
    // Auto-correlate latest reading directly linked to this report if available
    const autoReading = db
      .prepare(
        `SELECT d.reading_id, d.sensor_id, s.sensor_type, s.source_type, d.data_type, d.value, d.unit, d.received_at
         FROM incoming_sensor_data d
         JOIN iot_sensors s ON s.sensor_id = d.sensor_id
         WHERE d.report_id = ?
         ORDER BY d.received_at DESC, d.rowid DESC
         LIMIT 1`
      )
      .get(reportRow.report_id) as LinkedReadingRow | undefined;
    linkedReading = autoReading ?? null;
  }

  const fingerprint = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        report_id: reportRow.report_id,
        title: reportRow.title,
        description: reportRow.description,
        category_id: reportRow.category_id,
        evidence_count: evidenceRows.length,
        reading_id: linkedReading?.reading_id ?? null,
        reading_value: linkedReading?.value ?? null,
      })
    )
    .digest('hex')
    .slice(0, 16);

  if (!force) {
    const latestExisting = listAIAnalyses(db, actor, reportRow.report_id)[0];
    if (latestExisting) {
      const latestRaw = db
        .prepare(`SELECT detected_problem FROM ai_analysis_records WHERE analysis_id = ?`)
        .get(latestExisting.analysis_id) as { detected_problem: string } | undefined;
      if (latestRaw) {
        const parsed = parseStoredDetectedProblem(latestRaw.detected_problem);
        if (parsed.input_fingerprint === fingerprint) {
          return {
            ...latestExisting,
            reused_existing: true,
          };
        }
      }
    }
  }

  const catMeta = getBilingualCategoryMeta(reportRow.category_id);
  const categoryLabel = catMeta?.category_name.en ?? reportRow.category_name;
  const sensorContextLabel = linkedReading
    ? `${linkedReading.sensor_id} (${getTelemetryOrigin(linkedReading.source_type)}: ${linkedReading.value} ${linkedReading.unit})`
    : null;

  let analysisOutput: GeminiAnalysisOutput | null = null;
  let analysisSource: AnalysisSource = 'rule_based_fallback';
  let modelUsed = 'deterministic-srs-rules';
  let fallbackReason: string | null = null;

  const injectedCaller = deps?.geminiCaller;
  const resolvedApiKey =
    deps && 'geminiApiKey' in deps ? deps.geminiApiKey : getConfiguredGeminiApiKey();

  if (injectedCaller || resolvedApiKey) {
    const caller = injectedCaller ?? createDefaultGeminiCaller(resolvedApiKey!);
    const prompt = buildGeminiPrompt({
      report_id: reportRow.report_id,
      title: reportRow.title,
      description: reportRow.description,
      category_label: categoryLabel,
      area_name: reportRow.area_name,
      address: reportRow.address,
      latitude: reportRow.latitude,
      longitude: reportRow.longitude,
      evidence_count: evidenceRows.length,
      evidence_types: evidenceTypes,
      reading: linkedReading,
    });

    const retryDelay = deps?.retryDelayMs ?? 300;
    let lastErr: unknown = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const rawText = await caller(prompt);
        analysisOutput = validateGeminiJsonOutput(rawText);
        analysisSource = 'gemini_ai';
        modelUsed = DEFAULT_GEMINI_MODEL;
        fallbackReason = null;
        break;
      } catch (err) {
        lastErr = err;
        if (attempt < 2 && isRetryableGeminiError(err)) {
          await sleep(retryDelay * (attempt + 1));
          continue;
        }
        break;
      }
    }

    if (!analysisOutput) {
      fallbackReason = classifyGeminiFallbackReason(lastErr);
    }
  } else {
    fallbackReason = 'GEMINI_API_KEY_UNAVAILABLE';
  }

  if (!analysisOutput) {
    analysisOutput = runRuleBasedRoadAnalysis({
      title: reportRow.title,
      description: reportRow.description,
      category_id: reportRow.category_id,
      area_name: reportRow.area_name,
      evidence_count: evidenceRows.length,
      evidence_types: evidenceTypes,
      reading: linkedReading,
    });
    analysisSource = 'rule_based_fallback';
    modelUsed = 'deterministic-srs-rules';
  }

  const analysisId = `ai_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const analyzedAt = new Date().toISOString();
  const storedPayload = serializeStructuredAnalysis({
    summary: analysisOutput.detected_problem,
    reasoning: analysisOutput.reasoning,
    priority_factors: analysisOutput.priority_factors,
    analysis_source: analysisSource,
    model_used: modelUsed,
    fallback_reason: fallbackReason,
    input_fingerprint: fingerprint,
    sensor_context_label: sensorContextLabel,
  });

  db.exec('BEGIN IMMEDIATE;');
  try {
    if (!force) {
      const concurrentExisting = db
        .prepare(
          `SELECT analysis_id, detected_problem
           FROM ai_analysis_records
           WHERE report_id = ?
           ORDER BY analyzed_at DESC, rowid DESC
           LIMIT 1`
        )
        .get(reportRow.report_id) as { analysis_id: string; detected_problem: string } | undefined;

      if (
        concurrentExisting &&
        parseStoredDetectedProblem(concurrentExisting.detected_problem).input_fingerprint === fingerprint
      ) {
        db.exec('COMMIT;');
        const reused = listAIAnalyses(db, actor, reportRow.report_id).find(
          (item) => item.analysis_id === concurrentExisting.analysis_id
        );
        if (reused) {
          return { ...reused, reused_existing: true };
        }
      }
    }

    db.prepare(
      `INSERT INTO ai_analysis_records (
         analysis_id, report_id, reading_id, detected_problem,
         severity_level, priority_score, confidence_score, analyzed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      analysisId,
      reportRow.report_id,
      linkedReading?.reading_id ?? null,
      storedPayload,
      analysisOutput.severity_level,
      analysisOutput.priority_score,
      analysisOutput.confidence_score,
      analyzedAt
    );

    if (
      analysisOutput.severity_level === 'high' ||
      analysisOutput.severity_level === 'critical' ||
      analysisOutput.priority_score >= 60
    ) {
      dispatchAlertsForReport(db, {
        reportId: reportRow.report_id,
        areaName: reportRow.area_name,
        title: reportRow.title,
        alertTypes: ['high_priority'],
        severityLevel: analysisOutput.severity_level,
        priorityScore: analysisOutput.priority_score,
        isSimulated: linkedReading?.source_type === 'simulated_iot',
        sensorId: linkedReading?.sensor_id ?? null,
        sensorMetric: linkedReading ? `${linkedReading.value} ${linkedReading.unit}` : null,
      });
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const saved = listAIAnalyses(db, actor, reportRow.report_id).find(
    (item) => item.analysis_id === analysisId
  );

  if (!saved) {
    throw new AIAnalysisServiceError(500, 'PERSISTENCE_ERROR', 'Failed to read saved analysis record.');
  }

  return saved;
}
