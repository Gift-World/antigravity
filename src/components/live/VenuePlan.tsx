// src/components/live/VenuePlan.tsx
// A calm plan of the venue. Zones are neutral while calm; colour appears only
// when a zone needs attention, so colour itself is the alert.
import React from 'react';
import type { ZoneState, Level } from '@/lib/situation';
import { shortName } from '@/lib/situation';
import type { ZoneType } from '@/types/database';

// Generic stadium template: slots per zone type, in % of the plan.
const SLOTS: Record<string, [number, number, number, number][]> = {
  stage: [[33, 4, 34, 15]],
  floor_section: [[22, 22, 56, 26], [22, 51, 56, 26], [22, 80, 26, 15]],
  vip: [[4, 22, 16, 26], [80, 22, 16, 26]],
  medical_post: [[4, 51, 16, 12], [4, 65, 16, 12]],
  vendor_area: [[22, 80, 56, 15], [52, 80, 26, 15]],
  entry_gate: [[4, 4, 22, 15], [80, 51, 16, 13], [80, 66, 16, 12], [4, 80, 16, 15]],
  exit_gate: [[74, 4, 22, 15], [80, 80, 16, 15]],
  parking: [],
};

export const LEVEL_PAINT: Record<Level, { bg: string; fg: string; border: string }> = {
  calm: { bg: '#1A1F27', fg: '#C9CED6', border: '#262C35' },
  watch: { bg: '#3A2C12', fg: '#F5D9A3', border: '#8A6420' },
  act: { bg: '#4A1C1C', fg: '#FFD7D5', border: '#F0524F' },
};

interface Props {
  zones: ZoneState[];
  gateRates: Record<string, { in: number; out: number }>;
  selectedId: string | null;
  onSelect: (zoneId: string) => void;
  gateLevels?: Record<string, Level>;
}

export const VenuePlan: React.FC<Props> = ({ zones, gateRates, selectedId, onSelect, gateLevels = {} }) => {
  const used: Record<string, number> = {};
  const placed: { z: ZoneState; box: [number, number, number, number] }[] = [];
  const overflow: ZoneState[] = [];
  [...zones]
    .sort((a, b) => (a.zone.sort_order ?? 0) - (b.zone.sort_order ?? 0))
    .forEach((z) => {
      const type = z.zone.zone_type as ZoneType;
      const slots = SLOTS[type] || [];
      const i = used[type] || 0;
      if (i < slots.length) {
        placed.push({ z, box: slots[i] });
        used[type] = i + 1;
      } else {
        overflow.push(z);
      }
    });

  const label = (z: ZoneState) => {
    if (z.zone.zone_type === 'entry_gate' || z.zone.zone_type === 'exit_gate') {
      const r = gateRates[z.zone.id];
      if (z.zone.zone_type === 'exit_gate') return 'Exit';
      return r ? `${Math.round(r.in)}/min` : 'No scans';
    }
    if (z.density === null) return 'No count';
    return `${z.density.toFixed(1)}/m²`;
  };
  const levelOf = (z: ZoneState): Level => gateLevels[z.zone.id] || z.level;

  return (
    <div className="space-y-3">
      <div className="relative h-[440px] rounded-xl bg-[#0E1115] overflow-hidden" role="group" aria-label="Venue plan">
        {placed.map(({ z, box: [x, y, w, h] }) => {
          const paint = LEVEL_PAINT[levelOf(z)];
          const selected = selectedId === z.zone.id;
          return (
            <button
              key={z.zone.id}
              type="button"
              onClick={() => onSelect(z.zone.id)}
              aria-pressed={selected}
              aria-label={`${z.zone.name}: ${label(z)}`}
              className="absolute rounded-[10px] flex flex-col items-center justify-center gap-0.5 p-1 text-center transition-colors"
              style={{
                left: `${x}%`,
                top: `${y}%`,
                width: `${w}%`,
                height: `${h}%`,
                background: paint.bg,
                color: paint.fg,
                border: selected ? '2px solid #4C8DFF' : `1px solid ${paint.border}`,
              }}
            >
              <span className="text-[13px] font-semibold leading-tight">{shortName(z.zone.name)}</span>
              <span className="text-xs tabular opacity-90">{label(z)}</span>
            </button>
          );
        })}
      </div>
      {overflow.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {overflow.map((z) => {
            const paint = LEVEL_PAINT[levelOf(z)];
            return (
              <button
                key={z.zone.id}
                type="button"
                onClick={() => onSelect(z.zone.id)}
                className="h-9 px-3 rounded-lg text-[13px]"
                style={{ background: paint.bg, color: paint.fg, border: `1px solid ${paint.border}` }}
              >
                {shortName(z.zone.name)} · {label(z)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
