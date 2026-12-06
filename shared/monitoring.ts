import type { SensorTypeValue, SeverityLevelValue } from './validation.ts';

export type MonitoringThresholdLevel = 'normal' | 'elevated' | 'critical';

export const WATERLOGGING_THRESHOLDS_CM = {
  elevated: 15,
  critical: 30,
} as const;

export const HAZARD_SENSOR_THRESHOLDS = {
  road_vibration: { elevated: 7, critical: 11, unit: 'mm/s' },
  traffic_density: { elevated: 50, critical: 75, unit: 'veh/min' },
  visibility: { elevated: 300, critical: 150, unit: 'm' },
} as const;

export function classifyWaterloggingLevel(valueCm: number): MonitoringThresholdLevel {
  if (!Number.isFinite(valueCm)) return 'normal';
  if (valueCm >= WATERLOGGING_THRESHOLDS_CM.critical) return 'critical';
  if (valueCm >= WATERLOGGING_THRESHOLDS_CM.elevated) return 'elevated';
  return 'normal';
}

export function classifyHazardSensorLevel(
  sensorType: SensorTypeValue,
  value: number
): MonitoringThresholdLevel {
  if (!Number.isFinite(value)) return 'normal';
  switch (sensorType) {
    case 'water_depth':
      return classifyWaterloggingLevel(value);
    case 'road_vibration':
      if (value >= HAZARD_SENSOR_THRESHOLDS.road_vibration.critical) return 'critical';
      if (value >= HAZARD_SENSOR_THRESHOLDS.road_vibration.elevated) return 'elevated';
      return 'normal';
    case 'traffic_density':
      if (value >= HAZARD_SENSOR_THRESHOLDS.traffic_density.critical) return 'critical';
      if (value >= HAZARD_SENSOR_THRESHOLDS.traffic_density.elevated) return 'elevated';
      return 'normal';
    case 'visibility':
      if (value <= HAZARD_SENSOR_THRESHOLDS.visibility.critical) return 'critical';
      if (value <= HAZARD_SENSOR_THRESHOLDS.visibility.elevated) return 'elevated';
      return 'normal';
  }
}

export function thresholdLevelToSeverity(level: MonitoringThresholdLevel): SeverityLevelValue {
  if (level === 'critical') return 'critical';
  if (level === 'elevated') return 'high';
  return 'low';
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeDateFilterBound(
  raw: string | undefined,
  bound: 'start' | 'end'
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!ISO_DATE_PATTERN.test(trimmed)) {
    return null;
  }
  const timestamp = bound === 'start' ? `${trimmed}T00:00:00.000Z` : `${trimmed}T23:59:59.999Z`;
  return Number.isNaN(Date.parse(timestamp)) ? null : timestamp;
}
