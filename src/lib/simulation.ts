// src/lib/simulation.ts
// Demo-mode simulation, plus live gate-flow polling when a database is connected

import { useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { supabaseService } from '@/lib/supabaseService';

export function useSimulationEngine() {
  const isSimulationActive = useAppStore((state) => state.isSimulationActive);
  const runSimulationTick = useAppStore((state) => state.runSimulationTick);
  const isSupabaseConnected = useAppStore((state) => state.isSupabaseConnected);
  const isAuthenticated = useAppStore((state) => state.isAuthenticated);
  const activeEventId = useAppStore((state) => state.activeEventId);

  // Live mode: poll real gate throughput (scans per minute) every 15 seconds.
  useEffect(() => {
    if (!isSupabaseConnected || !isAuthenticated || !activeEventId) return;
    let cancelled = false;
    const refresh = async () => {
      const flow = await supabaseService.fetchGateFlow(activeEventId, 5);
      if (!cancelled) useAppStore.setState({ scansPerMinuteByGate: flow });
    };
    refresh();
    const interval = setInterval(refresh, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isSupabaseConnected, isAuthenticated, activeEventId]);

  useEffect(() => {
    if (!isSimulationActive) return;

    // Scan & flow update every 2.5 seconds
    const interval = setInterval(() => {
      runSimulationTick();
    }, 2500);

    return () => clearInterval(interval);
  }, [isSimulationActive, runSimulationTick]);
}
