// src/components/live/HeadcountReporter.tsx
// Stewards count the people in their zone and send it. The database turns the
// count into people per m², classifies the risk and raises alerts, so the
// control room's density map reflects what is actually on the ground.
import React, { useMemo, useState } from 'react';
import { Users, Send, Minus, Plus } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { supabaseService } from '@/lib/supabaseService';
import { getRiskLevelFromDensity } from '@/lib/density';
import { ZoneDensityReading } from '@/types/database';

const RISK_STYLE: Record<string, string> = {
  safe: 'text-ag-green',
  elevated: 'text-ag-yellow',
  warning: 'text-ag-orange',
  critical: 'text-ag-red',
};

export const HeadcountReporter: React.FC = () => {
  const { events, activeEventId, isSupabaseConnected } = useAppStore();
  const activeEvent = events.find((e) => e.id === activeEventId) || events[0];
  const zones = useMemo(
    () => (activeEvent?.venue?.zones || []).filter((z) => !['entry_gate', 'exit_gate', 'parking'].includes(z.zone_type)),
    [activeEvent]
  );
  const [zoneId, setZoneId] = useState('');
  const [count, setCount] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ text: string; risk: string } | null>(null);
  const [error, setError] = useState('');

  if (!activeEvent || zones.length === 0) return null;
  const selectedZone = zones.find((z) => z.id === zoneId) || zones[0];
  const n = Math.max(0, parseInt(count || '0', 10) || 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setSending(true);
    try {
      if (isSupabaseConnected) {
        const r = await supabaseService.recordZoneHeadcount(activeEvent.id, selectedZone.id, n);
        setResult({
          text: `${Number(r.density).toFixed(1)} people/m² · ${r.risk_level.toUpperCase()}${r.alert_raised ? ' · control room alerted' : ''}`,
          risk: r.risk_level,
        });
      } else {
        // Demo mode: same maths as the database, applied locally.
        const area = selectedZone.area_sqm || Math.max(selectedZone.capacity / 2, 1);
        const density = Number((n / area).toFixed(2));
        const risk = getRiskLevelFromDensity(density, activeEvent.safety_config?.density_warning, activeEvent.safety_config?.density_critical);
        const reading: ZoneDensityReading = {
          id: `dr_${Date.now()}`,
          event_id: activeEvent.id,
          zone_id: selectedZone.id,
          timestamp: new Date().toISOString(),
          estimated_count: n,
          density_per_sqm: density,
          risk_level: risk,
          source: 'manual',
        };
        useAppStore.setState((state) => ({ densityReadings: [reading, ...state.densityReadings] }));
        setResult({ text: `${density.toFixed(1)} people/m² · ${risk.toUpperCase()}`, risk });
      }
      setCount('');
    } catch (err: any) {
      setError(err.message || 'Could not send the headcount.');
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="p-4 rounded-2xl border border-ag-border bg-ag-surface/60 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-white">
        <Users className="w-4 h-4 text-ag-blue" /> Report a headcount
      </div>
      <select
        value={selectedZone.id}
        onChange={(e) => setZoneId(e.target.value)}
        aria-label="Zone"
        className="w-full bg-ag-black border border-ag-border rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-ag-blue"
      >
        {zones.map((z) => (
          <option key={z.id} value={z.id}>{z.name}</option>
        ))}
      </select>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Fewer" onClick={() => setCount(String(Math.max(0, n - 10)))}
          className="h-11 w-11 shrink-0 rounded-lg border border-ag-border text-white flex items-center justify-center">
          <Minus className="w-4 h-4" />
        </button>
        <input
          inputMode="numeric"
          pattern="[0-9]*"
          value={count}
          onChange={(e) => setCount(e.target.value.replace(/\D/g, ''))}
          placeholder="People in zone"
          aria-label="People in zone"
          className="h-11 flex-1 min-w-0 bg-ag-black border border-ag-border rounded-lg px-3 text-lg text-white text-center font-mono focus:outline-none focus:border-ag-blue"
        />
        <button type="button" aria-label="More" onClick={() => setCount(String(n + 10))}
          className="h-11 w-11 shrink-0 rounded-lg border border-ag-border text-white flex items-center justify-center">
          <Plus className="w-4 h-4" />
        </button>
      </div>
      <button
        type="submit"
        disabled={sending || count === ''}
        className="w-full h-11 rounded-lg bg-ag-blue text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
      >
        <Send className="w-4 h-4" /> {sending ? 'Sending…' : 'Send count'}
      </button>
      {result && <div className={`text-sm font-semibold text-center ${RISK_STYLE[result.risk] || 'text-white'}`}>{result.text}</div>}
      {error && <div className="text-xs text-ag-red text-center">{error}</div>}
    </form>
  );
};
