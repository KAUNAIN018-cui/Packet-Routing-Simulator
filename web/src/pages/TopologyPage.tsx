import { NetworkGraph } from '@/components/NetworkGraph';
import type { Session } from '@/session';

export function TopologyPage({ session }: { session: Session }) {
  const { topology, config } = session;
  const n = topology.nodeCount;
  const lat = (a: number, b: number) => topology.links.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))?.latencyMs;
  const ids = Array.from({ length: n }, (_, i) => i + 1);
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Network topology</h1>
          <p>{n} nodes and {topology.links.length} links generated from seed <code>{config.seed}</code>. Each link carries a latency in milliseconds; routes are computed with Dijkstra over a binary min-heap.</p>
        </div>
      </header>
      <div className="grid-2">
        <section className="card" aria-labelledby="graph-h">
          <div className="card-head"><h2 id="graph-h">Graph</h2>{n > 6 && <p>Hover a link for its latency</p>}</div>
          <NetworkGraph topology={topology} title={`Mesh network of ${n} nodes`} />
        </section>
        <section className="card" aria-labelledby="matrix-h">
          <div className="card-head"><h2 id="matrix-h">Latency matrix</h2><p>ms · blank = no link</p></div>
          <div className="table-wrap">
            <table className="matrix">
              <caption className="visually-hidden">Link latency in milliseconds between each pair of nodes</caption>
              <thead><tr><th scope="col"><span className="visually-hidden">From</span></th>{ids.map((j) => <th key={j} scope="col">N{j}</th>)}</tr></thead>
              <tbody>
                {ids.map((i) => (
                  <tr key={i}>
                    <th scope="row">N{i}</th>
                    {ids.map((j) => i === j
                      ? <td key={j} className="diag">·</td>
                      : <td key={j} className="mono">{lat(i, j) ?? ''}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
