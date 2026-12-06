import React, { useMemo, useState } from 'react';
import { Crosshair, MapPin } from 'lucide-react';
import { BANGLADESH_BOUNDS, validateCoordinates } from '../../../shared/validation';
import { useLanguage } from '../../i18n/useLanguage';

interface BangladeshLocationPickerProps {
  latitude: string;
  longitude: string;
  onSelectCoordinates: (lat: number, lng: number) => void;
}

type MapMode = 'national' | 'dhaka';

interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

const NATIONAL_BOUNDS: BoundingBox = {
  minLat: BANGLADESH_BOUNDS.minLat,
  maxLat: BANGLADESH_BOUNDS.maxLat,
  minLng: BANGLADESH_BOUNDS.minLng,
  maxLng: BANGLADESH_BOUNDS.maxLng,
};

const DHAKA_BOUNDS: BoundingBox = {
  minLat: 23.68,
  maxLat: 23.9,
  minLng: 90.32,
  maxLng: 90.46,
};

const SVG_WIDTH = 600;
const SVG_HEIGHT = 400;

// Approximate Bangladesh national silhouette in lat/lng for clear visual spatial reference
const BANGLADESH_OUTLINE: Array<[number, number]> = [
  [26.63, 88.35],
  [26.35, 89.05],
  [26.15, 89.82],
  [25.25, 89.85],
  [25.18, 91.22],
  [25.18, 92.35],
  [24.38, 92.18],
  [23.72, 91.25],
  [23.02, 91.45],
  [23.68, 92.22],
  [22.45, 92.58],
  [21.25, 92.32],
  [20.72, 92.32],
  [21.45, 91.92],
  [22.32, 91.78],
  [22.82, 91.25],
  [22.15, 90.85],
  [21.85, 90.15],
  [21.65, 89.12],
  [22.55, 88.92],
  [23.38, 88.68],
  [24.22, 88.12],
  [24.95, 88.25],
  [25.88, 88.15],
];

const NATIONAL_HUBS = [
  { id: 'dhaka', bn: 'ঢাকা', en: 'Dhaka', lat: 23.8103, lng: 90.4125 },
  { id: 'chattogram', bn: 'চট্টগ্রাম', en: 'Chattogram', lat: 22.3569, lng: 91.7832 },
  { id: 'sylhet', bn: 'সিলেট', en: 'Sylhet', lat: 24.8949, lng: 91.8687 },
  { id: 'rajshahi', bn: 'রাজশাহী', en: 'Rajshahi', lat: 24.3745, lng: 88.6042 },
  { id: 'khulna', bn: 'খুলনা', en: 'Khulna', lat: 22.8456, lng: 89.5403 },
  { id: 'barishal', bn: 'বরিশাল', en: 'Barishal', lat: 22.701, lng: 90.3535 },
  { id: 'rangpur', bn: 'রংপুর', en: 'Rangpur', lat: 25.7439, lng: 89.2752 },
  { id: 'mymensingh', bn: 'ময়মনসিংহ', en: 'Mymensingh', lat: 24.7471, lng: 90.4203 },
];

const DHAKA_HUBS = [
  { id: 'uttara', bn: 'উত্তরা', en: 'Uttara', lat: 23.8759, lng: 90.3795 },
  { id: 'mirpur10', bn: 'মিরপুর-১০', en: 'Mirpur-10', lat: 23.8069, lng: 90.3687 },
  { id: 'gulshan2', bn: 'গুলশান-২', en: 'Gulshan-2', lat: 23.7925, lng: 90.4148 },
  { id: 'dhanmondi', bn: 'ধানমন্ডি', en: 'Dhanmondi', lat: 23.7461, lng: 90.3742 },
  { id: 'motijheel', bn: 'মতিঝিল', en: 'Motijheel', lat: 23.733, lng: 90.4172 },
  { id: 'jatrabari', bn: 'যাত্রাবাড়ী', en: 'Jatrabari', lat: 23.7104, lng: 90.4349 },
];

function projectPoint(lat: number, lng: number, bounds: BoundingBox): { x: number; y: number } {
  const xRatio = (lng - bounds.minLng) / (bounds.maxLng - bounds.minLng);
  const yRatio = (bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat);
  return {
    x: Number((xRatio * SVG_WIDTH).toFixed(2)),
    y: Number((yRatio * SVG_HEIGHT).toFixed(2)),
  };
}

export function BangladeshLocationPicker({
  latitude,
  longitude,
  onSelectCoordinates,
}: BangladeshLocationPickerProps) {
  const { language, t } = useLanguage();
  const [mapMode, setMapMode] = useState<MapMode>('national');

  const bounds = mapMode === 'national' ? NATIONAL_BOUNDS : DHAKA_BOUNDS;

  const parsedPin = useMemo(() => {
    if (!latitude.trim() || !longitude.trim()) return null;
    const lat = Number(latitude);
    const lng = Number(longitude);
    const check = validateCoordinates(lat, lng, { requireBangladeshBounds: true });
    if (!check.valid) return null;
    return { lat, lng, ...projectPoint(lat, lng, bounds) };
  }, [latitude, longitude, bounds]);

  const outlinePoints = useMemo(() => {
    if (mapMode !== 'national') return '';
    return BANGLADESH_OUTLINE.map(([lat, lng]) => {
      const pt = projectPoint(lat, lng, NATIONAL_BOUNDS);
      return `${pt.x},${pt.y}`;
    }).join(' ');
  }, [mapMode]);

  const hubs = mapMode === 'national' ? NATIONAL_HUBS : DHAKA_HUBS;

  const handleSvgClick = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const xFrac = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const yFrac = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));

    const lng = bounds.minLng + xFrac * (bounds.maxLng - bounds.minLng);
    const lat = bounds.maxLat - yFrac * (bounds.maxLat - bounds.minLat);

    onSelectCoordinates(Number(lat.toFixed(5)), Number(lng.toFixed(5)));
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-[#F5F8F6] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#087A4B]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[#102A43]">
            {t.reportForm.mapPickerTitle}
          </span>
        </div>

        <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5">
          <button
            type="button"
            onClick={() => setMapMode('national')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
              mapMode === 'national'
                ? 'bg-[#087A4B] text-white'
                : 'text-[#102A43] hover:text-[#064E3B]'
            }`}
          >
            {t.reportForm.mapModeNational}
          </button>
          <button
            type="button"
            onClick={() => setMapMode('dhaka')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
              mapMode === 'dhaka'
                ? 'bg-[#087A4B] text-white'
                : 'text-[#102A43] hover:text-[#064E3B]'
            }`}
          >
            {t.reportForm.mapModeDhaka}
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-600">{t.reportForm.mapPickerHint}</p>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <svg
          role="img"
          aria-label={t.reportForm.mapPickerTitle}
          data-testid="bd-location-map"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          onClick={handleSvgClick}
          className="w-full h-auto max-h-72 cursor-crosshair select-none block"
        >
          <rect x="0" y="0" width={SVG_WIDTH} height={SVG_HEIGHT} fill="#F2F7F4" />

          {/* Coordinate grid lines */}
          {[0.2, 0.4, 0.6, 0.8].map((ratio) => (
            <g key={ratio}>
              <line
                x1={SVG_WIDTH * ratio}
                y1={0}
                x2={SVG_WIDTH * ratio}
                y2={SVG_HEIGHT}
                stroke="#DCE7E0"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <line
                x1={0}
                y1={SVG_HEIGHT * ratio}
                x2={SVG_WIDTH}
                y2={SVG_HEIGHT * ratio}
                stroke="#DCE7E0"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
            </g>
          ))}

          {mapMode === 'national' ? (
            <>
              <polygon
                points={outlinePoints}
                fill="#E3F2EA"
                stroke="#087A4B"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Dhaka Corridor reference box */}
              {(() => {
                const tl = projectPoint(DHAKA_BOUNDS.maxLat, DHAKA_BOUNDS.minLng, NATIONAL_BOUNDS);
                const br = projectPoint(DHAKA_BOUNDS.minLat, DHAKA_BOUNDS.maxLng, NATIONAL_BOUNDS);
                return (
                  <rect
                    x={tl.x}
                    y={tl.y}
                    width={Math.max(8, br.x - tl.x)}
                    height={Math.max(8, br.y - tl.y)}
                    fill="rgba(16, 42, 67, 0.08)"
                    stroke="#102A43"
                    strokeWidth="1"
                  />
                );
              })()}
            </>
          ) : (
            <>
              {/* Dhaka major road corridors reference lines */}
              <line x1="160" y1="20" x2="210" y2="380" stroke="#CBD5E1" strokeWidth="5" />
              <line x1="340" y1="30" x2="365" y2="370" stroke="#CBD5E1" strokeWidth="5" />
              <line x1="60" y1="220" x2="520" y2="235" stroke="#CBD5E1" strokeWidth="4" />
              <line x1="120" y1="120" x2="480" y2="145" stroke="#E2E8F0" strokeWidth="3" />
            </>
          )}

          {/* Reference city / corridor hubs */}
          {hubs.map((hub) => {
            const pt = projectPoint(hub.lat, hub.lng, bounds);
            return (
              <g
                key={hub.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectCoordinates(hub.lat, hub.lng);
                }}
                className="cursor-pointer"
              >
                <circle cx={pt.x} cy={pt.y} r="4.5" fill="#102A43" opacity="0.82" />
                <text
                  x={pt.x + 7}
                  y={pt.y + 4}
                  fontSize="11"
                  fontWeight="600"
                  fill="#102A43"
                >
                  {hub[language]}
                </text>
              </g>
            );
          })}

          {/* Selected target pin */}
          {parsedPin &&
            parsedPin.x >= 0 &&
            parsedPin.x <= SVG_WIDTH &&
            parsedPin.y >= 0 &&
            parsedPin.y <= SVG_HEIGHT && (
              <g>
                <circle
                  cx={parsedPin.x}
                  cy={parsedPin.y}
                  r="14"
                  fill="rgba(8, 122, 75, 0.18)"
                  stroke="#087A4B"
                  strokeWidth="1.5"
                />
                <circle cx={parsedPin.x} cy={parsedPin.y} r="6" fill="#087A4B" stroke="#FFFFFF" strokeWidth="2" />
              </g>
            )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-600">
        <span>
          Bounds: {bounds.minLat.toFixed(2)}–{bounds.maxLat.toFixed(2)}°N, {bounds.minLng.toFixed(2)}–
          {bounds.maxLng.toFixed(2)}°E
        </span>
        {parsedPin ? (
          <span className="inline-flex items-center gap-1 text-[#064E3B] font-semibold">
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            {parsedPin.lat.toFixed(5)}, {parsedPin.lng.toFixed(5)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
