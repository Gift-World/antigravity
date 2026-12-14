// src/routes/dashboard/money/MoneyPage.tsx
// Money for one event, the way a banking app shows it: one big number
// (what's left after costs), then where it came from, what is owed, staff pay
// and payouts. Every row has one obvious action.
import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, ArrowDownLeft, ArrowUpRight, Clock, Users, Lock, Check } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { supabaseService } from '@/lib/supabaseService';
import { formatCurrencyKES } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { StaffShift, Payout, EventPayment } from '@/types/database';

const hoursOf = (s: StaffShift, now: number) =>
  Math.max(0, ((s.ended_at ? new Date(s.ended_at).getTime() : now) - new Date(s.started_at).getTime()) / 3600000);

export const MoneyPage: React.FC = () => {
  const {
    events, activeEventId, tickets, transactions, eventBudgetLines, eventPayments, users, currentUser,
    isSupabaseConnected, updateEventPayment,
  } = useAppStore();
  const [eventId, setEventId] = useState(activeEventId || events[0]?.id || '');
  const event = events.find((e) => e.id === eventId) || events[0];
  const [shifts, setShifts] = useState<StaffShift[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [withdraw, setWithdraw] = useState('');
  const now = Date.now();

  // Load staff shifts and payouts (live), or build a believable demo set.
  useEffect(() => {
    if (!event) return;
    if (isSupabaseConnected) {
      supabaseService.fetchShifts(event.id).then(setShifts);
      supabaseService.fetchPayouts(event.id).then(setPayouts);
    } else {
      const staff = users.filter((u) => ['security', 'medical'].includes(u.role));
      setShifts(
        staff.map((u, i) => ({
          id: `demo_shift_${u.id}`, event_id: event.id, user_id: u.id,
          started_at: new Date(now - (6 + i) * 3600000).toISOString(),
          ended_at: i === 0 ? null : new Date(now - 600000).toISOString(),
          rate_per_hour: u.role === 'medical' ? 600 : 250, status: i === 0 ? 'open' : 'closed', created_at: new Date().toISOString(),
        }))
      );
      setPayouts([]);
    }
  }, [event?.id, isSupabaseConnected]); // eslint-disable-line react-hooks/exhaustive-deps

  const flash = (t: string) => { setNotice(t); setError(null); setTimeout(() => setNotice(null), 4000); };
  const fail = (t: string) => { setError(t); setNotice(null); };

  const money = useMemo(() => {
    if (!event) return null;
    // Live: every paid ticket in the database. Demo: the demo only holds a
    // sample of tickets, so use the tier totals instead.
    const byTier = new Map<string, { count: number; total: number }>();
    if (isSupabaseConnected) {
      for (const t of tickets.filter((x) => x.event_id === event.id && ['valid', 'scanned'].includes(x.status))) {
        const row = byTier.get(t.tier) || { count: 0, total: 0 };
        row.count += 1; row.total += Number(t.price || 0);
        byTier.set(t.tier, row);
      }
    } else {
      for (const tier of event.ticket_tiers || []) byTier.set(tier.name, { count: tier.sold, total: tier.sold * tier.price });
    }
    const ticketIn = [...byTier.values()].reduce((s, r) => s + r.total, 0);
    const barIn = transactions.filter((t) => t.event_id === event.id && t.transaction_type === 'purchase').reduce((s, t) => s + Number(t.amount), 0);
    const budget = eventBudgetLines.filter((b) => b.event_id === event.id);
    const committed = budget.reduce((s, b) => s + Number(b.committed_amount), 0);
    const spent = budget.reduce((s, b) => s + Number(b.paid_amount), 0);
    const payments = eventPayments.filter((p) => p.event_id === event.id);
    const owed = payments.filter((p) => p.status !== 'paid').reduce((s, p) => s + Number(p.amount), 0);
    const staffOwed = shifts.filter((s) => s.status !== 'paid').reduce((sum, s) => sum + hoursOf(s, now) * Number(s.rate_per_hour), 0);
    const paidOut = payouts.filter((p) => p.status !== 'cancelled').reduce((s, p) => s + Number(p.amount), 0);
    const totalIn = ticketIn + barIn;
    const left = totalIn - Math.max(committed, spent) - staffOwed;
    return { ticketIn, byTier: [...byTier.entries()], barIn, committed, spent, owed, staffOwed, paidOut, totalIn, left, payments };
  }, [event, tickets, transactions, eventBudgetLines, eventPayments, shifts, payouts, now, isSupabaseConnected]);

  const staffRows = useStaffRows(shifts, users, now);

  if (!event || !money) {
    return <div className="text-ag-text-secondary">Create an event to see its money.</div>;
  }

  const payeeFor = (p: EventPayment) => p.payee_name;
  const paySupplier = async (p: EventPayment) => {
    try {
      if (isSupabaseConnected) {
        const out = await supabaseService.requestPayout({ event_id: event.id, kind: 'supplier', payee_name: payeeFor(p), phone: null, amount: Number(p.amount), reference_id: p.id, requested_by: currentUser.id });
        setPayouts((x) => [out, ...x]);
      } else {
        setPayouts((x) => [{ id: `demo_po_${Date.now()}`, event_id: event.id, kind: 'supplier', payee_name: payeeFor(p), amount: Number(p.amount), reference_id: p.id, status: 'requested', created_at: new Date().toISOString() }, ...x]);
      }
      updateEventPayment(p.id, { status: 'paid', paid_at: new Date().toISOString() });
      flash(`${formatCurrencyKES(Number(p.amount))} to ${p.payee_name} requested.`);
    } catch (e: any) { fail(e.message || 'Could not request the payment.'); }
  };

  const payStaff = async () => {
    try {
      if (isSupabaseConnected) {
        const n = await supabaseService.requestStaffPay(event.id);
        setShifts(await supabaseService.fetchShifts(event.id));
        setPayouts(await supabaseService.fetchPayouts(event.id));
        flash(n ? `Pay requested for ${n} ${n === 1 ? 'person' : 'people'}.` : 'Nobody to pay yet. Shifts must be ended and have a rate.');
      } else {
        const closed = shifts.filter((s) => s.status === 'closed' && s.rate_per_hour > 0);
        const newPayouts: Payout[] = staffRows.filter((r) => r.closedAmount > 0).map((r) => ({
          id: `demo_po_${r.userId}`, event_id: event.id, kind: 'staff', payee_name: r.name, amount: Math.round(r.closedAmount), status: 'requested', created_at: new Date().toISOString(),
        }));
        setShifts((x) => x.map((s) => (closed.includes(s) ? { ...s, status: 'paid' } : s)));
        setPayouts((x) => [...newPayouts, ...x]);
        flash(newPayouts.length ? `Pay requested for ${newPayouts.length} ${newPayouts.length === 1 ? "person" : "people"}.` : 'Nobody to pay yet. Shifts must be ended first.');
      }
    } catch (e: any) { fail(e.message || 'Could not request staff pay.'); }
  };

  const setRate = async (userId: string, rate: number) => {
    setShifts((x) => x.map((s) => (s.user_id === userId && s.status !== 'paid' ? { ...s, rate_per_hour: rate } : s)));
    if (isSupabaseConnected) {
      try { await supabaseService.setShiftRate(event.id, userId, rate); } catch (e: any) { fail(e.message); }
    }
  };

  const requestWithdraw = async () => {
    const amount = Math.round(Number(withdraw.replace(/[^\d.]/g, '')));
    if (!amount || amount <= 0) return fail('Enter an amount in KES.');
    if (amount > Math.max(0, money.left)) return fail(`You can withdraw up to ${formatCurrencyKES(Math.max(0, Math.round(money.left)))} after costs.`);
    try {
      if (isSupabaseConnected) {
        const out = await supabaseService.requestPayout({ event_id: event.id, kind: 'organiser', payee_name: currentUser.full_name, phone: currentUser.phone || null, amount, reference_id: null, requested_by: currentUser.id });
        setPayouts((x) => [out, ...x]);
      } else {
        setPayouts((x) => [{ id: `demo_po_w_${Date.now()}`, event_id: event.id, kind: 'organiser', payee_name: currentUser.full_name, amount, status: 'requested', created_at: new Date().toISOString() }, ...x]);
      }
      setWithdraw('');
      flash(`${formatCurrencyKES(amount)} withdrawal requested.`);
    } catch (e: any) { fail(e.message || 'Could not request the withdrawal.'); }
  };

  const unpaid = money.payments.filter((p) => p.status !== 'paid');

  return (
    <div className="mx-auto max-w-6xl flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Money</h1>
          <p className="text-ag-text-secondary text-sm">What came in, what you owe, and what is yours.</p>
        </div>
        <label className="text-[13px] text-ag-text-secondary">
          Event
          <select value={event.id} onChange={(e) => setEventId(e.target.value)} className="mt-1 block h-10 rounded-lg border border-ag-border bg-ag-black px-3 text-sm text-white">
            {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
        </label>
      </div>

      {notice && <div className="rounded-xl border border-ag-border bg-ag-surface px-4 py-3 text-sm flex items-center gap-2" role="status"><Check className="w-4 h-4" />{notice}</div>}
      {error && <div className="rounded-xl border border-ag-red/40 bg-ag-red-dim px-4 py-3 text-sm" role="alert">{error}</div>}

      {/* The one number */}
      <section className="rounded-2xl border border-ag-border bg-ag-surface p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <div className="text-ag-text-secondary text-sm flex items-center gap-2"><Wallet className="w-4 h-4" />Left after costs</div>
          <div className="text-5xl font-semibold tabular mt-2">
            {money.left < 0 ? `−${formatCurrencyKES(Math.round(-money.left))}` : formatCurrencyKES(Math.round(money.left))}
          </div>
          {money.left < 0 && <div className="text-ag-yellow text-sm mt-1">Costs are ahead of sales so far.</div>}
          <div className="text-ag-text-secondary text-sm mt-2">
            {formatCurrencyKES(Math.round(money.totalIn))} in · {formatCurrencyKES(Math.round(Math.max(money.committed, money.spent)))} costs · {formatCurrencyKES(Math.round(money.staffOwed))} staff
          </div>
        </div>
        <div className="flex gap-2 items-end">
          <label className="flex flex-col text-[13px] text-ag-text-secondary">
            Withdraw to M-Pesa
            <input value={withdraw} onChange={(e) => setWithdraw(e.target.value)} inputMode="numeric" placeholder="KES amount"
              className="mt-1 h-11 w-40 rounded-lg border border-ag-border bg-ag-black px-3 text-white text-base tabular outline-none focus:border-ag-blue" />
          </label>
          <Button onClick={requestWithdraw}>Withdraw</Button>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { icon: ArrowDownLeft, label: 'Money in', value: money.totalIn, sub: `Tickets ${formatCurrencyKES(money.ticketIn)} · Bar ${formatCurrencyKES(money.barIn)}` },
          { icon: Clock, label: 'Still to pay', value: money.owed + money.staffOwed, sub: `Suppliers ${formatCurrencyKES(money.owed)} · Staff ${formatCurrencyKES(Math.round(money.staffOwed))}` },
          { icon: ArrowUpRight, label: 'Paid out', value: money.paidOut, sub: `${payouts.length} payout${payouts.length === 1 ? '' : 's'} requested` },
        ].map((t) => (
          <div key={t.label} className="rounded-xl border border-ag-border bg-ag-surface p-4">
            <div className="text-ag-text-secondary text-[13px] flex items-center gap-2"><t.icon className="w-4 h-4" />{t.label}</div>
            <div className="text-2xl font-semibold tabular mt-1">{formatCurrencyKES(Math.round(t.value))}</div>
            <div className="text-ag-text-secondary text-xs mt-1">{t.sub}</div>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Suppliers */}
        <section className="rounded-2xl border border-ag-border bg-ag-surface p-4 flex flex-col gap-3">
          <h2 className="font-semibold">Suppliers to pay</h2>
          <p className="text-ag-text-secondary text-[13px]">Hold a payment until the supplier has delivered. Release it when they have.</p>
          {unpaid.length === 0 && <div className="text-ag-text-secondary text-sm">Nothing owed to suppliers.</div>}
          {unpaid.map((p) => (
            <div key={p.id} className="rounded-xl border border-ag-border bg-ag-black px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium truncate">{p.payee_name}</div>
                <div className="text-ag-text-secondary text-xs">{p.description}{p.due_at ? ` · due ${new Date(p.due_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}` : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="tabular font-semibold">{formatCurrencyKES(Number(p.amount))}</span>
                {p.status === 'held' ? (
                  <>
                    <span className="text-xs text-ag-text-secondary flex items-center gap-1"><Lock className="w-3.5 h-3.5" />Held</span>
                    <Button size="sm" variant="outline" onClick={() => updateEventPayment(p.id, { status: 'due' })}>Release</Button>
                  </>
                ) : (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => updateEventPayment(p.id, { status: 'held' })}>Hold</Button>
                    <Button size="sm" onClick={() => paySupplier(p)}>Pay</Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </section>

        {/* Staff */}
        <section className="rounded-2xl border border-ag-border bg-ag-surface p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold flex items-center gap-2"><Users className="w-4 h-4" />Staff pay</h2>
            <Button size="sm" onClick={payStaff}>Pay all ended shifts</Button>
          </div>
          <p className="text-ag-text-secondary text-[13px]">Hours come from clock in and out on the steward app. Set the hourly rate once.</p>
          {staffRows.length === 0 && <div className="text-ag-text-secondary text-sm">No shifts yet. Staff clock in from the steward app.</div>}
          {staffRows.map((r) => (
            <div key={r.userId} className="rounded-xl border border-ag-border bg-ag-black px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium truncate">{r.name}</div>
                <div className="text-ag-text-secondary text-xs">{r.hours.toFixed(1)} h · {r.status}</div>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-ag-text-secondary flex items-center gap-1">
                  KES/h
                  <input type="number" min={0} defaultValue={r.rate} onBlur={(e) => setRate(r.userId, Math.max(0, Number(e.target.value) || 0))}
                    className="w-20 h-9 rounded-lg border border-ag-border bg-ag-surface px-2 text-white tabular" disabled={r.status === 'Paid'} />
                </label>
                <span className="tabular font-semibold w-28 text-right">{formatCurrencyKES(Math.round(r.amount))}</span>
              </div>
            </div>
          ))}
        </section>
      </div>

      {/* Ticket sales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className="rounded-2xl border border-ag-border bg-ag-surface p-4 flex flex-col gap-3">
          <h2 className="font-semibold">Ticket sales</h2>
          {money.byTier.length === 0 && <div className="text-ag-text-secondary text-sm">No tickets sold yet.</div>}
          {money.byTier.map(([tier, row]) => (
            <div key={tier} className="flex justify-between text-sm">
              <span>{tier} <span className="text-ag-text-secondary">× {row.count.toLocaleString('en-KE')}</span></span>
              <span className="tabular">{formatCurrencyKES(row.total)}</span>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-ag-border bg-ag-surface p-4 flex flex-col gap-3">
          <h2 className="font-semibold">Payouts</h2>
          <p className="text-ag-text-secondary text-[13px]">Requests are sent through M-Pesa once your Safaricom B2C keys are connected.</p>
          {payouts.length === 0 && <div className="text-ag-text-secondary text-sm">No payouts yet.</div>}
          {payouts.map((p) => (
            <div key={p.id} className="flex justify-between gap-2 text-sm">
              <span className="truncate">{p.payee_name} <span className="text-ag-text-secondary">· {p.kind}</span></span>
              <span className="tabular shrink-0">{formatCurrencyKES(Number(p.amount))} <span className="text-ag-text-secondary">· {p.status}</span></span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};

function useStaffRows(shifts: StaffShift[], users: { id: string; full_name: string }[], now: number) {
  return useMemo(() => {
    const rows = new Map<string, { userId: string; name: string; hours: number; rate: number; amount: number; closedAmount: number; open: boolean; paid: boolean }>();
    for (const s of shifts) {
      const u = users.find((x) => x.id === s.user_id);
      const r = rows.get(s.user_id) || { userId: s.user_id, name: u?.full_name || 'Staff member', hours: 0, rate: Number(s.rate_per_hour), amount: 0, closedAmount: 0, open: false, paid: true };
      const h = hoursOf(s, now);
      r.hours += h;
      r.rate = Number(s.rate_per_hour);
      if (s.status !== 'paid') { r.amount += h * Number(s.rate_per_hour); r.paid = false; }
      if (s.status === 'closed') r.closedAmount += h * Number(s.rate_per_hour);
      if (s.status === 'open') r.open = true;
      rows.set(s.user_id, r);
    }
    return [...rows.values()].map((r) => ({ ...r, status: r.open ? 'On shift' : r.paid ? 'Paid' : 'Shift ended' }));
  }, [shifts, users, now]);
}
