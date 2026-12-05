import { EnqueueForm } from '@/components/EnqueueForm';
import { MAX_QUEUE_SIZE } from '@/engine';
import type { SessionApi } from '@/session';
import { useToast } from '@/toast';

export function PacketsPage({ api }: { api: SessionApi }) {
  const toast = useToast();
  const { queue, topology } = api.session;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Packets</h1>
          <p>Enqueue packets between nodes. The queue is a min-priority queue ordered by route latency, so the fastest packet is sent first.</p>
        </div>
        <a className="btn" href="#/simulate">Go to simulation →</a>
      </header>
      <div className="stack">
        <section className="card" aria-labelledby="enq-h">
          <div className="card-head"><h2 id="enq-h">Enqueue packet</h2></div>
          <EnqueueForm nodeCount={topology.nodeCount} disabled={queue.length >= MAX_QUEUE_SIZE} onEnqueue={api.enqueue} onSuccess={(m) => toast(m)} />
          {queue.length >= MAX_QUEUE_SIZE && <p className="muted" style={{ marginTop: 'var(--sp-2)' }}>Queue is full. Run the simulation to drain it.</p>}
        </section>
        <section className="card" aria-labelledby="q-h">
          <div className="card-head">
            <h2 id="q-h">Priority queue</h2>
            <p aria-live="polite">{queue.length} / {MAX_QUEUE_SIZE}</p>
          </div>
          {queue.length === 0 ? (
            <div className="empty"><strong>Queue is empty</strong>Enqueue a packet above to see it ordered by latency.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <caption className="visually-hidden">Queued packets, next to send first</caption>
                <thead><tr><th>#</th><th>Source</th><th>Destination</th><th className="num">Size (KB)</th><th className="num">Latency (ms)</th></tr></thead>
                <tbody>
                  {queue.map((p, i) => (
                    <tr key={i}>
                      <td className="mono">{i === 0 ? 'next' : i + 1}</td>
                      <td>Node {p.source}</td><td>Node {p.destination}</td>
                      <td className="num">{p.sizeKb}</td><td className="num">{p.latencyMs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
