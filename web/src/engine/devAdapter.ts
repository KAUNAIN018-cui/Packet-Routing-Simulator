// DEV ONLY: in-memory stand-in for the C++ engine, used when /engine/engine.wasm is not built.
// The UI shows an "engine not built" banner whenever this is active. Not the real engine.
import type { Engine, EnqueueResult, Link, Metrics, Packet, Route, Simulator } from './types';
import { MAX_NODES, MAX_QUEUE_SIZE, MIN_NODES } from './types';

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

class DevSimulator implements Simulator {
  private links: Link[] = [];
  private routes: Route[] = [];
  private pending: Packet[] = [];
  private metrics: Metrics;
  private readonly n: number;

  constructor(nodeCount: number, seed: number) {
    if (nodeCount < MIN_NODES || nodeCount > MAX_NODES) throw new Error(`nodeCount must be ${MIN_NODES}..${MAX_NODES}`);
    this.n = nodeCount;
    this.metrics = { totalPackets: 0, averageLatencyMs: 0, nodeTraffic: Array(nodeCount).fill(0) };
    this.reset(seed);
  }

  reset(seed: number) {
    const rand = mulberry32(seed);
    this.links = [];
    for (let a = 1; a <= this.n; a++)
      for (let b = a + 1; b <= this.n; b++) this.links.push({ a, b, latencyMs: Math.floor(rand() * 100) + 1 });
    this.pending = [];
    this.metrics = { totalPackets: 0, averageLatencyMs: 0, nodeTraffic: Array(this.n).fill(0) };
    this.routes = [];
    for (let s = 1; s <= this.n; s++) this.routes.push(...this.dijkstra(s));
  }

  // O(n²) Dijkstra; fine for n <= 10.
  private dijkstra(src: number): Route[] {
    const dist = Array(this.n + 1).fill(Infinity);
    const prev = Array(this.n + 1).fill(0);
    const done = Array(this.n + 1).fill(false);
    dist[src] = 0;
    for (let i = 0; i < this.n; i++) {
      let u = 0;
      for (let v = 1; v <= this.n; v++) if (!done[v] && (u === 0 || dist[v] < dist[u])) u = v;
      done[u] = true;
      for (const l of this.links) {
        const v = l.a === u ? l.b : l.b === u ? l.a : 0;
        if (v && dist[u] + l.latencyMs < dist[v]) {
          dist[v] = dist[u] + l.latencyMs;
          prev[v] = u;
        }
      }
    }
    const out: Route[] = [];
    for (let d = 1; d <= this.n; d++) {
      if (d === src) continue;
      const path = [d];
      while (path[0] !== src) path.unshift(prev[path[0]!]);
      out.push({ source: src, destination: d, latencyMs: dist[d], path });
    }
    return out;
  }

  topology() {
    return { nodeCount: this.n, links: this.links.map((l) => ({ ...l })) };
  }
  routingTable() {
    return this.routes.map((r) => ({ ...r, path: [...r.path] }));
  }
  enqueue(source: number, destination: number, sizeKb: number): EnqueueResult {
    const inRange = (x: number) => Number.isInteger(x) && x >= 1 && x <= this.n;
    if (!inRange(source) || !inRange(destination)) return { ok: false, error: `Node out of range (1-${this.n})` };
    if (source === destination) return { ok: false, error: 'Source and destination must differ' };
    if (!(sizeKb > 0)) return { ok: false, error: 'Size must be greater than 0 KB' };
    if (this.pending.length >= MAX_QUEUE_SIZE) return { ok: false, error: `Queue full (max ${MAX_QUEUE_SIZE})` };
    const route = this.routes.find((r) => r.source === source && r.destination === destination);
    if (!route || route.latencyMs < 0) return { ok: false, error: 'No route between these nodes' };
    this.pending.push({ source, destination, sizeKb, latencyMs: route.latencyMs });
    this.pending.sort((x, y) => x.latencyMs - y.latencyMs);
    return { ok: true };
  }
  queue() {
    return this.pending.map((p) => ({ ...p }));
  }
  run() {
    const processed = this.pending;
    this.pending = [];
    const m = this.metrics;
    const total = m.totalPackets + processed.length;
    const latencySum = m.averageLatencyMs * m.totalPackets + processed.reduce((s, p) => s + p.latencyMs, 0);
    const nodeTraffic = [...m.nodeTraffic];
    for (const p of processed) {
      nodeTraffic[p.source - 1]!++;
      nodeTraffic[p.destination - 1]!++;
    }
    this.metrics = { totalPackets: total, averageLatencyMs: total ? latencySum / total : 0, nodeTraffic };
    return { processed, metrics: { ...this.metrics, nodeTraffic: [...nodeTraffic] } };
  }
  dispose() {}
}

export const devEngine: Engine = { kind: 'dev', create: (n, seed) => new DevSimulator(n, seed) };
