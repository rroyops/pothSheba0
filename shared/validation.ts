export interface CoordinateValidationResult {
  valid: boolean;
  withinBangladesh: boolean;
  reason: 'ok' | 'invalid_range' | 'nan';
}

export interface ReportValidationInput {
  title: string;
  description: string;
  category_id: string;
  latitude: number;
  longitude: number;
  address: string;
  area_name: string;
}

export interface ValidationIssue {
  field: string;
  code: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export const BANGLADESH_BOUNDS = {
  minLat: 20.5,
  maxLat: 26.7,
  minLng: 88.0,
  maxLng: 92.7,
} as const;

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const EVIDENCE_EXTENSION_BY_MIME: Record<
  (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number],
  string
> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

export const MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per-file backend cap
export const MAX_EVIDENCE_BATCH_BYTES = 4 * 1024 * 1024; // 4 MB safe total upload batch cap for serverless payload limit
export const MAX_EVIDENCE_FILES_PER_REPORT = 3;

export const ALL_REPORT_STATUSES = [
  'submitted',
  'validated',
  'under_review',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
] as const;

export type ReportStatusValue = (typeof ALL_REPORT_STATUSES)[number];

export function validateCoordinates(
  lat: number,
  lng: number,
  options?: { requireBangladeshBounds?: boolean }
): CoordinateValidationResult {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { valid: false, withinBangladesh: false, reason: 'nan' };
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { valid: false, withinBangladesh: false, reason: 'invalid_range' };
  }
  const withinBangladesh =
    lat >= BANGLADESH_BOUNDS.minLat &&
    lat <= BANGLADESH_BOUNDS.maxLat &&
    lng >= BANGLADESH_BOUNDS.minLng &&
    lng <= BANGLADESH_BOUNDS.maxLng;

  if (options?.requireBangladeshBounds && !withinBangladesh) {
    return { valid: false, withinBangladesh: false, reason: 'invalid_range' };
  }

  return { valid: true, withinBangladesh, reason: 'ok' };
}

export function validateReportPayload(input: Partial<ReportValidationInput>): ValidationResult {
  const issues: ValidationIssue[] = [];

  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const categoryId = typeof input.category_id === 'string' ? input.category_id.trim() : '';
  const address = typeof input.address === 'string' ? input.address.trim() : '';
  const areaName = typeof input.area_name === 'string' ? input.area_name.trim() : '';

  if (title.length < 5 || title.length > 160) {
    issues.push({
      field: 'title',
      code: 'INVALID_TITLE_LENGTH',
      message: 'Title must be between 5 and 160 characters.',
    });
  }

  if (description.length < 10 || description.length > 2000) {
    issues.push({
      field: 'description',
      code: 'INVALID_DESCRIPTION_LENGTH',
      message: 'Description must be between 10 and 2000 characters.',
    });
  }

  if (!categoryId || !/^[a-zA-Z0-9_-]{3,64}$/.test(categoryId)) {
    issues.push({
      field: 'category_id',
      code: 'INVALID_CATEGORY_ID',
      message: 'Valid category_id is required.',
    });
  }

  if (address.length < 3 || address.length > 250) {
    issues.push({
      field: 'address',
      code: 'INVALID_ADDRESS',
      message: 'Address must be between 3 and 250 characters.',
    });
  }

  if (areaName.length < 2 || areaName.length > 120) {
    issues.push({
      field: 'area_name',
      code: 'INVALID_AREA_NAME',
      message: 'Area name must be between 2 and 120 characters.',
    });
  }

  const lat = typeof input.latitude === 'number' ? input.latitude : Number.NaN;
  const lng = typeof input.longitude === 'number' ? input.longitude : Number.NaN;
  const coordCheck = validateCoordinates(lat, lng, { requireBangladeshBounds: true });

  if (!coordCheck.valid) {
    issues.push({
      field: 'coordinates',
      code: coordCheck.reason === 'nan' ? 'COORDINATES_NAN' : 'OUTSIDE_BANGLADESH_BOUNDS',
      message:
        'Coordinates must be valid latitude/longitude numbers within Bangladesh bounds (20.5–26.7 N, 88.0–92.7 E).',
    });
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

export function validateEvidenceMetadata(input: {
  file_type?: unknown;
  file_size_bytes?: unknown;
}): ValidationResult {
  const issues: ValidationIssue[] = [];
  const fileType = typeof input.file_type === 'string' ? input.file_type.trim().toLowerCase() : '';
  const size = typeof input.file_size_bytes === 'number' ? input.file_size_bytes : -1;

  if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(fileType as (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number])) {
    issues.push({
      field: 'file_type',
      code: 'UNSUPPORTED_FILE_TYPE',
      message: `Supported file types: ${ALLOWED_EVIDENCE_MIME_TYPES.join(', ')}.`,
    });
  }

  if (!Number.isFinite(size) || size <= 0 || size > MAX_EVIDENCE_SIZE_BYTES) {
    issues.push({
      field: 'file_size_bytes',
      code: 'INVALID_FILE_SIZE',
      message: `File size must be between 1 byte and ${MAX_EVIDENCE_SIZE_BYTES} bytes.`,
    });
  }

  return { valid: issues.length === 0, issues };
}

export const ALL_SENSOR_TYPES = [
  'water_depth',
  'road_vibration',
  'traffic_density',
  'visibility',
] as const;

export const ALL_SENSOR_SOURCE_TYPES = [
  'physical_iot',
  'simulated_iot',
  'external_api',
] as const;

export const ALL_SENSOR_STATUSES = ['online', 'intermittent', 'offline'] as const;

export const ALL_SEVERITY_LEVELS = ['low', 'medium', 'high', 'critical'] as const;

export type SensorTypeValue = (typeof ALL_SENSOR_TYPES)[number];
export type SensorSourceTypeValue = (typeof ALL_SENSOR_SOURCE_TYPES)[number];
export type SensorStatusValue = (typeof ALL_SENSOR_STATUSES)[number];
export type SeverityLevelValue = (typeof ALL_SEVERITY_LEVELS)[number];

export function getPriorityLevelFromScore(
  score: number
): 'p4_low' | 'p3_normal' | 'p2_high' | 'p1_urgent' {
  if (score >= 85) return 'p1_urgent';
  if (score >= 60) return 'p2_high';
  if (score >= 30) return 'p3_normal';
  return 'p4_low';
}

export function validateSensorRegistrationPayload(input: {
  sensor_id?: unknown;
  sensor_type?: unknown;
  source_type?: unknown;
  sensor_status?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  address?: unknown;
  area_name?: unknown;
}): ValidationResult {
  const issues: ValidationIssue[] = [];
  const sensorId = typeof input.sensor_id === 'string' ? input.sensor_id.trim() : '';
  const sensorType = typeof input.sensor_type === 'string' ? input.sensor_type.trim() : '';
  const sourceType = typeof input.source_type === 'string' ? input.source_type.trim() : '';
  const sensorStatus =
    typeof input.sensor_status === 'string' ? input.sensor_status.trim() : 'online';
  const address = typeof input.address === 'string' ? input.address.trim() : '';
  const areaName = typeof input.area_name === 'string' ? input.area_name.trim() : '';

  if (!sensorId || !/^[a-zA-Z0-9_-]{3,64}$/.test(sensorId)) {
    issues.push({
      field: 'sensor_id',
      code: 'INVALID_SENSOR_ID',
      message: 'sensor_id must be 3–64 characters (letters, digits, _ or -).',
    });
  }

  if (!ALL_SENSOR_TYPES.includes(sensorType as SensorTypeValue)) {
    issues.push({
      field: 'sensor_type',
      code: 'INVALID_SENSOR_TYPE',
      message: `sensor_type must be one of: ${ALL_SENSOR_TYPES.join(', ')}.`,
    });
  }

  if (!ALL_SENSOR_SOURCE_TYPES.includes(sourceType as SensorSourceTypeValue)) {
    issues.push({
      field: 'source_type',
      code: 'INVALID_SOURCE_TYPE',
      message: `source_type must be one of: ${ALL_SENSOR_SOURCE_TYPES.join(', ')}.`,
    });
  }

  if (!ALL_SENSOR_STATUSES.includes(sensorStatus as SensorStatusValue)) {
    issues.push({
      field: 'sensor_status',
      code: 'INVALID_SENSOR_STATUS',
      message: `sensor_status must be one of: ${ALL_SENSOR_STATUSES.join(', ')}.`,
    });
  }

  if (address.length < 3 || address.length > 250) {
    issues.push({
      field: 'address',
      code: 'INVALID_ADDRESS',
      message: 'Address must be between 3 and 250 characters.',
    });
  }

  if (areaName.length < 2 || areaName.length > 120) {
    issues.push({
      field: 'area_name',
      code: 'INVALID_AREA_NAME',
      message: 'Area name must be between 2 and 120 characters.',
    });
  }

  const lat = typeof input.latitude === 'number' ? input.latitude : Number.NaN;
  const lng = typeof input.longitude === 'number' ? input.longitude : Number.NaN;
  const coordCheck = validateCoordinates(lat, lng, { requireBangladeshBounds: true });

  if (!coordCheck.valid) {
    issues.push({
      field: 'coordinates',
      code: coordCheck.reason === 'nan' ? 'COORDINATES_NAN' : 'OUTSIDE_BANGLADESH_BOUNDS',
      message:
        'Sensor coordinates must fall within Bangladesh bounds (20.5–26.7 N, 88.0–92.7 E).',
    });
  }

  return { valid: issues.length === 0, issues };
}

export function validateSensorReadingPayload(input: {
  sensor_id?: unknown;
  report_id?: unknown;
  reading_id?: unknown;
  data_type?: unknown;
  value?: unknown;
  unit?: unknown;
  received_at?: unknown;
}): ValidationResult {
  const issues: ValidationIssue[] = [];
  const sensorId = typeof input.sensor_id === 'string' ? input.sensor_id.trim() : '';
  const dataType = typeof input.data_type === 'string' ? input.data_type.trim() : '';
  const unit = typeof input.unit === 'string' ? input.unit.trim() : '';
  const value = typeof input.value === 'number' ? input.value : Number.NaN;

  if (!sensorId || !/^[a-zA-Z0-9_-]{3,64}$/.test(sensorId)) {
    issues.push({
      field: 'sensor_id',
      code: 'INVALID_SENSOR_ID',
      message: 'Valid sensor_id is required.',
    });
  }

  if (input.report_id !== undefined && input.report_id !== null && input.report_id !== '') {
    const repId = typeof input.report_id === 'string' ? input.report_id.trim() : '';
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(repId)) {
      issues.push({
        field: 'report_id',
        code: 'INVALID_REPORT_ID',
        message: 'report_id must be a valid report identifier.',
      });
    }
  }

  if (input.reading_id !== undefined && input.reading_id !== null && input.reading_id !== '') {
    const readId = typeof input.reading_id === 'string' ? input.reading_id.trim() : '';
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(readId)) {
      issues.push({
        field: 'reading_id',
        code: 'INVALID_READING_ID',
        message: 'reading_id must be 3–64 characters (letters, digits, _ or -).',
      });
    }
  }

  if (dataType.length < 2 || dataType.length > 64 || !/^[a-zA-Z0-9_ .-]+$/.test(dataType)) {
    issues.push({
      field: 'data_type',
      code: 'INVALID_DATA_TYPE',
      message: 'data_type must be 2–64 valid characters.',
    });
  }

  if (!Number.isFinite(value) || value < 0 || value > 100000) {
    issues.push({
      field: 'value',
      code: 'INVALID_SENSOR_VALUE',
      message: 'Sensor reading value must be a finite non-negative number (0–100000).',
    });
  }

  if (unit.length < 1 || unit.length > 24) {
    issues.push({
      field: 'unit',
      code: 'INVALID_UNIT',
      message: 'unit must be between 1 and 24 characters.',
    });
  }

  if (input.received_at !== undefined && input.received_at !== null && input.received_at !== '') {
    const iso = typeof input.received_at === 'string' ? input.received_at.trim() : '';
    if (!iso || Number.isNaN(Date.parse(iso))) {
      issues.push({
        field: 'received_at',
        code: 'INVALID_TIMESTAMP',
        message: 'received_at must be a valid ISO-8601 timestamp.',
      });
    }
  }

  return { valid: issues.length === 0, issues };
}

export const ALL_SRS_ROLES = [
  'citizen',
  'municipal_authority',
  'maintenance_team',
  'traffic_safety',
  'administrator',
  'iot_data_team',
] as const;

export const ALL_ACCOUNT_STATUSES = ['active', 'pending', 'suspended'] as const;

export type SrsRoleValue = (typeof ALL_SRS_ROLES)[number];
export type AccountStatusValue = (typeof ALL_ACCOUNT_STATUSES)[number];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9 -]{8,18}$/;

export function normalizePhoneNumber(rawPhone: string): string {
  const compact = rawPhone.trim().replace(/[\s-]+/g, '');
  if (compact.length === 11 && compact.startsWith('01')) {
    return `+880${compact.slice(1)}`;
  }
  if (compact.length === 13 && compact.startsWith('8801')) {
    return `+${compact}`;
  }
  return compact;
}

export function validateSignUpPayload(input: {
  full_name?: unknown;
  email?: unknown;
  phone?: unknown;
  password?: unknown;
}): ValidationResult {
  const issues: ValidationIssue[] = [];
  const fullName = typeof input.full_name === 'string' ? input.full_name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (fullName.length < 2 || fullName.length > 100) {
    issues.push({
      field: 'full_name',
      code: 'INVALID_FULL_NAME',
      message: 'Full name must be between 2 and 100 characters.',
    });
  }

  if (!EMAIL_PATTERN.test(email) || email.length > 160) {
    issues.push({
      field: 'email',
      code: 'INVALID_EMAIL',
      message: 'A valid email address is required.',
    });
  }

  const digitCount = phone.replace(/\D/g, '').length;
  if (!PHONE_PATTERN.test(phone) || digitCount < 8 || digitCount > 15) {
    issues.push({
      field: 'phone',
      code: 'INVALID_PHONE',
      message: 'A valid phone number (8–15 digits) is required.',
    });
  }

  if (password.length < 8 || password.length > 128) {
    issues.push({
      field: 'password',
      code: 'INVALID_PASSWORD',
      message: 'Password must be between 8 and 128 characters.',
    });
  }

  return { valid: issues.length === 0, issues };
}

export function validateLoginPayload(input: {
  email?: unknown;
  password?: unknown;
}): ValidationResult {
  const issues: ValidationIssue[] = [];
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (!EMAIL_PATTERN.test(email)) {
    issues.push({
      field: 'email',
      code: 'INVALID_EMAIL',
      message: 'A valid email address is required.',
    });
  }

  if (password.length < 1 || password.length > 128) {
    issues.push({
      field: 'password',
      code: 'INVALID_PASSWORD',
      message: 'Password is required.',
    });
  }

  return { valid: issues.length === 0, issues };
}

