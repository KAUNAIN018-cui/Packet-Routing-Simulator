import { devEngine } from './devAdapter';
import { parseEnqueue, parseQueue, parseRoutingTable, parseRun, parseTopology } from './parse';
import { MAX_NODES, MIN_NODES, type Engine, type Simulator } from './types';

export * from './types';
export { EngineParseError } from './parse';

/** Shape of the Embind module from engine/ (see docs/ARCHITECTURE.md). */
interface RawSimulator {
  topologyJson(): string;
  routingTableJson(): string;
  enqueue(source: number, destination: number, sizeKb: number): string;
  queueJson(): string;
  runJson(): string;
  reset(seed: number): void;
  delete(): void;
}
export interface RawModule {
  Simulator: new (nodeCount: number, seed: number) => RawSimulator;
}

export function wrapModule(mod: RawModule): Engine {
  return {
    kind: 'wasm',
    create(nodeCount, seed): Simulator {
      // The C++ throw reaches JS as a bare exception pointer, so check here to keep the message readable.
      if (!Number.isInteger(nodeCount) || nodeCount < MIN_NODES || nodeCount > MAX_NODES) throw new Error(`nodeCount must be ${MIN_NODES}..${MAX_NODES}`);
      const raw = new mod.Simulator(nodeCount, seed >>> 0);
      return {
        topology: () => parseTopology(raw.topologyJson()),
        routingTable: () => parseRoutingTable(raw.routingTableJson()),
        enqueue: (s, d, kb) => parseEnqueue(raw.enqueue(s, d, kb)),
        queue: () => parseQueue(raw.queueJson()),
        run: () => parseRun(raw.runJson()),
        reset: (s) => raw.reset(s >>> 0),
        dispose: () => raw.delete(),
      };
    },
  };
}

export interface LoadedEngine {
  engine: Engine;
  /** Why the WASM engine could not be loaded, when `engine.kind === 'dev'`. */
  loadError?: string;
}

/** Loads the WASM engine from /engine/engine.js; falls back to the dev adapter only if that fails. */
export async function loadEngine(): Promise<LoadedEngine> {
  const url = `${import.meta.env.BASE_URL}engine/engine.js`;
  try {
    const mod = (await import(/* @vite-ignore */ url)) as { default: () => Promise<RawModule> };
    return { engine: wrapModule(await mod.default()) };
  } catch (e) {
    return { engine: devEngine, loadError: e instanceof Error ? e.message : String(e) };
  }
}
