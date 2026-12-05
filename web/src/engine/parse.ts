import type { EnqueueResult, Link, Metrics, Packet, Route, RunResult, Topology } from './types';

export class EngineParseError extends Error {}

function fail(what: string): never {
  throw new EngineParseError(`Engine returned malformed ${what}`);
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown, what: string): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(what);
const arr = (v: unknown, what: string): unknown[] => (Array.isArray(v) ? v : fail(what));
const num = (o: Record<string, unknown>, k: string, what: string): number => {
  const v = o[k];
  return isNum(v) ? v : fail(`${what}.${k}`);
};
function json(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return fail(`${what} (not JSON)`);
  }
}

function link(v: unknown): Link {
  const o = obj(v, 'link');
  return { a: num(o, 'a', 'link'), b: num(o, 'b', 'link'), latencyMs: num(o, 'latencyMs', 'link') };
}
function packet(v: unknown): Packet {
  const o = obj(v, 'packet');
  return {
    source: num(o, 'source', 'packet'),
    destination: num(o, 'destination', 'packet'),
    sizeKb: num(o, 'sizeKb', 'packet'),
    latencyMs: num(o, 'latencyMs', 'packet'),
  };
}
function metrics(v: unknown): Metrics {
  const o = obj(v, 'metrics');
  return {
    totalPackets: num(o, 'totalPackets', 'metrics'),
    averageLatencyMs: num(o, 'averageLatencyMs', 'metrics'),
    nodeTraffic: arr(o.nodeTraffic, 'metrics.nodeTraffic').map((n) => (isNum(n) ? n : fail('metrics.nodeTraffic'))),
  };
}

export function parseTopology(text: string): Topology {
  const o = obj(json(text, 'topology'), 'topology');
  return { nodeCount: num(o, 'nodeCount', 'topology'), links: arr(o.links, 'topology.links').map(link) };
}

export function parseRoutingTable(text: string): Route[] {
  return arr(json(text, 'routing table'), 'routing table').map((v) => {
    const o = obj(v, 'route');
    return {
      source: num(o, 'source', 'route'),
      destination: num(o, 'destination', 'route'),
      latencyMs: num(o, 'latencyMs', 'route'),
      path: arr(o.path, 'route.path').map((n) => (isNum(n) ? n : fail('route.path'))),
    };
  });
}

export function parseQueue(text: string): Packet[] {
  return arr(json(text, 'queue'), 'queue').map(packet);
}

export function parseRun(text: string): RunResult {
  const o = obj(json(text, 'run result'), 'run result');
  return { processed: arr(o.processed, 'run.processed').map(packet), metrics: metrics(o.metrics) };
}

export function parseEnqueue(text: string): EnqueueResult {
  const o = obj(json(text, 'enqueue result'), 'enqueue result');
  if (o.ok === true) return { ok: true };
  if (o.ok === false && typeof o.error === 'string') return { ok: false, error: o.error };
  return fail('enqueue result');
}
