import { useState } from 'react';
import { NetworkGraph } from '@/components/NetworkGraph';
import { RoutingTable } from '@/components/RoutingTable';
import type { Route } from '@/engine';
import type { Session } from '@/session';

export function RoutingPage({ session }: { session: Session }) {
  const [picked, setPicked] = useState<Route | null>(null);
  // Drop a selection that no longer exists after the topology changes.
  const selected = picked && session.routes.find((r) => r.source === picked.source && r.destination === picked.destination && r.latencyMs === picked.latencyMs) ? picked : null;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Routing table</h1>
          <p>Lowest-latency path between every pair of nodes. Select a route to trace it on the graph.</p>
        </div>
      </header>
      <div className="grid-2">
        <section className="card" aria-labelledby="rt-h">
          <div className="card-head"><h2 id="rt-h">Routes</h2></div>
          <RoutingTable routes={session.routes} nodeCount={session.topology.nodeCount} selected={selected} onSelect={setPicked} />
        </section>
        <section className="card" aria-labelledby="rt-graph-h" style={{ position: 'sticky', top: 16 }}>
          <div className="card-head">
            <h2 id="rt-graph-h">Path</h2>
            <p aria-live="polite">{selected ? `Node ${selected.source} → Node ${selected.destination}: ${selected.latencyMs} ms over ${selected.path.length - 1} hop(s)` : 'No route selected'}</p>
          </div>
          <NetworkGraph topology={session.topology} path={selected?.path} title={selected ? `Path ${selected.path.join(' to ')}` : 'Network graph'} />
        </section>
      </div>
    </>
  );
}
