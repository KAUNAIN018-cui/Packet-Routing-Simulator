import { useEffect, useState } from 'react';
import { bottlenecks, MetricsPanel } from '@/components/Metrics';
import { NetworkGraph, usePrefersReducedMotion } from '@/components/NetworkGraph';
import type { SessionApi } from '@/session';
import { saveRun } from '@/storage';
import { useToast } from '@/toast';

const STEP_MS = 1400;

export function SimulatePage({ api }: { api: SessionApi }) {
  const toast = useToast();
  const reduced = usePrefersReducedMotion();
  const { session } = api;
  const processed = session.lastRun?.processed ?? [];
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [runId, setRunId] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedFor, setSavedFor] = useState(-1);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => (step + 1 < processed.length ? setStep(step + 1) : setPlaying(false)), STEP_MS);
    return () => clearTimeout(t);
  }, [playing, step, processed.length]);

  function run() {
    const r = api.run();
    setStep(0);
    setRunId((x) => x + 1);
    setPlaying(!reduced && r.processed.length > 1);
    toast(`Simulation processed ${r.processed.length} packet${r.processed.length === 1 ? '' : 's'}.`);
  }

  async function save() {
    if (!session.metrics) return;
    setSaving(true);
    try {
      const saved = await saveRun({
        name: `${session.config.nodeCount} nodes · seed ${session.config.seed} · ${session.lastRunPackets.length} packets`,
        nodeCount: session.config.nodeCount,
        seed: session.config.seed,
        packets: session.lastRunPackets.map(({ source, destination, sizeKb }) => ({ source, destination, sizeKb })),
        metrics: session.metrics,
      });
      setSavedFor(runId);
      toast(`Saved “${saved.name}”.`);
    } catch (e) {
      toast(`Could not save run: ${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      setSaving(false);
    }
  }

  const current = processed[step];
  const route = current && session.routes.find((r) => r.source === current.source && r.destination === current.destination);
  const hot = session.metrics ? bottlenecks(session.metrics.nodeTraffic) : [];

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Simulation</h1>
          <p>Drains the queue in latency order and updates cumulative routing metrics. Step through each packet to see the path it took.</p>
        </div>
        <div className="row">
          <button className="btn" type="button" onClick={save} disabled={!session.lastRun || saving || savedFor === runId}>
            {saving ? 'Saving…' : savedFor === runId ? 'Saved' : 'Save run'}
          </button>
          <button className="btn btn-primary" type="button" onClick={run} disabled={session.queue.length === 0}>
            Run simulation ({session.queue.length})
          </button>
        </div>
      </header>

      {!session.lastRun && session.queue.length === 0 && (
        <div className="card empty">
          <strong>Nothing to simulate yet</strong>
          Add packets to the queue first.
          <a className="btn btn-primary" href="#/packets">Enqueue packets</a>
        </div>
      )}
      {!session.lastRun && session.queue.length > 0 && (
        <div className="card empty"><strong>{session.queue.length} packet(s) ready</strong>Press “Run simulation” to send them.</div>
      )}

      {session.lastRun && (
        <div className="grid-2">
          <section className="card" aria-labelledby="anim-h">
            <div className="card-head">
              <h2 id="anim-h">Packet {processed.length ? step + 1 : 0} of {processed.length}</h2>
              <div className="row">
                <button className="btn btn-sm" type="button" onClick={() => { setPlaying(false); setStep(step - 1); }} disabled={step === 0}>Previous</button>
                <button className="btn btn-sm" type="button" onClick={() => { if (step + 1 >= processed.length) setStep(0); setPlaying(!playing); }} disabled={processed.length < 2}>
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button className="btn btn-sm" type="button" onClick={() => { setPlaying(false); setStep(step + 1); }} disabled={step + 1 >= processed.length}>Next</button>
              </div>
            </div>
            {processed.length === 0 ? (
              <div className="empty">The queue was empty, so no packets were sent.</div>
            ) : (
              <>
                <NetworkGraph
                  topology={session.topology}
                  path={route?.path}
                  hot={hot}
                  animateKey={`${runId}-${step}`}
                  durationMs={STEP_MS - 300}
                  title={current ? `Packet from node ${current.source} to node ${current.destination}` : 'Network graph'}
                />
                <p className="muted" aria-live="polite">
                  {current && `Node ${current.source} → Node ${current.destination} · ${current.sizeKb} KB · ${current.latencyMs} ms${route ? ` · via ${route.path.join(' → ')}` : ''}`}
                </p>
                <ol className="log" aria-label="Processed packets in send order">
                  {processed.map((p, i) => (
                    <li key={i} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : undefined}>
                      <span>{i + 1}. Node {p.source} → Node {p.destination}</span>
                      <span className="mono">{p.sizeKb} KB · {p.latencyMs} ms</span>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>
          <section className="card" aria-labelledby="met-h">
            <div className="card-head"><h2 id="met-h">Routing metrics</h2></div>
            {session.metrics && <MetricsPanel metrics={session.metrics} />}
          </section>
        </div>
      )}
    </>
  );
}
