import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteRun,
  exportRuns,
  getRun,
  importRuns,
  listRuns,
  saveRun,
  StorageError,
  type SavedRun,
} from './index';

const sample = (name = 'run'): Omit<SavedRun, 'id' | 'createdAt'> => ({
  name,
  nodeCount: 3,
  seed: 42,
  packets: [{ source: 1, destination: 3, sizeKb: 64 }],
  metrics: { totalPackets: 1, averageLatencyMs: 12.5, nodeTraffic: [1, 0, 1] },
});

const exportOf = (runs: unknown[]) => JSON.stringify({ version: 1, runs });

beforeEach(async () => {
  for (const r of await listRuns()) await deleteRun(r.id);
});
afterEach(() => vi.useRealTimers());

describe('CRUD', () => {
  it('saves, gets and deletes a run', async () => {
    const saved = await saveRun(sample('a'));
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Number.isNaN(Date.parse(saved.createdAt))).toBe(false);
    expect(await getRun(saved.id)).toEqual(saved);
    await deleteRun(saved.id);
    expect(await getRun(saved.id)).toBeUndefined();
    expect(await listRuns()).toEqual([]);
  });

  it('getRun of an unknown id is undefined and deleteRun of one is a no-op', async () => {
    expect(await getRun('nope')).toBeUndefined();
    await expect(deleteRun('nope')).resolves.toBeUndefined();
  });

  it('rejects an invalid run on save', async () => {
    await expect(saveRun({ ...sample(), nodeCount: 11 })).rejects.toMatchObject({ code: 'invalid' });
  });

  it('lists newest first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    await saveRun(sample('old'));
    vi.setSystemTime(new Date('2026-03-01T00:00:00Z'));
    await saveRun(sample('new'));
    vi.setSystemTime(new Date('2026-02-01T00:00:00Z'));
    await saveRun(sample('mid'));
    expect((await listRuns()).map((r) => r.name)).toEqual(['new', 'mid', 'old']);
  });
});

describe('export / import', () => {
  it('round-trips', async () => {
    await saveRun(sample('a'));
    await saveRun(sample('b'));
    const before = await listRuns();
    const json = await exportRuns();
    expect(JSON.parse(json).version).toBe(1);

    for (const r of before) await deleteRun(r.id);
    expect(await importRuns(json)).toBe(2);
    expect(await listRuns()).toEqual(before);
  });

  it('regenerates ids that already exist instead of overwriting', async () => {
    const original = await saveRun(sample('orig'));
    const json = await exportRuns();
    expect(await importRuns(json)).toBe(1);
    const all = await listRuns();
    expect(all).toHaveLength(2);
    expect(new Set(all.map((r) => r.id)).size).toBe(2);
    expect(await getRun(original.id)).toEqual(original);
  });

  it('regenerates duplicate ids within one file', async () => {
    const run = { ...sample(), id: '11111111-1111-4111-8111-111111111111', createdAt: '2026-01-01T00:00:00.000Z' };
    expect(await importRuns(exportOf([run, run]))).toBe(2);
    expect(await listRuns()).toHaveLength(2);
  });

  it.each([
    ['not JSON', '{oops'],
    ['wrong version', JSON.stringify({ version: 2, runs: [] })],
    ['missing runs', JSON.stringify({ version: 1 })],
    ['top-level array', JSON.stringify([sample()])],
    ['null', 'null'],
    ['too many runs', exportOf(Array(1001).fill(sample()))],
    ['too large', ' '.repeat(5_000_001)],
  ])('throws StorageError on a malformed file: %s', async (_label, json) => {
    const err = await importRuns(json).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StorageError);
    expect((err as StorageError).code).toBe('invalid');
  });

  const bad: [string, unknown][] = [
    ['nodeCount too small', { ...sample(), nodeCount: 1 }],
    ['nodeCount too big', { ...sample(), nodeCount: 11 }],
    ['nodeCount fractional', { ...sample(), nodeCount: 2.5 }],
    ['nodeCount as string', { ...sample(), nodeCount: '3' }],
    ['packet node out of range', { ...sample(), packets: [{ source: 1, destination: 4, sizeKb: 1 }] }],
    ['packet node zero', { ...sample(), packets: [{ source: 0, destination: 2, sizeKb: 1 }] }],
    ['packet source == destination', { ...sample(), packets: [{ source: 2, destination: 2, sizeKb: 1 }] }],
    ['sizeKb zero', { ...sample(), packets: [{ source: 1, destination: 2, sizeKb: 0 }] }],
    ['sizeKb negative', { ...sample(), packets: [{ source: 1, destination: 2, sizeKb: -5 }] }],
    ['name too long', { ...sample(), name: 'x'.repeat(101) }],
    ['name empty', { ...sample(), name: '   ' }],
    ['name not a string', { ...sample(), name: { toString: 1 } }],
    ['seed negative', { ...sample(), seed: -1 }],
    ['seed too large', { ...sample(), seed: 2 ** 32 }],
    ['nodeTraffic length mismatch', { ...sample(), metrics: { ...sample().metrics, nodeTraffic: [1, 2] } }],
    ['nodeTraffic negative', { ...sample(), metrics: { ...sample().metrics, nodeTraffic: [1, -1, 0] } }],
    ['averageLatency negative', { ...sample(), metrics: { ...sample().metrics, averageLatencyMs: -1 } }],
    ['metrics missing', { ...sample(), metrics: undefined }],
    ['too many packets', { ...sample(), packets: Array(1001).fill({ source: 1, destination: 2, sizeKb: 1 }) }],
    ['entry is a string', 'hello'],
    ['entry is null', null],
  ];
  it.each(bad)('skips an invalid run: %s', async (_label, run) => {
    expect(await importRuns(exportOf([run, sample('good')]))).toBe(1);
    expect((await listRuns()).map((r) => r.name)).toEqual(['good']);
  });

  it('rejects non-finite numbers written as JSON literals', async () => {
    const json = `{"version":1,"runs":[{"name":"x","nodeCount":3,"seed":1,"packets":[{"source":1,"destination":2,"sizeKb":1e999}],"metrics":{"totalPackets":0,"averageLatencyMs":0,"nodeTraffic":[0,0,0]}}]}`;
    expect(await importRuns(json)).toBe(0);
  });

  it('strips unknown fields and does not pollute prototypes', async () => {
    const json = `{"version":1,"runs":[{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"evil":"<script>","name":"x","nodeCount":3,"seed":1,"packets":[],"metrics":{"totalPackets":0,"averageLatencyMs":0,"nodeTraffic":[0,0,0],"extra":1}}]}`;
    expect(await importRuns(json)).toBe(1);
    const run = (await listRuns())[0]!;
    expect(Object.keys(run).sort()).toEqual(['createdAt', 'id', 'metrics', 'name', 'nodeCount', 'packets', 'seed']);
    expect(Object.keys(run.metrics).sort()).toEqual(['averageLatencyMs', 'nodeTraffic', 'totalPackets']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('replaces malformed ids and dates', async () => {
    const run = { ...sample(), id: '../../etc', createdAt: 'yesterday' };
    expect(await importRuns(exportOf([run]))).toBe(1);
    const saved = (await listRuns())[0]!;
    expect(saved.id).not.toBe('../../etc');
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Number.isNaN(Date.parse(saved.createdAt))).toBe(false);
  });
});
