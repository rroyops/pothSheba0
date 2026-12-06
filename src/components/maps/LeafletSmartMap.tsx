import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Flame, Globe2, Layers, MapPin, Maximize2 } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';
import type { SmartMapReport } from '../../services/apiClient';
import type { SeverityLevel } from '../../types/domain';

export type SmartMapViewMode = 'pins' | 'clusters' | 'heatmap';

interface LeafletSmartMapProps {
  reports: SmartMapReport[];
  selectedReportId: string | null;
  onSelectReport: (reportId: string) => void;
}

const BANGLADESH_CENTER: [number, number] = [23.777, 90.399];
const BANGLADESH_DEFAULT_ZOOM = 7;
const DHAKA_CENTER: [number, number] = [23.7808, 90.4005];
const DHAKA_ZOOM = 12;

function getSeverityColor(severity: SeverityLevel | null): string {
  switch (severity) {
    case 'critical':
      return '#B91C1C';
    case 'high':
      return '#D97706';
    case 'medium':
      return '#0284C7';
    case 'low':
      return '#087A4B';
    default:
      return '#475569';
  }
}

function getSeverityWeight(severity: SeverityLevel | null): number {
  switch (severity) {
    case 'critical':
      return 1.0;
    case 'high':
      return 0.8;
    case 'medium':
      return 0.55;
    case 'low':
      return 0.38;
    default:
      return 0.42;
  }
}

function getCategoryGlyphSvg(categoryId: string): string {
  // Static trusted SVG path strings only (never interpolate user data)
  switch (categoryId) {
    case 'cat_waterlogging':
      return '<path d="M12 6.5C9.7 9.6 8.2 11.7 8.2 13.7a3.8 3.8 0 0 0 7.6 0c0-2-1.5-4.1-3.8-7.2Z" fill="#FFFFFF"/>';
    case 'cat_hazard':
      return '<path d="M12 7.2 16.8 15.6H7.2L12 7.2Z" fill="#FFFFFF"/><rect x="11.4" y="10.2" width="1.2" height="2.7" fill="#102A43"/><circle cx="12" cy="14.1" r="0.7" fill="#102A43"/>';
    case 'cat_streetlight':
      return '<circle cx="12" cy="11.2" r="3.1" fill="#FFFFFF"/><rect x="10.8" y="14.6" width="2.4" height="1.8" rx="0.6" fill="#FFFFFF"/>';
    case 'cat_pothole':
    default:
      return '<polygon points="12,7 16.5,11.5 12,16 7.5,11.5" fill="#FFFFFF"/>';
  }
}

function createCategorySeverityIcon(
  categoryId: string,
  severity: SeverityLevel | null,
  selected: boolean
): L.DivIcon {
  const fill = getSeverityColor(severity);
  const ring = selected ? '#102A43' : '#FFFFFF';
  const size = selected ? 38 : 30;
  const scaleRing = selected
    ? `<circle cx="12" cy="12" r="11" fill="none" stroke="#102A43" stroke-width="2" stroke-dasharray="3 2"/>`
    : '';
  const glyph = getCategoryGlyphSvg(categoryId);

  const html = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
      ${scaleRing}
      <circle cx="12" cy="12" r="9" fill="${fill}" stroke="${ring}" stroke-width="2"/>
      ${glyph}
    </svg>
  `;

  return L.divIcon({
    className: 'pothsheba-map-marker',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createClusterIcon(count: number, hasCritical: boolean, hasHigh: boolean): L.DivIcon {
  const safeCount = Math.max(2, Math.floor(count));
  const bg = hasCritical ? '#B91C1C' : hasHigh ? '#D97706' : '#087A4B';
  const size = safeCount >= 10 ? 44 : 38;
  const html = `
    <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#FFFFFF;border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(16,42,67,0.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;font-family:'JetBrains Mono',monospace;">
      ${safeCount}
    </div>
  `;

  return L.divIcon({
    className: 'pothsheba-cluster-marker',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function buildSafePopupElement(
  report: SmartMapReport,
  categoryLabel: string,
  severityLabel: string,
  statusLabel: string
): HTMLElement {
  const container = document.createElement('div');
  container.className = 'text-xs space-y-1 min-w-[180px] max-w-[240px]';

  const idRow = document.createElement('div');
  idRow.className = 'font-mono font-bold text-[#064E3B]';
  idRow.textContent = report.report_id;

  const titleEl = document.createElement('div');
  titleEl.className = 'font-semibold text-[#102A43]';
  titleEl.textContent = report.title;

  const metaEl = document.createElement('div');
  metaEl.className = 'text-slate-600';
  metaEl.textContent = `${categoryLabel} · ${severityLabel} · ${statusLabel}`;

  const areaEl = document.createElement('div');
  areaEl.className = 'text-slate-500';
  areaEl.textContent = `${report.location.area_name} (${report.location.latitude.toFixed(4)}, ${report.location.longitude.toFixed(4)})`;

  container.append(idRow, titleEl, metaEl, areaEl);
  return container;
}

export function LeafletSmartMap({
  reports,
  selectedReportId,
  onSelectReport,
}: LeafletSmartMapProps) {
  const { language, t, pick } = useLanguage();
  const nf = useMemo(
    () => new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US'),
    [language]
  );

  const [viewMode, setViewMode] = useState<SmartMapViewMode>('pins');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelectReport);
  onSelectRef.current = onSelectReport;

  const legendSeverities: Array<{ key: SeverityLevel | 'unclassified'; color: string; label: string }> =
    useMemo(
      () => [
        { key: 'critical', color: '#B91C1C', label: t.severities.critical },
        { key: 'high', color: '#D97706', label: t.severities.high },
        { key: 'medium', color: '#0284C7', label: t.severities.medium },
        { key: 'low', color: '#087A4B', label: t.severities.low },
        { key: 'unclassified', color: '#475569', label: t.smartMap.unclassifiedBadge },
      ],
      [t]
    );

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: BANGLADESH_CENTER,
      zoom: BANGLADESH_DEFAULT_ZOOM,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markerLayerRef.current = layerGroup;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      markerMapRef.current.clear();
    };
  }, []);

  const renderLayers = useCallback(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current.clear();

    if (reports.length === 0) return;

    const addSinglePin = (report: SmartMapReport) => {
      const severity = report.latest_analysis?.severity_level ?? null;
      const isSelected = report.report_id === selectedReportId;
      const marker = L.marker([report.location.latitude, report.location.longitude], {
        icon: createCategorySeverityIcon(report.category_id, severity, isSelected),
        title: `${report.report_id}: ${report.title}`,
      });

      const sevLabel = severity ? t.severities[severity] : t.smartMap.unclassifiedBadge;
      const popupDom = buildSafePopupElement(
        report,
        pick(report.category_name),
        sevLabel,
        t.statuses[report.current_status]
      );

      marker.bindPopup(popupDom);
      marker.on('click', () => {
        onSelectRef.current(report.report_id);
      });

      marker.addTo(layer);
      markerMapRef.current.set(report.report_id, marker);
    };

    if (viewMode === 'pins') {
      for (const report of reports) {
        addSinglePin(report);
      }
      return;
    }

    if (viewMode === 'clusters') {
      const gridPx = 48;
      const buckets = new Map<string, SmartMapReport[]>();
      for (const report of reports) {
        const pt = map.latLngToContainerPoint([report.location.latitude, report.location.longitude]);
        const key = `${Math.floor(pt.x / gridPx)}:${Math.floor(pt.y / gridPx)}`;
        const arr = buckets.get(key) ?? [];
        arr.push(report);
        buckets.set(key, arr);
      }

      for (const items of buckets.values()) {
        if (items.length === 1) {
          addSinglePin(items[0]);
          continue;
        }
        const avgLat = items.reduce((s, r) => s + r.location.latitude, 0) / items.length;
        const avgLng = items.reduce((s, r) => s + r.location.longitude, 0) / items.length;
        const hasCritical = items.some((r) => r.latest_analysis?.severity_level === 'critical');
        const hasHigh = items.some((r) => r.latest_analysis?.severity_level === 'high');

        const clusterMarker = L.marker([avgLat, avgLng], {
          icon: createClusterIcon(items.length, hasCritical, hasHigh),
          title: `${items.length}`,
        });
        clusterMarker.on('click', () => {
          const bounds = L.latLngBounds(
            items.map((r) => [r.location.latitude, r.location.longitude] as [number, number])
          );
          if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [44, 44], maxZoom: 16 });
          }
        });
        clusterMarker.addTo(layer);
      }
      return;
    }

    // Heatmap mode: spatial density + severity intensity circles computed strictly from real coordinates
    const zoom = map.getZoom();
    const baseRadiusMeters = Math.max(180, Math.round(6500 / Math.pow(1.42, Math.max(0, zoom - 7))));
    for (const report of reports) {
      const severity = report.latest_analysis?.severity_level ?? null;
      const weight = getSeverityWeight(severity);
      const color = getSeverityColor(severity);

      L.circle([report.location.latitude, report.location.longitude], {
        radius: baseRadiusMeters * (0.9 + weight * 0.55),
        stroke: false,
        fillColor: color,
        fillOpacity: 0.22 + weight * 0.16,
      }).addTo(layer);

      const core = L.circleMarker([report.location.latitude, report.location.longitude], {
        radius: report.report_id === selectedReportId ? 7 : 5,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.9,
      });
      const sevLabel = severity ? t.severities[severity] : t.smartMap.unclassifiedBadge;
      core.bindPopup(
        buildSafePopupElement(
          report,
          pick(report.category_name),
          sevLabel,
          t.statuses[report.current_status]
        )
      );
      core.on('click', () => {
        onSelectRef.current(report.report_id);
      });
      core.addTo(layer);
    }
  }, [reports, selectedReportId, viewMode, t, pick]);

  // Fit bounds when reports set changes (unless a valid marker is already selected)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    renderLayers();

    if (
      reports.length > 0 &&
      (!selectedReportId || !reports.some((r) => r.report_id === selectedReportId))
    ) {
      map.invalidateSize(false);
      const bounds = L.latLngBounds(
        reports.map((r) => [r.location.latitude, r.location.longitude] as [number, number])
      );
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
      }
    }
  }, [reports, selectedReportId, viewMode, renderLayers]);

  // Recompute clusters/heatmap radii cleanly on zoom or pan
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handleViewportUpdate = () => {
      if (viewMode !== 'pins') {
        renderLayers();
      }
    };
    map.on('zoomend moveend', handleViewportUpdate);
    return () => {
      map.off('zoomend moveend', handleViewportUpdate);
    };
  }, [viewMode, renderLayers]);

  // Pan to selected marker when selection or loaded reports change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedReportId) return;
    const marker = markerMapRef.current.get(selectedReportId);
    if (marker) {
      map.invalidateSize(false);
      const latLng = marker.getLatLng();
      map.setView(latLng, Math.max(map.getZoom(), 13), { animate: false });
      marker.openPopup();
    } else {
      const target = reports.find((r) => r.report_id === selectedReportId);
      if (target) {
        map.setView([target.location.latitude, target.location.longitude], Math.max(map.getZoom(), 13), {
          animate: false,
        });
      }
    }
  }, [selectedReportId, reports]);

  const handleFitVisible = () => {
    const map = mapRef.current;
    if (!map || reports.length === 0) return;
    const bounds = L.latLngBounds(
      reports.map((r) => [r.location.latitude, r.location.longitude] as [number, number])
    );
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    }
  };

  const handleDhakaView = () => {
    mapRef.current?.setView(DHAKA_CENTER, DHAKA_ZOOM, { animate: true });
  };

  const handleBangladeshView = () => {
    mapRef.current?.setView(BANGLADESH_CENTER, BANGLADESH_DEFAULT_ZOOM, { animate: true });
  };

  return (
    <div className="space-y-3">
      {/* Map Viewport & Layer Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleFitVisible}
            disabled={reports.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43] disabled:opacity-50 whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
            <span>{t.smartMap.mapControls.fitVisibleBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleDhakaView}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43] whitespace-nowrap"
          >
            <Crosshair className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
            <span>{t.smartMap.mapControls.dhakaViewBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleBangladeshView}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F8F6] hover:bg-slate-100 text-xs font-semibold text-[#102A43] whitespace-nowrap"
          >
            <Globe2 className="w-3.5 h-3.5 text-[#087A4B]" aria-hidden="true" />
            <span>{t.smartMap.mapControls.bangladeshViewBtn}</span>
          </button>
        </div>

        {/* Layer Switcher: Pins | Clusters | Heatmap */}
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label={t.smartMap.viewModes.label}
            className="inline-flex items-center rounded-lg border border-slate-200 bg-[#F5F8F6] p-0.5 text-xs"
          >
            <button
              type="button"
              data-testid="smart-map-mode-pins"
              onClick={() => setViewMode('pins')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'pins' ? 'bg-[#087A4B] text-white' : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              <MapPin className="w-3 h-3" aria-hidden="true" />
              <span>{t.smartMap.viewModes.pins}</span>
            </button>
            <button
              type="button"
              data-testid="smart-map-mode-clusters"
              onClick={() => setViewMode('clusters')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'clusters'
                  ? 'bg-[#087A4B] text-white'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              <Layers className="w-3 h-3" aria-hidden="true" />
              <span>{t.smartMap.viewModes.clusters}</span>
            </button>
            <button
              type="button"
              data-testid="smart-map-mode-heatmap"
              onClick={() => setViewMode('heatmap')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'heatmap'
                  ? 'bg-[#087A4B] text-white'
                  : 'text-slate-600 hover:text-[#102A43]'
              }`}
            >
              <Flame className="w-3 h-3" aria-hidden="true" />
              <span>{t.smartMap.viewModes.heatmap}</span>
            </button>
          </div>

          <span className="text-[11px] font-mono-tabular text-slate-500 whitespace-nowrap">
            {nf.format(reports.length)} {t.smartMap.metrics.mappedPins}
          </span>
        </div>
      </div>

      {/* Real Leaflet + OpenStreetMap Container */}
      <div
        ref={containerRef}
        data-testid="smart-leaflet-map"
        className="pothsheba-leaflet-map w-full h-[380px] sm:h-[440px] lg:h-[480px] rounded-xl border border-slate-200 overflow-hidden bg-slate-100"
      />

      {/* Legend */}
      <div className="rounded-xl border border-slate-200 bg-[#F5F8F6] p-3.5 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-[#102A43]">{t.smartMap.mapControls.legendTitle}</div>
          {viewMode !== 'pins' && (
            <span className="text-[11px] text-[#064E3B] font-medium">
              {t.smartMap.mapControls.heatmapHint}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-slate-500 font-medium">
            {t.smartMap.mapControls.severityLegendTitle}:
          </span>
          {legendSeverities.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5 text-[#102A43]">
              <span
                className="w-3 h-3 rounded-full inline-block border border-white shadow-xs"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
        <div className="text-[11px] text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-1 pt-1 border-t border-slate-200/80">
          <span>{t.smartMap.mapControls.osmNote}</span>
          <span className="text-[#064E3B] font-medium">{t.smartMap.mapControls.privacyNotice}</span>
        </div>
      </div>
    </div>
  );
}

