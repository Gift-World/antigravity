// src/routes/scanner/ScannerApp.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { supabaseService } from '@/lib/supabaseService';
import { zoneArea } from '@/lib/situation';
import type { ZoneDensityReading } from '@/types/database';
import { soundManager } from '@/lib/audio';
import { parseQRPayload } from '@/lib/qr';
import { Ticket } from '@/types/database';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { isSupabaseConfigured } from '@/lib/supabase';
import { AccountButton } from '@/components/auth/AccountButton';
import { Html5Qrcode } from 'html5-qrcode';
import { QrCode, CheckCircle2, XCircle, Settings } from 'lucide-react';

export const ScannerApp: React.FC = () => {
  const {
    tickets,
    activeEventId,
    events,
    currentUser,
    processGateScan,
    gateScans,
  } = useAppStore();

  const activeEvent = events.find((e) => e.id === activeEventId) || events[0];

  const venueGates = activeEvent?.venue?.zones?.filter((z) => z.zone_type === 'entry_gate') || [];
  const gates = venueGates.map((g) => ({ id: g.id, name: g.name }));
  const [selectedGate, setSelectedGate] = useState(gates[0]?.id || '');
  const [admittedHere, setAdmittedHere] = useState(0);
  useEffect(() => {
    if (!selectedGate && gates[0]) setSelectedGate(gates[0].id);
  }, [gates, selectedGate]);
  const [scanResult, setScanResult] = useState<{
    status: 'idle' | 'success' | 'error';
    ticket?: Ticket;
    reason?: string;
    message?: string;
  }>({ status: 'idle' });

  const [isScanning, setIsScanning] = useState(false);
  // Main gate = admit to the venue. Zone checkpoint = count people in and out
  // of one crowd zone, so its headcount measures itself.
  const [mode, setMode] = useState<'gate' | 'zone'>('gate');
  const crowdZones = (activeEvent?.venue?.zones || []).filter((z) => !['entry_gate', 'exit_gate', 'parking'].includes(z.zone_type));
  const [zoneId, setZoneId] = useState('');
  const [zoneDir, setZoneDir] = useState<'in' | 'out'>('in');
  const [zoneCount, setZoneCount] = useState<number | null>(null);
  const demoInside = useRef<Record<string, Set<string>>>({});
  // The camera callback is created once; read live settings through a ref.
  const settingsRef = useRef({ mode, zoneId, zoneDir, selectedGate });
  settingsRef.current = { mode, zoneId: zoneId || crowdZones[0]?.id || '', zoneDir, selectedGate };
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);

  const capacityPct = activeEvent && activeEvent.max_capacity > 0 ? Math.round((100 * activeEvent.current_attendance) / activeEvent.max_capacity) : 0;
  const buzz = (pattern: number[]) => {
    try { navigator.vibrate?.(pattern); } catch (e) {}
  };

  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        html5QrCodeRef.current.stop().catch(() => {});
      }
    };
  }, []);

  // A ref, not state: the camera callback is created once, so a state value
  // read inside it would be stale and the same ticket would be sent repeatedly.
  const busyRef = useRef(false);
  const handleScanData = async (decodedText: string) => {
    if (busyRef.current) return;
    busyRef.current = true;

    try {
      const parsed = parseQRPayload(decodedText);
      if (!parsed) {
        soundManager.playScanError();
        buzz([200, 100, 200]);
        setScanResult({ status: 'error', reason: 'Not a ticket', message: 'This code is not an Antigravity ticket.' });
        setTimeout(() => { setScanResult({ status: 'idle' }); busyRef.current = false; }, 2000);
        return;
      }

      const live = settingsRef.current;
      let res: { success: boolean; reason?: string; message: string; ticket?: Ticket; zone_count?: number };
      if (live.mode === 'zone') {
        if (useAppStore.getState().isSupabaseConnected) {
          res = await supabaseService.zonePass(parsed.tid, parsed.hash, live.zoneId, live.zoneDir);
        } else {
          // Demo: same rules as the database, kept on this device.
          const st = useAppStore.getState();
          const t = st.tickets.find((x) => x.id === parsed.tid);
          const zone = crowdZones.find((z) => z.id === live.zoneId);
          const inside = (demoInside.current[live.zoneId] ||= new Set());
          const last = st.densityReadings.find((r) => r.zone_id === live.zoneId);
          const base = last?.estimated_count ?? inside.size;
          if (!t || t.qr_code_hash !== parsed.hash) res = { success: false, reason: 'invalid_hash', message: 'Fake ticket.' };
          else if (t.status !== 'scanned') res = { success: false, reason: 'not_inside', message: 'Not checked in at the main gate.' };
          else if (live.zoneDir === 'in' && inside.has(t.id)) res = { success: false, reason: 'already_inside', message: 'Already in this zone.' };
          else {
            if (live.zoneDir === 'in') inside.add(t.id); else inside.delete(t.id);
            const people = Math.max(0, base + (live.zoneDir === 'in' ? 1 : -1));
            const d = zone ? Math.round((people / zoneArea(zone)) * 100) / 100 : 0;
            const reading: ZoneDensityReading = {
              id: `cp_${Date.now()}`, event_id: activeEvent!.id, zone_id: live.zoneId, timestamp: new Date().toISOString(),
              estimated_count: people, density_per_sqm: d, risk_level: d >= 5.5 ? 'critical' : d >= 4.5 ? 'warning' : d >= 3 ? 'elevated' : 'safe', source: 'scan_count',
            };
            useAppStore.setState((s0) => ({ densityReadings: [reading, ...s0.densityReadings] }));
            res = { success: true, reason: live.zoneDir === 'in' ? 'entered_zone' : 'left_zone', message: `${live.zoneDir === 'in' ? 'Into' : 'Out of'} ${zone?.name || 'zone'}`, ticket: t, zone_count: people };
          }
        }
        if (typeof res.zone_count === 'number') setZoneCount(res.zone_count);
        if (res.success) soundManager.playScanSuccess(); else soundManager.playScanError();
      } else {
        res = await processGateScan({
          ticketId: parsed.tid,
          gateId: live.selectedGate,
          qrHash: parsed.hash,
          staffId: currentUser.id,
          direction: 'in',
        });
      }

      if (res.success) {
        buzz([60]);
        setAdmittedHere((n) => n + 1);
        setScanResult({
          status: 'success',
          ticket: res.ticket,
          message: res.message,
        });
      } else {
        buzz([200, 100, 200]);
        setScanResult({
          status: 'error',
          ticket: res.ticket,
          reason:
            ({
              already_scanned: 'Already used',
              capacity_locked: 'Venue full: hold',
              invalid_hash: 'Fake ticket',
              forbidden: 'Not your event',
              revoked: 'Cancelled ticket',
              wrong_gate: 'Wrong venue',
              event_closed: 'Event closed',
              not_found: 'Unknown ticket',
              zone_full: 'Zone full: hold',
              already_inside: 'Already in',
              not_inside: 'Not checked in',
              wrong_zone: 'Wrong zone',
            } as Record<string, string>)[res.reason || ''] || 'Not allowed',
          message: res.message,
        });
      }
    } catch (err) {
      soundManager.playScanError();
      setScanResult({
        status: 'error',
        reason: 'Try again',
        message: 'Could not check this ticket. Check the signal and scan again.',
      });
    }

    setTimeout(() => {
      setScanResult({ status: 'idle' });
      busyRef.current = false;
    }, 2000);
  };

  const handleTestScan = (type: 'valid' | 'duplicate' | 'invalid') => {
    setIsSettingsOpen(false);
    if (type === 'valid') {
      const validTicket = tickets.find((t) => t.status === 'valid') || tickets[0] || {
        id: 'f1111111-1111-1111-1111-111111111111',
        qr_code_hash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
        device_fingerprint: 'dev_iphone15_ke_92',
        event_id: activeEvent?.id || 'e1111111-1111-1111-1111-111111111111',
        tier: 'VIP Golden Circle',
        price: 8000,
        status: 'valid' as const,
        created_at: new Date().toISOString(),
      };
      handleScanData(
        JSON.stringify({
          t: validTicket.id,
          h: validTicket.qr_code_hash,
          d: validTicket.device_fingerprint,
          e: validTicket.event_id,
        })
      );
    } else if (type === 'duplicate') {
      const scannedTicket = tickets.find((t) => t.status === 'scanned') || {
        id: 'f1111111-1111-1111-1111-111111111111',
        qr_code_hash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
        device_fingerprint: 'dev_iphone15_ke_92',
        event_id: activeEvent?.id || 'e1111111-1111-1111-1111-111111111111',
        tier: 'VIP Golden Circle',
        price: 8000,
        status: 'scanned' as const,
        created_at: new Date().toISOString(),
      };
      handleScanData(
        JSON.stringify({
          t: scannedTicket.id,
          h: scannedTicket.qr_code_hash,
          d: scannedTicket.device_fingerprint,
          e: scannedTicket.event_id,
        })
      );
    } else {
      handleScanData(
        JSON.stringify({
          t: 'fake_ticket_99',
          h: 'invalid_hash',
          d: 'fp_unknown',
          e: activeEvent?.id || 'e1111111-1111-1111-1111-111111111111',
        })
      );
    }
  };

  const startCamera = async () => {
    try {
      const qrScanner = new Html5Qrcode('qr-reader');
      html5QrCodeRef.current = qrScanner;

      await qrScanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 280, height: 280 } },
        (decodedText) => handleScanData(decodedText),
        () => {}
      );
      setIsScanning(true);
    } catch (err) {
      console.warn('Camera fallback triggered.', err);
      setIsScanning(false);
    }
  };

  return (
    <div className="min-h-screen bg-ag-black text-ag-text-primary flex justify-center p-4 font-sans">
      {/* Full-screen verdict: readable from arm's length, in sunlight, in 1 second. */}
      {scanResult.status === 'success' && (
        <div className="fixed inset-0 z-50 bg-[#1E8A57] flex flex-col items-center justify-center p-6 text-white text-center" role="status">
          <CheckCircle2 className="w-28 h-28 mb-4" aria-hidden="true" />
          <h1 className="font-bold text-6xl">{mode === 'zone' && zoneDir === 'out' ? 'Out' : 'Go in'}</h1>
          <div className="mt-3 text-2xl font-semibold">{mode === 'zone' ? scanResult.message : scanResult.ticket?.tier || 'Valid ticket'}</div>
        </div>
      )}
      {scanResult.status === 'error' && (
        <div className="fixed inset-0 z-50 bg-[#C3312E] flex flex-col items-center justify-center p-6 text-white text-center" role="alert">
          <XCircle className="w-28 h-28 mb-4" aria-hidden="true" />
          <h1 className="font-bold text-5xl">{scanResult.reason || 'Not allowed'}</h1>
          <div className="mt-3 text-lg max-w-xs">{scanResult.message}</div>
        </div>
      )}

      <div className="w-full max-w-md flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[13px] text-ag-text-secondary truncate">{activeEvent?.title || 'No event'}{mode === 'zone' ? ' · zone checkpoint' : ''}</div>
            <label htmlFor="gate" className="sr-only">Gate</label>
            <select
              hidden={mode === 'zone'}
              id="gate"
              value={selectedGate}
              onChange={(e) => setSelectedGate(e.target.value)}
              className="mt-0.5 h-11 bg-ag-surface border border-ag-border text-white text-base font-semibold rounded-lg px-3 max-w-full"
            >
              {gates.length === 0 && <option value="">No gates set up</option>}
              {gates.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isSupabaseConfigured ? (
              <AccountButton />
            ) : (
              <button type="button" onClick={() => setIsSettingsOpen(true)} aria-label="Demo test scans" className="h-11 w-11 rounded-lg border border-ag-border flex items-center justify-center text-ag-text-secondary hover:text-white">
                <Settings className="w-5 h-5" />
              </button>
            )}
          </div>
        </header>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-ag-surface border border-ag-border p-1" role="radiogroup" aria-label="Scanner mode">
          {(['gate', 'zone'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
              className={`h-10 rounded-lg text-sm font-semibold ${mode === m ? 'bg-white text-black' : 'text-ag-text-secondary'}`}>
              {m === 'gate' ? 'Main gate' : 'Zone checkpoint'}
            </button>
          ))}
        </div>

        {mode === 'zone' && (
          <div className="flex gap-2">
            <label htmlFor="cpzone" className="sr-only">Zone</label>
            <select id="cpzone" value={settingsRef.current.zoneId} onChange={(e) => { setZoneId(e.target.value); setZoneCount(null); }}
              className="flex-1 min-w-0 h-11 bg-ag-surface border border-ag-border text-white text-base font-semibold rounded-lg px-3">
              {crowdZones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-ag-surface border border-ag-border p-1" role="radiogroup" aria-label="Direction">
              {(['in', 'out'] as const).map((d) => (
                <button key={d} type="button" role="radio" aria-checked={zoneDir === d} onClick={() => setZoneDir(d)}
                  className={`h-9 px-4 rounded-md text-sm font-semibold ${zoneDir === d ? 'bg-white text-black' : 'text-ag-text-secondary'}`}>
                  {d === 'in' ? 'In' : 'Out'}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => { if (!isScanning) startCamera(); }}
          disabled={!selectedGate}
          className="relative flex-1 min-h-[420px] rounded-3xl border-2 border-dashed border-ag-border bg-ag-surface flex flex-col items-center justify-center p-6 text-center overflow-hidden disabled:opacity-50"
        >
          <div id="qr-reader" className="w-full h-full absolute inset-0 z-0" />
          {!isScanning && (
            <div className="relative z-10 flex flex-col items-center gap-4">
              <div className="w-24 h-24 rounded-3xl bg-ag-blue-dim border border-ag-blue/40 flex items-center justify-center text-ag-blue">
                <QrCode className="w-12 h-12" />
              </div>
              <div className="text-2xl font-bold">Tap to start scanning</div>
              <div className="text-ag-text-secondary">Point the camera at the ticket on the guest's phone.</div>
            </div>
          )}
        </button>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-ag-border bg-ag-surface p-4">
            <div className="text-[13px] text-ag-text-secondary">{mode === 'zone' ? 'In this zone now' : 'Let in on this phone'}</div>
            <div className="text-3xl font-bold tabular mt-0.5">{mode === 'zone' ? (zoneCount === null ? '—' : zoneCount.toLocaleString('en-KE')) : admittedHere}</div>
          </div>
          <div className="rounded-2xl border border-ag-border bg-ag-surface p-4">
            <div className="text-[13px] text-ag-text-secondary">Venue full</div>
            <div className={`text-3xl font-bold tabular mt-0.5 ${capacityPct >= 98 ? 'text-ag-red' : capacityPct >= 90 ? 'text-ag-yellow' : ''}`}>{capacityPct}%</div>
          </div>
        </div>
      </div>

      {/* Settings & Test Tools Modal */}
      <Modal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title="Demo test scans"
      >
        <div className="space-y-4 font-sans text-sm">
          <div>
            <label className="block text-xs font-semibold text-ag-text-secondary mb-1">
              Active Checkpoint
            </label>
            <select
              value={selectedGate}
              onChange={(e) => setSelectedGate(e.target.value)}
              className="w-full bg-ag-black border border-ag-border rounded-lg p-2.5 text-white text-xs"
            >
              {gates.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 border-t border-ag-border space-y-2">
            <div className="text-xs font-semibold text-ag-text-muted uppercase">Simulation Test Scans</div>
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleTestScan('valid')}
                className="bg-ag-green text-black font-bold h-10"
              >
                Test Valid
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleTestScan('duplicate')}
                className="text-ag-yellow border-ag-yellow/40 h-10"
              >
                Duplicate
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleTestScan('invalid')}
                className="h-10"
              >
                Fake QR
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
