export interface Link { a: number; b: number; latencyMs: number }
export interface Topology { nodeCount: number; links: Link[] }
export interface Route { source: number; destination: number; latencyMs: number; path: number[] }
export interface Packet { source: number; destination: number; sizeKb: number; latencyMs: number }
export interface Metrics { totalPackets: number; averageLatencyMs: number; nodeTraffic: number[] }
export interface RunResult { processed: Packet[]; metrics: Metrics }
export type EnqueueResult = { ok: true } | { ok: false; error: string };

/** One simulator instance; mirrors the Embind `Simulator` class with parsed results. */
export interface Simulator {
  topology(): Topology;
  routingTable(): Route[];
  enqueue(source: number, destination: number, sizeKb: number): EnqueueResult;
  queue(): Packet[];
  run(): RunResult;
  reset(seed: number): void;
  dispose(): void;
}

export interface Engine {
  /** 'wasm' = the real C++ engine; 'dev' = in-memory stand-in used only when the WASM is missing. */
  kind: 'wasm' | 'dev';
  create(nodeCount: number, seed: number): Simulator;
}

export const MIN_NODES = 2;
export const MAX_NODES = 10;
export const MAX_QUEUE_SIZE = 10;
