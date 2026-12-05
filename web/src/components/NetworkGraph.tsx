import { useSyncExternalStore } from 'react';
import type { Topology } from '@/engine';

const SIZE = 420;
const R = 160;
const NODE_R = 18;

export function nodePos(i: number, n: number) {
  const a = (2 * Math.PI * (i - 1)) / n - Math.PI / 2;
  return { x: SIZE / 2 + R * Math.cos(a), y: SIZE / 2 + R * Math.sin(a) };
}

const query = '(prefers-reduced-motion: reduce)';
export function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia?.(query);
      m?.addEventListener('change', cb);
      return () => m?.removeEventListener('change', cb);
    },
    () => window.matchMedia?.(query).matches ?? false,
  );
}

interface Props {
  topology: Topology;
  /** Node path to highlight, e.g. [1, 4, 3]. */
  path?: number[];
  /** Nodes to mark as bottleneck (highest traffic). */
  hot?: number[];
  /** When set, animates a packet dot along `path`; change the key to restart. */
  animateKey?: string;
  durationMs?: number;
  title: string;
}

export function NetworkGraph({ topology, path = [], hot = [], animateKey, durationMs = 1200, title }: Props) {
  const reduced = usePrefersReducedMotion();
  const n = topology.nodeCount;
  const onEdge = (a: number, b: number) =>
    path.some((v, i) => i > 0 && ((path[i - 1] === a && v === b) || (path[i - 1] === b && v === a)));
  // All labels fit up to 6 nodes (15 links); beyond that show only highlighted ones, the matrix has the rest.
  const showAllLabels = n <= 6;
  const d = path.map((v, i) => { const p = nodePos(v, n); return `${i ? 'L' : 'M'}${p.x},${p.y}`; }).join(' ');

  return (
    <svg className="graph" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={title}>
      <title>{title}</title>
      {topology.links.map((l) => {
        const p = nodePos(l.a, n), q = nodePos(l.b, n);
        const on = onEdge(l.a, l.b);
        return (
          <g key={`${l.a}-${l.b}`}>
            <line className={`edge ${on ? 'on' : ''}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y}>
              <title>{`Node ${l.a} ↔ Node ${l.b}: ${l.latencyMs} ms`}</title>
            </line>
            {(showAllLabels || on) && (
              <text className={`edge-label ${on ? 'on' : ''}`} x={(p.x + q.x) / 2} y={(p.y + q.y) / 2} textAnchor="middle" dominantBaseline="central">
                {l.latencyMs}
              </text>
            )}
          </g>
        );
      })}
      {Array.from({ length: n }, (_, k) => k + 1).map((v) => {
        const p = nodePos(v, n);
        return (
          <g key={v} className={`node ${path.includes(v) ? 'on' : ''} ${hot.includes(v) ? 'hot' : ''}`}>
            <circle cx={p.x} cy={p.y} r={NODE_R} />
            <text x={p.x} y={p.y}>{v}</text>
          </g>
        );
      })}
      {animateKey && path.length > 1 && !reduced && (
        <circle key={animateKey} className="packet" r={6}>
          <animateMotion dur={`${durationMs}ms`} path={d} fill="freeze" />
        </circle>
      )}
    </svg>
  );
}
