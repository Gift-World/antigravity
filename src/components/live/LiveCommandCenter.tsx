// src/components/live/LiveCommandCenter.tsx
// The live control room. First principles: an operator at 11pm needs one
// answer in two seconds ("is anyone at risk, where, how soon, what do I do?"),
// then the next action, then everything else. Colour only ever means state.
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Maximize, Minimize, Volume2, VolumeX, Megaphone, Check, Undo2, DoorOpen } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { useSimulationEngine } from '@/lib/simulation';
import { buildSituation, planExit, shortName, zoneArea, type ActionItem, type ActionChoice, type Level, type ExitWave } from '@/lib/situation';
import { VenuePlan } from '@/components/live/VenuePlan';
import { Button } from '@/components/ui/Button';

const BANNER: Record<Level, { bg: string; border: string; dot: string; sub: string }> = {
  act: { bg: '#2A1414', border: '#6B2A2A', dot: '#F0524F', sub: '#F4B7B5' },
  watch: { bg: '#241C0E', border: '#5C4518', dot: '#F2A93B', sub: '#E9CE9A' },
  calm: { bg: '#12151A', border: '#232932', dot: '#3FB27F', sub: '#A3ACB7' },
};
const TAG: Record<Level, { text: string; color: string; border: string }> = {
  act: { text: 'Act now', color: '#F4B7B5', border: '#6B2A2A' },
  watch: { text: 'Watch', color: '#E9CE9A', border: '#232932' },
  calm: { text: 'Calm', color: '#A3ACB7', border: '#232932' },
};

function useNow(intervalMs: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

const Spark: React.FC<{ values: number[]; warn: number; crit: number }> = ({ values, warn, crit }) => (
  <div className="flex items-end gap-1 h-11" aria-hidden="true">
    {values.map((v, i) => (
      <div
        key={i}
        className="flex-1 rounded-sm"
        style={{
          height: `${Math.max(3, Math.round((Math.min(v, crit * 1.1) / (crit * 1.1)) * 44))}px`,
          background: v >= warn ? '#F0524F' : v >= warn * 0.67 ? '#F2A93B' : '#2A3039',
        }}
      />
    ))}
  </div>
);

export const LiveCommandCenter: React.FC = () => {
  useSimulationEngine();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const {
    events,
    activeEventId,
    setActiveEventId,
    densityReadings,
    incidents,
    commandDecisions,
    scansPerMinuteByGate,
    currentUser,
    isAudioMuted,
    toggleAudioMute,
    updateEventStatus,
    createCommandDecision,
    triggerAlert,
    updateIncidentStatus,
  } = useAppStore();

  const now = useNow(5000);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'security' | 'attendees_all'>('security');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [undone, setUndone] = useState<Record<string, boolean>>({});
  const [exitOpen, setExitOpen] = useState(false);

  const event = events.find((e) => e.id === (id || activeEventId)) || events.find((e) => e.status === 'live') || events[0];

  useEffect(() => {
    if (id && id !== activeEventId) setActiveEventId(id);
  }, [id, activeEventId, setActiveEventId]);

  const decisions = useMemo(() => commandDecisions.filter((d) => !undone[d.id]), [commandDecisions, undone]);
  const situation = useMemo(
    () => buildSituation({ event, readings: densityReadings, incidents, decisions, gateRates: scansPerMinuteByGate, now }),
    [event, densityReadings, incidents, decisions, scansPerMinuteByGate, now]
  );

  if (!event) {
    return (
      <div className="min-h-screen bg-ag-black text-ag-text-primary flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-semibold">No event to run yet</h1>
        <p className="text-ag-text-secondary max-w-sm">Create an event and add its venue zones. The control room opens here when doors open.</p>
        <Button onClick={() => navigate('/dashboard/events/create')}>Create an event</Button>
      </div>
    );
  }

  const warn = event.safety_config?.density_warning ?? 4.5;
  const crit = event.safety_config?.density_critical ?? 5.5;
  const banner = BANNER[situation.level];
  const arriving = Object.values(scansPerMinuteByGate).reduce((a, r) => a + (r?.in || 0), 0);
  const openIncidents = incidents.filter((i) => i.event_id === event.id && i.status !== 'resolved').length;
  const crowdZones = situation.zones.filter((z) => !['entry_gate', 'exit_gate', 'parking', 'medical_post'].includes(z.zone.zone_type));
  const counted = crowdZones.filter((z) => z.staleMinutes !== null && z.staleMinutes < 15).length;
  const active = situation.items.filter((i) => !i.handled);
  const handled = situation.items.filter((i) => i.handled);
  const selected = situation.zones.find((z) => z.zone.id === selectedZone) || situation.zones.find((z) => z.level !== 'calm') || situation.zones[0];
  const gateLevels = Object.fromEntries(active.filter((i) => i.kind === 'gate').map((i) => [i.id.replace('gate:', ''), 'watch' as Level]));
  const clock = new Date(now).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', hour12: false });
  const ownerName = currentUser?.full_name || 'Control room';

  const act = (item: ActionItem, choice: ActionChoice) => {
    if (choice.id === 'acknowledge' && item.incidentId) return updateIncidentStatus(item.incidentId, 'responding');
    if (choice.id === 'resolve' && item.incidentId) return updateIncidentStatus(item.incidentId, 'resolved');
    createCommandDecision({
      event_id: event.id,
      title: choice.label,
      directive: item.title,
      owner_name: ownerName,
      audience: item.area,
      priority: item.level === 'act' ? 'critical' : 'important',
      status: 'issued',
      issued_by: currentUser?.id || null,
    });
    // Stewards receive it as a task on their phones.
    triggerAlert({
      event_id: event.id,
      alert_type: 'gate_directive',
      zone_id: item.zoneId || null,
      message: `${choice.label} · ${item.area}`,
      severity: 'warning',
      target_audience: 'security',
      auto_generated: false,
      acknowledged_by: null,
      acknowledged_at: null,
    });
  };

  const undo = (item: ActionItem) => {
    const d = commandDecisions.find((x) => x.audience === item.area && x.title === item.handled?.label && !undone[x.id]);
    if (d) setUndone((u) => ({ ...u, [d.id]: true }));
  };

  const sendMessage = () => {
    const text = message.trim();
    if (!text) return;
    triggerAlert({
      event_id: event.id,
      alert_type: 'custom',
      zone_id: null,
      message: text.slice(0, 500),
      severity: 'info',
      target_audience: audience,
      auto_generated: false,
      acknowledged_by: null,
      acknowledged_at: null,
    });
    setLastSent(audience === 'security' ? 'Sent to all staff' : 'Sent to everyone inside');
    setMessage('');
    setComposerOpen(false);
    setTimeout(() => setLastSent(null), 4000);
  };

  const exitPlan = planExit(event, situation.zones);
  const waveSent = (n: number) => commandDecisions.find((d) => d.event_id === event.id && d.audience === 'Exit plan' && d.title === `Exit wave ${n}`);
  const sendWave = (w: ExitWave) => {
    createCommandDecision({
      event_id: event.id, title: `Exit wave ${w.number}`,
      directive: w.zones.map((z) => `${shortName(z.zone.name)} via ${shortName(z.exit.name)}`).join(', '),
      owner_name: ownerName, audience: 'Exit plan', priority: 'important', status: 'issued', issued_by: currentUser?.id || null,
    });
    for (const z of w.zones) {
      triggerAlert({
        event_id: event.id, alert_type: 'gate_directive', zone_id: z.zone.id,
        message: `${shortName(z.zone.name)}: please start leaving now through ${shortName(z.exit.name)}. Walk, keep left, take your time.`,
        severity: 'info', target_audience: 'attendees_zone', auto_generated: false, acknowledged_by: null, acknowledged_at: null,
      });
      triggerAlert({
        event_id: event.id, alert_type: 'gate_directive', zone_id: z.zone.id,
        message: `Exit wave ${w.number}: release ${shortName(z.zone.name)} towards ${shortName(z.exit.name)}. Hold other zones.`,
        severity: 'warning', target_audience: 'security', auto_generated: false, acknowledged_by: null, acknowledged_at: null,
      });
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div className="min-h-screen bg-ag-black text-ag-text-primary font-sans text-sm">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => navigate('/dashboard')} aria-label="Back to dashboard" className="h-10 w-10 rounded-lg border border-ag-border flex items-center justify-center hover:bg-ag-surface-hover">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="font-semibold text-[15px] truncate">{event.title}</div>
              <div className="text-ag-text-secondary text-[13px] truncate">
                {event.venue?.name} · {event.status === 'live' ? `Live · ${clock}` : event.status}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {lastSent && <span className="text-[13px] text-ag-text-secondary flex items-center gap-1"><Check className="w-4 h-4" />{lastSent}</span>}
            <Button variant="outline" size="sm" leftIcon={<Megaphone className="w-4 h-4" />} onClick={() => setComposerOpen((v) => !v)}>
              Message
            </Button>
            <Button variant="outline" size="sm" leftIcon={<DoorOpen className="w-4 h-4" />} onClick={() => setExitOpen((v) => !v)}>
              Exit plan
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleAudioMute} aria-label={isAudioMuted ? 'Turn sound on' : 'Mute sound'}>
              {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleFullscreen} aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}>
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </Button>
            {event.status === 'live' && (
              <Button variant="danger" size="sm" onClick={() => setConfirmEnd(true)}>
                End event…
              </Button>
            )}
          </div>
        </header>

        {confirmEnd && (
          <div className="rounded-xl border border-ag-border bg-ag-surface p-4 flex flex-wrap items-center justify-between gap-3" role="alertdialog" aria-label="Confirm ending the event">
            <div>
              <div className="font-semibold">End {event.title} for everyone?</div>
              <div className="text-ag-text-secondary text-[13px]">Gates stop admitting and the live view closes for all staff.</div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmEnd(false)}>Keep running</Button>
              <Button variant="danger" size="sm" onClick={() => { updateEventStatus(event.id, 'ended'); setConfirmEnd(false); }}>End event</Button>
            </div>
          </div>
        )}

        {exitOpen && (
          <section className="rounded-2xl border border-ag-border bg-ag-surface p-4 flex flex-col gap-3" aria-label="Exit plan">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold text-base">Exit plan: {exitPlan.length} waves, about 5 minutes apart</h2>
              <span className="text-[13px] text-ag-text-secondary">One exit per zone so streams never cross. Stage front leaves last.</span>
            </div>
            {exitPlan.length === 0 && <div className="text-ag-text-secondary">Add exits and counted zones to this venue to get a plan.</div>}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {exitPlan.map((w) => {
                const sent = waveSent(w.number);
                const prevSent = w.number === 1 || !!waveSent(w.number - 1);
                return (
                  <div key={w.number} className="rounded-xl border border-ag-border bg-ag-black p-4 flex flex-col gap-3">
                    <div className="flex justify-between text-[13px]">
                      <span className="font-semibold">Wave {w.number}</span>
                      <span className="text-ag-text-secondary tabular">{w.people.toLocaleString('en-KE')} people</span>
                    </div>
                    <ul className="flex flex-col gap-1.5">
                      {w.zones.map((z) => (
                        <li key={z.zone.id} className="flex justify-between gap-2">
                          <span className="truncate">{shortName(z.zone.name)}</span>
                          <span className="text-ag-text-secondary shrink-0">→ {shortName(z.exit.name)}</span>
                        </li>
                      ))}
                    </ul>
                    {sent ? (
                      <div className="text-[13px] text-ag-text-secondary flex items-center gap-1"><Check className="w-4 h-4" />Sent {new Date(sent.created_at).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', hour12: false })}</div>
                    ) : (
                      <Button size="sm" onClick={() => sendWave(w)} disabled={!prevSent}>
                        {prevSent ? `Send wave ${w.number}` : `After wave ${w.number - 1}`}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {composerOpen && (
          <div className="rounded-xl border border-ag-border bg-ag-surface p-4 flex flex-col gap-3">
            <label htmlFor="broadcast" className="font-semibold">Message</label>
            <textarea
              id="broadcast"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="e.g. Gate C express lane is open. Send arrivals there."
              className="w-full rounded-lg bg-ag-black border border-ag-border p-3 text-[15px] outline-none focus:border-ag-blue"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1" role="radiogroup" aria-label="Who receives it">
                {(['security', 'attendees_all'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={audience === a}
                    onClick={() => setAudience(a)}
                    className={`h-9 px-3 rounded-lg text-[13px] border ${audience === a ? 'border-ag-blue text-white bg-ag-blue-dim' : 'border-ag-border text-ag-text-secondary'}`}
                  >
                    {a === 'security' ? 'All staff' : 'Everyone inside'}
                  </button>
                ))}
              </div>
              <Button size="sm" onClick={sendMessage} disabled={!message.trim()}>Send</Button>
            </div>
          </div>
        )}

        <section aria-live="polite" className="rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3 border" style={{ background: banner.bg, borderColor: banner.border }}>
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ background: banner.dot }} aria-hidden="true" />
            <h1 className="text-xl sm:text-[22px] font-semibold tracking-tight">{situation.headline}</h1>
          </div>
          <div className="text-[14px]" style={{ color: banner.sub }}>{situation.sub}</div>
        </section>

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Key numbers">
          {[
            { label: 'Inside', value: situation.inside.toLocaleString('en-KE'), unit: `/ ${event.max_capacity.toLocaleString('en-KE')} · ${situation.capacityPct}%` },
            { label: 'Arriving', value: String(Math.round(arriving)), unit: 'per min' },
            { label: 'Open incidents', value: String(openIncidents), unit: '' },
            { label: 'Zones counted', value: `${counted}/${crowdZones.length}`, unit: 'in last 15 min' },
          ].map((m) => (
            <div key={m.label} className="rounded-xl border border-ag-border bg-ag-surface px-4 py-3">
              <div className="text-ag-text-secondary text-[13px]">{m.label}</div>
              <div className="mt-1 text-[26px] font-semibold tabular">
                {m.value} <span className="text-[14px] font-medium text-ag-text-secondary">{m.unit}</span>
              </div>
            </div>
          ))}
        </section>

        <div className="flex flex-wrap gap-4 items-start">
          <section className="flex-[999_1_620px] min-w-0 rounded-2xl border border-ag-border bg-ag-surface p-4 flex flex-col gap-3" aria-label="Venue now">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Venue now</h2>
              <div className="flex gap-4 text-[13px] text-ag-text-secondary">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#2A3039]" />Calm</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-ag-yellow" />Watch</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-ag-red" />Act ≥{warn}/m²</span>
              </div>
            </div>
            <VenuePlan zones={situation.zones} gateRates={scansPerMinuteByGate} selectedId={selected?.zone.id || null} onSelect={setSelectedZone} gateLevels={gateLevels} />
            {selected && (
              <div className="border-t border-ag-border pt-3 flex flex-wrap gap-x-8 gap-y-3 items-end">
                <div className="min-w-[160px]">
                  <div className="text-ag-text-secondary text-[13px]">Selected</div>
                  <div className="font-semibold text-base">{selected.zone.name}</div>
                </div>
                {selected.density !== null ? (
                  <>
                    <div><div className="text-ag-text-secondary text-[13px]">Density</div><div className="font-semibold text-base tabular">{selected.density.toFixed(1)} people/m²</div></div>
                    <div><div className="text-ag-text-secondary text-[13px]">People</div><div className="font-semibold text-base tabular">{selected.people?.toLocaleString('en-KE') ?? '—'}</div></div>
                    <div><div className="text-ag-text-secondary text-[13px]">Trend</div><div className="font-semibold text-base">{selected.trendPerMin > 0.005 ? `+${(selected.trendPerMin * 5).toFixed(1)} per 5 min` : selected.trendPerMin < -0.005 ? 'Easing' : 'Steady'}</div></div>
                    <div><div className="text-ag-text-secondary text-[13px]">Last count</div><div className="font-semibold text-base">{selected.staleMinutes === null ? '—' : selected.staleMinutes <= 0 ? 'Just now' : `${selected.staleMinutes} min ago`}</div></div>
                    <div><div className="text-ag-text-secondary text-[13px]">Safe limit</div><div className="font-semibold text-base tabular">{Math.round(warn * zoneArea(selected.zone)).toLocaleString('en-KE')} people</div></div>
                  </>
                ) : (
                  <div className="text-ag-text-secondary">{selected.zone.zone_type.includes('gate') ? `${Math.round(scansPerMinuteByGate[selected.zone.id]?.in || 0)} arrivals per minute` : 'No count yet. Ask a steward to count this zone.'}</div>
                )}
              </div>
            )}
          </section>

          <section className="flex-[1_1_380px] min-w-0 flex flex-col gap-3" aria-label="Do next">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">Do next</h2>
              <span className="text-ag-text-secondary text-[13px]">Ranked by time to harm</span>
            </div>

            {active.length === 0 && (
              <div className="rounded-2xl border border-ag-border bg-ag-surface p-5">
                <div className="font-semibold text-base">Nothing to do.</div>
                <div className="text-ag-text-secondary mt-1">Every counted zone is calm and gates are balanced. Keep stewards counting every 5 minutes.</div>
              </div>
            )}

            {active.map((item) => {
              const tag = TAG[item.level];
              const zs = situation.zones.find((z) => z.zone.id === item.zoneId);
              const mtc = zs?.minutesToCritical;
              return (
                <article key={item.id} className="rounded-2xl bg-ag-surface p-4 flex flex-col gap-3 border" style={{ borderColor: tag.border }}>
                  <div className="flex justify-between gap-2 text-[13px] font-semibold">
                    <span style={{ color: tag.color }}>{tag.text} · {item.area}</span>
                    <span className="text-ag-text-secondary tabular font-medium">
                      {item.kind === 'density' && mtc !== null && mtc !== undefined && mtc <= 30 ? (mtc <= 0 ? 'Over limit' : `~${Math.max(1, Math.round(mtc))} min to critical`) : item.when || ''}
                    </span>
                  </div>
                  <h3 className="text-[16px] font-semibold leading-snug">{item.title}</h3>
                  {item.detail && <p className="text-ag-text-secondary leading-relaxed">{item.detail}</p>}
                  {item.kind === 'density' && zs && zs.history.length > 2 && <Spark values={zs.history} warn={warn} crit={crit} />}
                  <div className="flex flex-col gap-2">
                    {item.choices.filter((c) => c.primary).map((c) => (
                      <Button key={c.id} size="md" className="w-full" onClick={() => act(item, c)}>{c.label}</Button>
                    ))}
                    {item.choices.some((c) => !c.primary) && (
                      <div className="flex gap-2">
                        {item.choices.filter((c) => !c.primary).map((c) => (
                          <Button key={c.id} variant="outline" size="sm" className="flex-1" onClick={() => act(item, c)}>{c.label}</Button>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}

            {handled.length > 0 && (
              <div className="flex flex-col gap-2">
                <h2 className="text-[13px] text-ag-text-secondary font-semibold mt-1">Done, watching</h2>
                {handled.map((item) => (
                  <div key={item.id} className="rounded-xl border border-ag-border bg-ag-surface px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] text-ag-text-secondary">{item.handled?.at} · {item.area}</div>
                      <div className="font-medium">{item.handled?.label}. {item.title}</div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {item.incidentId && (
                        <Button variant="ghost" size="sm" onClick={() => updateIncidentStatus(item.incidentId!, 'resolved')}>Close report</Button>
                      )}
                      <Button variant="ghost" size="sm" leftIcon={<Undo2 className="w-3.5 h-3.5" />} onClick={() => undo(item)}>Undo</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
