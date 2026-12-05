import type { Metrics } from '@/engine';

export function bottlenecks(traffic: number[]): number[] {
  const max = Math.max(0, ...traffic);
  return max === 0 ? [] : traffic.flatMap((t, i) => (t === max ? [i + 1] : []));
}

export function MetricsPanel({ metrics }: { metrics: Metrics }) {
  const max = Math.max(1, ...metrics.nodeTraffic);
  const hot = bottlenecks(metrics.nodeTraffic);
  return (
    <div className="stack">
      <dl className="stats">
        <div className="stat"><dt>Packets routed</dt><dd>{metrics.totalPackets}</dd></div>
        <div className="stat"><dt>Average latency</dt><dd>{metrics.averageLatencyMs.toFixed(2)} ms</dd></div>
        <div className="stat"><dt>Bottleneck</dt><dd>{hot.length ? hot.map((n) => `N${n}`).join(', ') : '—'}</dd></div>
      </dl>
      <div>
        <h3 style={{ marginBottom: 'var(--sp-2)' }}>Packets handled per node</h3>
        <div className="bars" role="list" aria-label="Packets handled per node; a packet counts at its source and destination">
          {metrics.nodeTraffic.map((t, i) => (
            <div key={i} className={`bar ${hot.includes(i + 1) ? 'hot' : ''}`} role="listitem">
              <span>Node {i + 1}</span>
              <div className="bar-track" aria-hidden="true"><div className="bar-fill" style={{ width: `${(t / max) * 100}%` }} /></div>
              <span className="num">{t}{hot.includes(i + 1) ? ' · peak' : ''}</span>
            </div>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 'var(--sp-2)' }}>Cumulative since the topology was created or reset. A packet counts at its source and destination node.</p>
      </div>
    </div>
  );
}
