// src/components/live/VenueHeatmap.tsx
import React, { useState } from 'react';
import { useAppStore } from '@/lib/store';
import { getDensityColor } from '@/lib/density';
import { ZoneType, VenueZone, ZoneDensityReading } from '@/types/database';
import { AlertTriangle, ShieldAlert, HeartPulse, Smartphone, MapPin } from 'lucide-react';
import { ZoneDetailModal } from './ZoneDetailModal';
import { formatNumber } from '@/lib/utils';

const DEFAULT_STADIUM_ZONES: VenueZone[] = [
  { id: 'c1111111-1111-1111-1111-111111111111', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Gate A (Main North Turnstiles)', zone_type: 'entry_gate', capacity: 2500, sort_order: 1 },
  { id: 'c2222222-2222-2222-2222-222222222222', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Gate B (East Public Entrance)', zone_type: 'entry_gate', capacity: 2500, sort_order: 2 },
  { id: 'c3333333-3333-3333-3333-333333333333', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Gate C (South Express Gate)', zone_type: 'entry_gate', capacity: 2000, sort_order: 3 },
  { id: 'c4444444-4444-4444-4444-444444444444', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Gate D (VIP & Artist Fast Track)', zone_type: 'entry_gate', capacity: 1000, sort_order: 4 },
  { id: 'c5555555-5555-5555-5555-555555555555', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Main Stage & Pit Barrier', zone_type: 'stage', capacity: 1500, sort_order: 5 },
  { id: 'c6666666-6666-6666-6666-666666666666', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Main Floor North (Front Pit)', zone_type: 'floor_section', capacity: 3500, sort_order: 6 },
  { id: 'c7777777-7777-7777-7777-777777777777', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Main Floor South (General Pitch)', zone_type: 'floor_section', capacity: 4500, sort_order: 7 },
  { id: 'c8888888-8888-8888-8888-888888888888', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'VIP Lounge East', zone_type: 'vip', capacity: 1200, sort_order: 8 },
  { id: 'c9999999-9999-9999-9999-999999999999', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'VIP Lounge West & Skybox', zone_type: 'vip', capacity: 1200, sort_order: 9 },
  { id: 'caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Medical Post Alpha (Red Cross)', zone_type: 'medical_post', capacity: 100, sort_order: 10 },
  { id: 'cbbbbbb0-bbbb-bbbb-bbbb-bbbbbbbbbbbb', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Medical Post Bravo (Triage)', zone_type: 'medical_post', capacity: 100, sort_order: 11 },
  { id: 'ccccccc0-cccc-cccc-cccc-cccccccccccc', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Food & Cashless Bar Court', zone_type: 'vendor_area', capacity: 1800, sort_order: 12 },
  { id: 'cdddddd0-dddd-dddd-dddd-dddddddddddd', venue_id: 'b1111111-1111-1111-1111-111111111111', name: 'Emergency Exit 1 & 2 (North)', zone_type: 'exit_gate', capacity: 4000, sort_order: 13 },
];

export const VenueHeatmap: React.FC = () => {
  const {
    events,
    venues,
    activeEventId,
    densityReadings,
    incidents,
    selectedZoneId,
    setSelectedZoneId,
  } = useAppStore();

  const [inspectZone, setInspectZone] = useState<{ zone: VenueZone; reading: ZoneDensityReading } | null>(null);

  const activeEvent = events.find((e) => e.id === activeEventId) || events[0];
  const venueObj = activeEvent?.venue || venues.find((v) => v.id === activeEvent?.venue_id) || venues[0];
  const zones = (venueObj?.zones && venueObj.zones.length > 0)
    ? venueObj.zones
    : (venues.find((v) => v.zones && v.zones.length > 0)?.zones || DEFAULT_STADIUM_ZONES);

  // SVG Zone polygon definitions (Layout mapped for Nyayo National Stadium)
  const zoneSVGMappings: Record<
    string,
    {
      d: string;
      labelPos: { x: number; y: number };
      displayName: string;
      capacity: number;
    }
  > = {
    // Gate A (Main North)
    'c1111111-1111-1111-1111-111111111111': {
      d: 'M 180,30 L 320,30 L 300,75 L 200,75 Z',
      labelPos: { x: 250, y: 55 },
      displayName: 'Gate A',
      capacity: 2500,
    },
    // Gate B (East Public)
    'c2222222-2222-2222-2222-222222222222': {
      d: 'M 720,160 L 780,180 L 780,300 L 720,280 Z',
      labelPos: { x: 750, y: 240 },
      displayName: 'Gate B',
      capacity: 2500,
    },
    // Gate C (South Express)
    'c3333333-3333-3333-3333-333333333333': {
      d: 'M 720,320 L 780,340 L 780,440 L 720,420 Z',
      labelPos: { x: 750, y: 380 },
      displayName: 'Gate C',
      capacity: 2000,
    },
    // Gate D (VIP / Artist Fast Track)
    'c4444444-4444-4444-4444-444444444444': {
      d: 'M 20,180 L 80,160 L 80,260 L 20,280 Z',
      labelPos: { x: 50, y: 220 },
      displayName: 'Gate D (VIP)',
      capacity: 1000,
    },
    // Stage & Front Barrier
    'c5555555-5555-5555-5555-555555555555': {
      d: 'M 310,85 L 490,85 L 470,145 L 330,145 Z',
      labelPos: { x: 400, y: 115 },
      displayName: 'Stage Area',
      capacity: 1500,
    },
    // Main Floor North (Front Pit)
    'c6666666-6666-6666-6666-666666666666': {
      d: 'M 230,155 L 570,155 L 560,280 L 240,280 Z',
      labelPos: { x: 400, y: 215 },
      displayName: 'Main Floor (Front)',
      capacity: 3500,
    },
    // Main Floor South (General Pitch)
    'c7777777-7777-7777-7777-777777777777': {
      d: 'M 235,290 L 565,290 L 550,425 L 250,425 Z',
      labelPos: { x: 400, y: 355 },
      displayName: 'Main Floor (Back)',
      capacity: 4500,
    },
    // VIP Lounge East
    'c8888888-8888-8888-8888-888888888888': {
      d: 'M 580,155 L 700,165 L 690,280 L 570,280 Z',
      labelPos: { x: 635, y: 220 },
      displayName: 'VIP Lounge East',
      capacity: 1200,
    },
    // VIP Lounge West & Skybox
    'c9999999-9999-9999-9999-999999999999': {
      d: 'M 100,165 L 220,155 L 230,280 L 110,280 Z',
      labelPos: { x: 165, y: 220 },
      displayName: 'VIP Lounge West',
      capacity: 1200,
    },
    // Medical Post Alpha
    'caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa': {
      d: 'M 100,300 L 210,300 L 205,375 L 95,375 Z',
      labelPos: { x: 150, y: 338 },
      displayName: 'Medical Tent 1',
      capacity: 100,
    },
    // Medical Post Bravo
    'cbbbbbb0-bbbb-bbbb-bbbb-bbbbbbbbbbbb': {
      d: 'M 590,300 L 700,300 L 705,375 L 595,375 Z',
      labelPos: { x: 650, y: 338 },
      displayName: 'Medical Tent 2',
      capacity: 100,
    },
    // Food & Bar Court
    'ccccccc0-cccc-cccc-cccc-cccccccccccc': {
      d: 'M 240,435 L 560,435 L 540,490 L 260,490 Z',
      labelPos: { x: 400, y: 462 },
      displayName: 'Food & Drinks Court',
      capacity: 1800,
    },
    // Emergency Exits
    'cdddddd0-dddd-dddd-dddd-dddddddddddd': {
      d: 'M 480,30 L 620,30 L 600,75 L 500,75 Z',
      labelPos: { x: 550, y: 55 },
      displayName: 'Emergency Exits',
      capacity: 4000,
    },
  };

  // The drawing is a generic stadium template. Each venue zone is placed in
  // the next free slot of its type (gates in gate slots, floors in floor slots),
  // so venues created by organisers render too, not only the seeded one.
  const slotZoneType: ZoneType[] = DEFAULT_STADIUM_ZONES.map((z) => z.zone_type);
  const slotShapes = DEFAULT_STADIUM_ZONES.map((z) => zoneSVGMappings[z.id]);
  const placedShapes: Record<string, (typeof slotShapes)[number]> = {};
  {
    const used = new Set<number>();
    const ordered = [...zones].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    for (const zone of ordered) {
      if (zoneSVGMappings[zone.id]) {
        placedShapes[zone.id] = zoneSVGMappings[zone.id];
        used.add(DEFAULT_STADIUM_ZONES.findIndex((z) => z.id === zone.id));
        continue;
      }
      let slot = slotZoneType.findIndex((t, i) => t === zone.zone_type && !used.has(i));
      if (slot === -1) slot = slotZoneType.findIndex((_, i) => !used.has(i));
      if (slot === -1) continue; // more zones than template slots
      used.add(slot);
      placedShapes[zone.id] = {
        ...slotShapes[slot],
        displayName: zone.name.replace(/\s*\(.*\)\s*/, '') || zone.name,
        capacity: zone.capacity,
      };
    }
  }

  const getReadingForZone = (zoneId: string): ZoneDensityReading => {
    return (
      densityReadings.find((r) => r.zone_id === zoneId) || {
        id: `dr_${zoneId}`,
        event_id: activeEvent?.id || '',
        zone_id: zoneId,
        timestamp: new Date().toISOString(),
        estimated_count: 0,
        density_per_sqm: 0, // no reading yet: never imply a measured value
        risk_level: 'safe',
        source: 'scan_count',
      }
    );
  };

  if (!activeEvent || zones.length === 0) {
    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center bg-ag-surface/40 border border-ag-border rounded-2xl p-8 text-center text-ag-text-secondary font-sans">
        <div className="w-16 h-16 rounded-full bg-ag-surface border border-ag-border flex items-center justify-center mb-3">
          <MapPin className="w-8 h-8 text-ag-text-muted" />
        </div>
        <h3 className="font-bold text-white text-base">No venue data loaded</h3>
        <p className="text-xs text-ag-text-muted mt-1 max-w-xs">
          No venue zones configured for this event. Configure zones in the Venues section to view live crowd density.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex flex-col bg-ag-surface/40 border border-ag-border rounded-2xl overflow-hidden select-none font-sans">
      {/* Header Bar */}
      <div className="flex items-center justify-between px-5 py-3 bg-ag-surface/90 border-b border-ag-border backdrop-blur-sm z-10">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-ag-green animate-pulse" />
          <span className="font-bold text-sm text-white">Crowd Density Map</span>
          <span className="text-xs text-ag-text-secondary ml-1">• Tap any zone for details</span>
        </div>

        {/* Friendly Legend */}
        <div className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-ag-green font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-ag-green" /> Safe (&lt;3/m²)
          </span>
          <span className="flex items-center gap-1.5 text-ag-yellow font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-ag-yellow" /> Caution (3–{activeEvent?.safety_config?.density_warning ?? 4.5}/m²)
          </span>
          <span className="flex items-center gap-1.5 text-ag-red font-bold animate-pulse">
            <span className="w-2.5 h-2.5 rounded-full bg-ag-red" /> Danger (≥{activeEvent?.safety_config?.density_warning ?? 4.5}/m²)
          </span>
        </div>
      </div>

      {/* SVG Interactive Venue Map */}
      <div className="flex-1 relative flex items-center justify-center p-3 sm:p-6 overflow-hidden bg-radial-dark">
        <svg
          viewBox="0 0 800 520"
          className="w-full h-full max-h-[580px] drop-shadow-2xl transition-all duration-300"
        >
          <defs>
            <radialGradient id="stadiumTrack" cx="50%" cy="50%" r="50%">
              <stop offset="60%" stopColor="#12121A" stopOpacity="0.8" />
              <stop offset="95%" stopColor="#1A1A25" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#2A2A35" stopOpacity="1" />
            </radialGradient>

            <filter id="criticalGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Outer Stadium Boundary */}
          <ellipse
            cx="400"
            cy="260"
            rx="390"
            ry="245"
            fill="url(#stadiumTrack)"
            stroke="#2A2A35"
            strokeWidth="2.5"
            strokeDasharray="6 6"
          />

          {/* Inner Pitch Oval */}
          <ellipse
            cx="400"
            cy="260"
            rx="340"
            ry="205"
            fill="#0A0A0F"
            stroke="#448AFF"
            strokeWidth="1.5"
            strokeOpacity="0.3"
          />

          {/* Zones */}
          {zones.map((zone) => {
            const svgData = placedShapes[zone.id];
            if (!svgData) return null;

            const reading = getReadingForZone(zone.id);
            const color = getDensityColor(reading.density_per_sqm);
            const isSelected = selectedZoneId === zone.id;
            const isCritical = reading.density_per_sqm >= 5.5;

            // Calculate percentage capacity
            const cap = svgData.capacity || zone.capacity || 2000;
            const count = reading.estimated_count;
            const percentFull = Math.min(100, Math.round((count / cap) * 100));

            // Check if there are active incidents in this zone
            const zoneIncidents = incidents.filter(
              (i) => i.zone_id === zone.id && i.status !== 'resolved'
            );

            return (
              <g
                key={zone.id}
                onClick={() => {
                  setSelectedZoneId(zone.id);
                  setInspectZone({ zone, reading });
                }}
                className="cursor-pointer transition-all duration-300 group"
              >
                {/* Zone Polygon */}
                <path
                  d={svgData.d}
                  fill={color.fill}
                  stroke={isSelected ? '#FFFFFF' : color.stroke}
                  strokeWidth={isSelected ? 3.5 : isCritical ? 3 : 1.5}
                  filter={isCritical ? 'url(#criticalGlow)' : undefined}
                  className={`transition-all duration-300 ${
                    isCritical ? 'animate-pulse' : 'hover:brightness-125'
                  }`}
                />

                {/* Zone Label & Simple People Count */}
                <text
                  x={svgData.labelPos.x}
                  y={svgData.labelPos.y - 5}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="12"
                  fontWeight="700"
                  className="pointer-events-none drop-shadow-md select-none font-sans"
                >
                  {svgData.displayName || zone.name}
                </text>

                {/* Percentage & Count (Friendly) */}
                <text
                  x={svgData.labelPos.x}
                  y={svgData.labelPos.y + 12}
                  textAnchor="middle"
                  fill={color.text}
                  fontSize="11"
                  fontWeight="700"
                  className="pointer-events-none drop-shadow-md select-none font-mono"
                >
                  {percentFull}% full ({formatNumber(count)})
                </text>

                {/* Incident Markers */}
                {zoneIncidents.map((inc, idx) => (
                  <g
                    key={inc.id}
                    transform={`translate(${svgData.labelPos.x - 12 + idx * 16}, ${
                      svgData.labelPos.y - 28
                    })`}
                    className="animate-bounce"
                  >
                    <circle cx="10" cy="10" r="10" fill="#FF1744" stroke="#FFFFFF" strokeWidth="1.5" />
                    {inc.incident_type === 'phone_theft' ? (
                      <Smartphone className="w-3 h-3 text-white translate-x-[4px] translate-y-[4px]" />
                    ) : inc.incident_type === 'medical' ? (
                      <HeartPulse className="w-3 h-3 text-white translate-x-[4px] translate-y-[4px]" />
                    ) : (
                      <ShieldAlert className="w-3 h-3 text-white translate-x-[4px] translate-y-[4px]" />
                    )}
                  </g>
                ))}
              </g>
            );
          })}
        </svg>

        {/* Modal on zone click */}
        {inspectZone && (
          <ZoneDetailModal
            zone={inspectZone.zone}
            reading={inspectZone.reading}
            onClose={() => setInspectZone(null)}
          />
        )}
      </div>
    </div>
  );
};
