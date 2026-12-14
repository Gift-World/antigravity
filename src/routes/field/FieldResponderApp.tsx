// src/routes/field/FieldResponderApp.tsx
// The steward / medic phone. First principles: one hand, loud crowd, bright
// sun, patchy signal. So: light screen, the task from control first, counting
// in one tap, two giant buttons (Report, SOS), Kiswahili or English.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, AlertTriangle, Siren, Check, WifiOff, Languages, Clock } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { supabaseService } from '@/lib/supabaseService';
import { computeZoneStates, shortName, zoneArea } from '@/lib/situation';
import { isSupabaseConfigured } from '@/lib/supabase';
import { AccountButton } from '@/components/auth/AccountButton';
import type { IncidentType, ZoneDensityReading } from '@/types/database';

type Lang = 'en' | 'sw';
const T = {
  en: {
    startShift: 'Start shift', endShift: 'End shift', onShift: 'On shift since', offShift: 'Not on shift', online: 'Online', offline: 'Offline: will send when signal returns', task: 'Your task · from control', noTask: 'No task right now',
    keepCounting: 'Control has your update. Keep counting every 5 minutes.', done: 'Done', count: 'Count people here',
    send: 'Send count', zone: 'Zone', lastSent: 'Last sent', never: 'Not counted yet', report: 'Report', sos: 'Hold for SOS',
    sosSent: 'SOS sent. Help is coming.', whatHappened: 'What happened?', where: 'Where?', sendReport: 'Send report',
    cancel: 'Cancel', reported: 'Report sent to control.', tooFull: 'Too full. Control alerted.', busy: 'Busy. Keep watching.', calm: 'Calm.',
    types: { medical: 'Medical', fight: 'Fight', crush_risk: 'Crowd pushing', phone_theft: 'Theft', gate_breach: 'Gate breach', other: 'Other' },
  },
  sw: {
    startShift: 'Anza zamu', endShift: 'Maliza zamu', onShift: 'Kazini tangu', offShift: 'Hauko zamuni', online: 'Mtandaoni', offline: 'Hakuna mtandao: itatumwa mtandao ukirudi', task: 'Kazi yako · kutoka kituo', noTask: 'Hakuna kazi sasa',
    keepCounting: 'Kituo kimepokea. Endelea kuhesabu kila dakika 5.', done: 'Imekamilika', count: 'Hesabu watu hapa',
    send: 'Tuma idadi', zone: 'Eneo', lastSent: 'Ilitumwa', never: 'Bado haijahesabiwa', report: 'Ripoti', sos: 'Shikilia kwa SOS',
    sosSent: 'SOS imetumwa. Msaada unakuja.', whatHappened: 'Nini kimetokea?', where: 'Wapi?', sendReport: 'Tuma ripoti',
    cancel: 'Ghairi', reported: 'Ripoti imetumwa kituoni.', tooFull: 'Imejaa sana. Kituo kimearifiwa.', busy: 'Kuna msongamano. Endelea kuangalia.', calm: 'Shwari.',
    types: { medical: 'Matibabu', fight: 'Vita', crush_risk: 'Msukumano', phone_theft: 'Wizi', gate_breach: 'Lango kuvunjwa', other: 'Nyingine' },
  },
};
const REPORT_TYPES: IncidentType[] = ['medical', 'crush_risk', 'fight', 'phone_theft', 'gate_breach', 'other'];

export const FieldResponderApp: React.FC = () => {
  const {
    currentUser, setUserRole, events, activeEventId, alerts, densityReadings,
    acknowledgeAlert, createIncident, triggerAlert, isSupabaseConnected,
  } = useAppStore();
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('ag_lang') as Lang) || 'en');
  const t = T[lang];
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const event = events.find((e) => e.id === activeEventId && e.status === 'live') || events.find((e) => e.status === 'live') || events[0];
  const zones = useMemo(
    () => (event?.venue?.zones || []).filter((z) => !['entry_gate', 'exit_gate', 'parking'].includes(z.zone_type)),
    [event]
  );
  const [zoneId, setZoneId] = useState<string>('');
  const zone = zones.find((z) => z.id === zoneId) || zones[0];
  const [count, setCount] = useState<number>(0);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ text: string; tone: 'calm' | 'watch' | 'act' } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportType, setReportType] = useState<IncidentType>('medical');
  const [notice, setNotice] = useState<string | null>(null);
  const [sosProgress, setSosProgress] = useState(0);
  const [sosSent, setSosSent] = useState(false);
  const sosTimer = useRef<number | null>(null);
  // Clock in and out: hours become pay on the organiser's Money screen.
  const [shiftStart, setShiftStart] = useState<string | null>(null);
  const [shiftBusy, setShiftBusy] = useState(false);
  useEffect(() => {
    if (!event || !isSupabaseConnected) return;
    supabaseService.fetchShifts(event.id).then((rows) => {
      const open = rows.find((r) => r.status === 'open' && r.user_id === currentUser.id);
      setShiftStart(open ? open.started_at : null);
    });
  }, [event?.id, isSupabaseConnected, currentUser.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleShift = async () => {
    if (!event) return;
    setShiftBusy(true);
    try {
      if (shiftStart) {
        if (isSupabaseConnected) await supabaseService.endShift(event.id);
        setShiftStart(null);
      } else {
        const started = isSupabaseConnected ? (await supabaseService.startShift(event.id)).started_at : new Date().toISOString();
        setShiftStart(started);
      }
    } catch (err: any) {
      setNotice(err.message || 'Could not update your shift.');
    } finally {
      setShiftBusy(false);
    }
  };

  useEffect(() => localStorage.setItem('ag_lang', lang), [lang]);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // Start the counter at the zone's last known count, so a steward adjusts
  // instead of typing a big number from scratch.
  const zoneState = useMemo(() => computeZoneStates(event, densityReadings).find((z) => z.zone.id === zone?.id), [event, densityReadings, zone]);
  useEffect(() => {
    setCount(zoneState?.people ?? 0);
    setResult(null);
  }, [zone?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const isMedical = currentUser.role === 'medical';
  const task = alerts.find(
    (a) =>
      a.event_id === event?.id &&
      !a.acknowledged_at &&
      ['gate_directive', 'custom', 'density_critical', 'density_warning', 'capacity_locked', 'sos'].includes(a.alert_type) &&
      (a.target_audience === 'all' || a.target_audience === (isMedical ? 'medical' : 'security'))
  );

  const flash = (text: string) => {
    setNotice(text);
    setTimeout(() => setNotice(null), 3500);
  };

  const sendCount = async () => {
    if (!event || !zone) return;
    setSending(true);
    try {
      let density: number;
      let tone: 'calm' | 'watch' | 'act';
      if (isSupabaseConnected) {
        const r = await supabaseService.recordZoneHeadcount(event.id, zone.id, count);
        density = Number(r.density);
        tone = r.risk_level === 'critical' || r.risk_level === 'warning' ? 'act' : r.risk_level === 'elevated' ? 'watch' : 'calm';
      } else {
        density = Math.round((count / zoneArea(zone)) * 100) / 100;
        const warn = event.safety_config?.density_warning ?? 4.5;
        tone = density >= warn ? 'act' : density >= warn * 0.67 ? 'watch' : 'calm';
        const reading: ZoneDensityReading = {
          id: `dr_${Date.now()}`, event_id: event.id, zone_id: zone.id, timestamp: new Date().toISOString(),
          estimated_count: count, density_per_sqm: density,
          risk_level: tone === 'act' ? (density >= (event.safety_config?.density_critical ?? 5.5) ? 'critical' : 'warning') : tone === 'watch' ? 'elevated' : 'safe',
          source: 'manual',
        };
        useAppStore.setState((s) => ({ densityReadings: [reading, ...s.densityReadings] }));
      }
      setResult({ text: `${density.toFixed(1)} people/m² · ${tone === 'act' ? t.tooFull : tone === 'watch' ? t.busy : t.calm}`, tone });
    } catch (err: any) {
      setResult({ text: err.message || 'Could not send. Try again.', tone: 'watch' });
    } finally {
      setSending(false);
    }
  };

  const sendReport = () => {
    if (!event) return;
    createIncident({
      event_id: event.id,
      zone_id: zone?.id || null,
      incident_type: reportType,
      severity: reportType === 'crush_risk' ? 'high' : reportType === 'medical' || reportType === 'fight' ? 'medium' : 'low',
      title: `${T.en.types[reportType as keyof typeof T.en.types] || 'Incident'} at ${zone ? shortName(zone.name) : 'venue'}`,
      description: `Reported by ${currentUser.full_name} from the field app.`,
      reported_by: currentUser.id || null,
      assigned_to: null,
      status: 'open',
    });
    setReportOpen(false);
    flash(t.reported);
  };

  const fireSos = () => {
    if (!event) return;
    createIncident({
      event_id: event.id,
      zone_id: zone?.id || null,
      incident_type: 'other',
      severity: 'critical',
      title: `SOS from ${currentUser.full_name}${zone ? ` at ${shortName(zone.name)}` : ''}`,
      description: 'Staff SOS from the field app. Send help to this location.',
      reported_by: currentUser.id || null,
      assigned_to: null,
      status: 'open',
    });
    triggerAlert({
      event_id: event.id, alert_type: 'sos', zone_id: zone?.id || null,
      message: `SOS: ${currentUser.full_name}${zone ? ` at ${shortName(zone.name)}` : ''} needs help now.`,
      severity: 'critical', target_audience: 'all', auto_generated: false, acknowledged_by: null, acknowledged_at: null,
    });
    setSosSent(true);
  };

  const startSos = () => {
    if (sosSent) return;
    const started = Date.now();
    sosTimer.current = window.setInterval(() => {
      const p = Math.min(1, (Date.now() - started) / 1500);
      setSosProgress(p);
      if (p >= 1) { stopSos(); fireSos(); }
    }, 50);
  };
  const stopSos = () => {
    if (sosTimer.current) window.clearInterval(sosTimer.current);
    sosTimer.current = null;
    setSosProgress(0);
  };

  const tone = result?.tone;
  const resultStyle = tone === 'act' ? 'bg-[#FDECEC] text-[#B42520]' : tone === 'watch' ? 'bg-[#FFF4E0] text-[#8A5A00]' : 'bg-[#EAF6EF] text-[#17703C]';

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#111418] font-sans flex justify-center">
      <div className="w-full max-w-md flex flex-col gap-3.5 px-4 pt-5 pb-6 min-h-screen">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] text-[#5B6470] truncate">{currentUser.full_name} · {isMedical ? 'Medical' : currentUser.role === 'security' ? 'Security' : 'Supervisor'}</div>
            <div className="text-lg font-bold truncate">{event?.title || 'No live event'}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={() => setLang(lang === 'en' ? 'sw' : 'en')} className="h-10 px-3 rounded-lg border border-[#C9CFD6] bg-white text-[13px] font-semibold flex items-center gap-1" aria-label="Change language">
              <Languages className="w-4 h-4" />{lang === 'en' ? 'SW' : 'EN'}
            </button>
            {isSupabaseConfigured ? (
              <AccountButton className="!text-[#111418] !border-[#C9CFD6] bg-white h-10" />
            ) : (
              <select value={currentUser.role} onChange={(e) => setUserRole(e.target.value as any)} aria-label="Demo role" className="h-10 rounded-lg border border-[#C9CFD6] bg-white text-[13px] px-2">
                <option value="security">Security</option>
                <option value="medical">Medical</option>
                <option value="super_admin">Admin</option>
              </select>
            )}
          </div>
        </header>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDE1E6] bg-white px-4 py-3">
          <div className="flex items-center gap-2 text-[15px]">
            <Clock className="w-5 h-5 text-[#5B6470]" />
            {shiftStart ? (
              <span><span className="text-[#5B6470]">{t.onShift}</span> <span className="font-semibold tabular">{new Date(shiftStart).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', hour12: false })}</span></span>
            ) : (
              <span className="text-[#5B6470]">{t.offShift}</span>
            )}
          </div>
          <button type="button" onClick={toggleShift} disabled={shiftBusy || !event}
            className={`h-10 px-4 rounded-xl text-[15px] font-semibold disabled:opacity-50 ${shiftStart ? 'border border-[#C9CFD6] bg-white text-[#111418]' : 'bg-[#1F5FD6] text-white'}`}>
            {shiftStart ? t.endShift : t.startShift}
          </button>
        </div>

        <div className={`flex items-center gap-2 text-[13px] ${online ? 'text-[#5B6470]' : 'text-[#B42520] font-semibold'}`}>
          {online ? <span className="w-2 h-2 rounded-full bg-[#1F9D55]" /> : <WifiOff className="w-4 h-4" />}
          {online ? t.online : t.offline}
        </div>

        {task ? (
          <section className="bg-white border-2 border-[#D93B37] rounded-2xl p-4 flex flex-col gap-2.5" aria-live="assertive">
            <div className="text-[13px] font-bold text-[#B42520]">{t.task}</div>
            <div className="text-[22px] font-bold leading-tight">{task.message}</div>
            <div className="text-[13px] text-[#5B6470]">{new Date(task.created_at).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', hour12: false })}</div>
            <button type="button" onClick={() => acknowledgeAlert(task.id, currentUser.id)} className="h-[52px] rounded-xl bg-[#1F5FD6] text-white text-[17px] font-semibold flex items-center justify-center gap-2">
              <Check className="w-5 h-5" />{t.done}
            </button>
          </section>
        ) : (
          <section className="bg-white border border-[#DDE1E6] rounded-2xl p-4">
            <div className="text-[13px] font-bold text-[#5B6470]">{t.noTask}</div>
            <div className="text-[17px] font-semibold mt-1.5">{t.keepCounting}</div>
          </section>
        )}

        <section className="bg-white border border-[#DDE1E6] rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex justify-between items-baseline gap-2">
            <h2 className="text-base font-bold">{t.count}</h2>
            <span className="text-[13px] text-[#5B6470]">
              {zoneState?.staleMinutes == null ? t.never : zoneState.staleMinutes <= 0 ? `${t.lastSent} ${lang === 'sw' ? 'sasa hivi' : 'just now'}` : `${t.lastSent} ${zoneState.staleMinutes} min`}
            </span>
          </div>
          <label className="sr-only" htmlFor="zone">{t.zone}</label>
          <select id="zone" value={zone?.id || ''} onChange={(e) => setZoneId(e.target.value)} className="h-12 rounded-xl border border-[#C9CFD6] bg-[#F6F7F9] px-3 text-[16px] font-semibold">
            {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
          <div className="flex items-center gap-2.5">
            <button type="button" aria-label="Minus 50" onClick={() => setCount((c) => Math.max(0, c - 50))} className="w-16 h-16 rounded-2xl border border-[#C9CFD6] bg-[#F6F7F9] flex flex-col items-center justify-center font-semibold">
              <Minus className="w-5 h-5" /><span className="text-xs">50</span>
            </button>
            <input
              inputMode="numeric"
              aria-label="People in zone"
              value={count.toLocaleString('en-KE')}
              onChange={(e) => setCount(Math.min(200000, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)))}
              className="flex-1 min-w-0 h-16 text-center text-[36px] font-bold tabular bg-transparent outline-none"
            />
            <button type="button" aria-label="Plus 50" onClick={() => setCount((c) => c + 50)} className="w-16 h-16 rounded-2xl border border-[#C9CFD6] bg-[#F6F7F9] flex flex-col items-center justify-center font-semibold">
              <Plus className="w-5 h-5" /><span className="text-xs">50</span>
            </button>
          </div>
          <button type="button" onClick={sendCount} disabled={sending || !zone} className="h-[52px] rounded-xl bg-[#1F5FD6] text-white text-[17px] font-semibold disabled:opacity-50">
            {sending ? '…' : t.send}
          </button>
          {result && <div className={`rounded-xl px-3 py-2.5 text-[15px] font-semibold ${resultStyle}`} role="status">{result.text}</div>}
        </section>

        {notice && <div className="rounded-xl bg-[#EAF6EF] text-[#17703C] px-3 py-2.5 text-[15px] font-semibold" role="status">{notice}</div>}

        {reportOpen && (
          <section className="bg-white border border-[#DDE1E6] rounded-2xl p-4 flex flex-col gap-3" aria-label={t.whatHappened}>
            <h2 className="text-base font-bold">{t.whatHappened}</h2>
            <div className="grid grid-cols-2 gap-2">
              {REPORT_TYPES.map((rt) => (
                <button
                  key={rt}
                  type="button"
                  aria-pressed={reportType === rt}
                  onClick={() => setReportType(rt)}
                  className={`h-12 rounded-xl border text-[15px] font-semibold ${reportType === rt ? 'border-[#1F5FD6] bg-[#EAF1FE] text-[#1F5FD6]' : 'border-[#C9CFD6] bg-white'}`}
                >
                  {t.types[rt as keyof typeof t.types]}
                </button>
              ))}
            </div>
            <div className="text-[13px] text-[#5B6470]">{t.where} {zone ? zone.name : '—'}</div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setReportOpen(false)} className="flex-1 h-12 rounded-xl border border-[#C9CFD6] bg-white font-semibold">{t.cancel}</button>
              <button type="button" onClick={sendReport} className="flex-1 h-12 rounded-xl bg-[#1F5FD6] text-white font-semibold">{t.sendReport}</button>
            </div>
          </section>
        )}

        <div className="flex-1" />

        {sosSent && <div className="rounded-xl bg-[#FDECEC] text-[#B42520] px-3 py-2.5 text-[15px] font-bold text-center" role="alert">{t.sosSent}</div>}

        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => setReportOpen(true)} className="h-[88px] rounded-2xl border border-[#C9CFD6] bg-white text-[17px] font-semibold flex flex-col items-center justify-center gap-1.5">
            <AlertTriangle className="w-6 h-6" />{t.report}
          </button>
          <button
            type="button"
            onPointerDown={startSos}
            onPointerUp={stopSos}
            onPointerLeave={stopSos}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fireSos(); }}
            className="relative overflow-hidden h-[88px] rounded-2xl text-white text-[17px] font-bold flex flex-col items-center justify-center gap-1.5 select-none"
            style={{ background: sosSent ? '#7A1512' : '#D93B37', touchAction: 'none' }}
          >
            <span className="absolute inset-y-0 left-0 bg-black/25" style={{ width: `${sosProgress * 100}%` }} aria-hidden="true" />
            <Siren className="w-6 h-6 relative" /><span className="relative">{sosSent ? 'SOS ✓' : t.sos}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
