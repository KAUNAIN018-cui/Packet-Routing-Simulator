import { describe, expect, it } from 'vitest';
import { devEngine } from './devAdapter';
import { EngineParseError, wrapModule, type RawModule } from './index';
import { parseEnqueue, parseQueue, parseRoutingTable, parseRun, parseTopology } from './parse';

describe('engine JSON parsing', () => {
  it('parses the contract examples', () => {
    expect(parseTopology('{"nodeCount":5,"links":[{"a":1,"b":2,"latencyMs":42}]}')).toEqual({ nodeCount: 5, links: [{ a: 1, b: 2, latencyMs: 42 }] });
    expect(parseRoutingTable('[{"source":1,"destination":3,"latencyMs":57,"path":[1,4,3]},{"source":1,"destination":2,"latencyMs":-1,"path":[]}]'))
      .toEqual([{ source: 1, destination: 3, latencyMs: 57, path: [1, 4, 3] }, { source: 1, destination: 2, latencyMs: -1, path: [] }]);
    expect(parseQueue('[{"source":1,"destination":3,"sizeKb":64,"latencyMs":57}]')).toHaveLength(1);
    expect(parseRun('{"processed":[],"metrics":{"totalPackets":3,"averageLatencyMs":51.33,"nodeTraffic":[2,1,0,1,2]}}').metrics.averageLatencyMs).toBe(51.33);
    expect(parseEnqueue('{"ok":true}')).toEqual({ ok: true });
    expect(parseEnqueue('{"ok":false,"error":"queue full"}')).toEqual({ ok: false, error: 'queue full' });
  });

  it('rejects malformed payloads with EngineParseError', () => {
    expect(() => parseTopology('not json')).toThrow(EngineParseError);
    expect(() => parseTopology('{"nodeCount":"5","links":[]}')).toThrow(/topology.nodeCount/);
    expect(() => parseRoutingTable('{"source":1}')).toThrow(EngineParseError);
    expect(() => parseQueue('[{"source":1,"destination":2,"sizeKb":null,"latencyMs":3}]')).toThrow(/packet.sizeKb/);
    expect(() => parseRun('{"processed":[],"metrics":{"totalPackets":1,"averageLatencyMs":1,"nodeTraffic":[1,"x"]}}')).toThrow(EngineParseError);
    expect(() => parseEnqueue('{"ok":false}')).toThrow(EngineParseError);
  });

  it('wrapModule parses every Embind call and forwards arguments', () => {
    const calls: unknown[] = [];
    const mod: RawModule = {
      Simulator: class {
        constructor(n: number, seed: number) { calls.push(['new', n, seed]); }
        topologyJson() { return '{"nodeCount":2,"links":[{"a":1,"b":2,"latencyMs":9}]}'; }
        routingTableJson() { return '[]'; }
        enqueue(s: number, d: number, kb: number) { calls.push(['enqueue', s, d, kb]); return '{"ok":false,"error":"no route"}'; }
        queueJson() { return '[]'; }
        runJson() { return '{"processed":[],"metrics":{"totalPackets":0,"averageLatencyMs":0,"nodeTraffic":[0,0]}}'; }
        reset(seed: number) { calls.push(['reset', seed]); }
        delete() { calls.push(['delete']); }
      },
    };
    const sim = wrapModule(mod).create(2, -1);
    expect(sim.topology().links[0]?.latencyMs).toBe(9);
    expect(sim.enqueue(1, 2, 8)).toEqual({ ok: false, error: 'no route' });
    sim.reset(7);
    sim.dispose();
    expect(calls).toEqual([['new', 2, 4294967295], ['enqueue', 1, 2, 8], ['reset', 7], ['delete']]);
  });
});

describe('dev adapter', () => {
  it('is deterministic per seed and keeps the queue latency-ordered', () => {
    const a = devEngine.create(5, 42), b = devEngine.create(5, 42);
    expect(a.topology()).toEqual(b.topology());
    expect(a.enqueue(1, 1, 10)).toMatchObject({ ok: false });
    for (const [s, d] of [[1, 2], [3, 5], [4, 1]] as const) expect(a.enqueue(s, d, 10)).toEqual({ ok: true });
    const lat = a.queue().map((p) => p.latencyMs);
    expect(lat).toEqual([...lat].sort((x, y) => x - y));
    const r = a.run();
    expect(r.processed).toHaveLength(3);
    expect(r.metrics.nodeTraffic.reduce((s, x) => s + x, 0)).toBe(6);
    expect(a.queue()).toEqual([]);
  });
});
