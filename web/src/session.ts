import { useCallback, useState } from 'react';
import type { EnqueueResult, Engine, Metrics, Packet, Route, RunResult, Simulator, Topology } from '@/engine';

export interface Config { nodeCount: number; seed: number }

export interface Session {
  config: Config;
  topology: Topology;
  routes: Route[];
  queue: Packet[];
  metrics: Metrics | null;
  lastRun: RunResult | null;
  /** Packets (with sizes) enqueued since the last run; saved with a run. */
  lastRunPackets: Packet[];
}

export const DEFAULT_CONFIG: Config = { nodeCount: 5, seed: 2025 };

function read(sim: Simulator, config: Config): Session {
  return { config, topology: sim.topology(), routes: sim.routingTable(), queue: sim.queue(), metrics: null, lastRun: null, lastRunPackets: [] };
}

/** Owns one engine Simulator and a parsed snapshot of its state. */
export function useSession(engine: Engine) {
  const [state, setState] = useState(() => {
    const sim = engine.create(DEFAULT_CONFIG.nodeCount, DEFAULT_CONFIG.seed);
    return { sim, session: read(sim, DEFAULT_CONFIG) };
  });
  const { sim, session } = state;

  const configure = useCallback(
    (config: Config) => {
      const next = engine.create(config.nodeCount, config.seed);
      sim.dispose();
      const s = read(next, config);
      setState({ sim: next, session: s });
      return { sim: next, session: s };
    },
    [engine, sim],
  );

  const reset = useCallback(() => {
    sim.reset(session.config.seed);
    setState({ sim, session: read(sim, session.config) });
  }, [sim, session.config]);

  const enqueue = useCallback(
    (source: number, destination: number, sizeKb: number): EnqueueResult => {
      const r = sim.enqueue(source, destination, sizeKb);
      if (r.ok) setState((st) => ({ ...st, session: { ...st.session, queue: sim.queue() } }));
      return r;
    },
    [sim],
  );

  const run = useCallback((): RunResult => {
    const queued = sim.queue();
    const result = sim.run();
    setState((st) => ({
      ...st,
      session: { ...st.session, queue: sim.queue(), metrics: result.metrics, lastRun: result, lastRunPackets: queued },
    }));
    return result;
  }, [sim]);

  /** Rebuilds a saved scenario: same topology, same packets re-enqueued. Returns enqueue errors. */
  const load = useCallback(
    (config: Config, packets: { source: number; destination: number; sizeKb: number }[]): string[] => {
      const { sim: next } = configure(config);
      const errors = packets.map((p) => next.enqueue(p.source, p.destination, p.sizeKb)).flatMap((r) => (r.ok ? [] : [r.error]));
      setState({ sim: next, session: read(next, config) });
      return errors;
    },
    [configure],
  );

  return { session, configure, reset, enqueue, run, load };
}
export type SessionApi = ReturnType<typeof useSession>;
