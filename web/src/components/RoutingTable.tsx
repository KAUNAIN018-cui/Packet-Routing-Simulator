import { useMemo, useState } from 'react';
import type { Route } from '@/engine';

type Key = 'source' | 'destination' | 'latencyMs' | 'hops';
const hops = (r: Route) => Math.max(0, r.path.length - 1);
const value = (r: Route, k: Key) => (k === 'hops' ? hops(r) : k === 'latencyMs' && r.latencyMs < 0 ? Infinity : r[k]);

export function sortRoutes(routes: Route[], key: Key, dir: 1 | -1): Route[] {
  return [...routes].sort((a, b) => (value(a, key) - value(b, key)) * dir || a.source - b.source || a.destination - b.destination);
}

interface Props {
  routes: Route[];
  nodeCount: number;
  selected?: Route | null;
  onSelect?(r: Route): void;
}

const COLS: { key: Key; label: string; num?: boolean }[] = [
  { key: 'source', label: 'Source' },
  { key: 'destination', label: 'Destination' },
  { key: 'latencyMs', label: 'Latency (ms)', num: true },
  { key: 'hops', label: 'Hops', num: true },
];

export function RoutingTable({ routes, nodeCount, selected, onSelect }: Props) {
  const [key, setKey] = useState<Key>('source');
  const [dir, setDir] = useState<1 | -1>(1);
  const [from, setFrom] = useState('all');
  const rows = useMemo(
    () => sortRoutes(from === 'all' ? routes : routes.filter((r) => r.source === Number(from)), key, dir),
    [routes, from, key, dir],
  );
  const sortBy = (k: Key) => (k === key ? setDir((d) => (d === 1 ? -1 : 1)) : (setKey(k), setDir(1)));

  return (
    <>
      <div className="row" style={{ marginBottom: 'var(--sp-3)' }}>
        <div className="field" style={{ width: 200 }}>
          <label htmlFor="route-from">Filter by source</label>
          <select id="route-from" value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="all">All sources</option>
            {Array.from({ length: nodeCount }, (_, i) => (
              <option key={i + 1} value={i + 1}>Node {i + 1}</option>
            ))}
          </select>
        </div>
        <span className="muted" style={{ alignSelf: 'flex-end', paddingBottom: 8 }}>{rows.length} routes</span>
      </div>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">Shortest-path routing table. Select a row to highlight its path.</caption>
          <thead>
            <tr>
              {COLS.map((c) => (
                <th key={c.key} className={c.num ? 'num' : undefined} aria-sort={key === c.key ? (dir === 1 ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" onClick={() => sortBy(c.key)}>
                    {c.label} {key === c.key ? (dir === 1 ? '▲' : '▼') : ''}
                  </button>
                </th>
              ))}
              <th>Path</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const isSel = selected?.source === r.source && selected.destination === r.destination;
              return (
                <tr
                  key={`${r.source}-${r.destination}`}
                  className={onSelect ? 'selectable' : undefined}
                  aria-selected={onSelect ? isSel : undefined}
                  tabIndex={onSelect ? 0 : undefined}
                  onClick={() => onSelect?.(r)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(r); } }}
                >
                  <td>Node {r.source}</td>
                  <td>Node {r.destination}</td>
                  <td className="num">{r.latencyMs < 0 ? 'unreachable' : r.latencyMs}</td>
                  <td className="num">{hops(r)}</td>
                  <td className="path">{r.path.length ? r.path.join(' → ') : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
