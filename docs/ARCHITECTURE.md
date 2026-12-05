# Network Packet Simulation — Architecture Contract

The original project is `ProjectCodeNetworkPacketSimulation.cpp`: a C++ console simulator of a
mesh network (adjacency matrix, Dijkstra over a hand-written binary min-heap, routing table,
latency-ordered packet priority queue, simulation metrics and bottleneck analysis).

Target: the C++ engine stays the source of truth, compiled to **WebAssembly** and run in the
browser by a **React + TypeScript** site deployed on **Vercel**. No server. Saved runs persist in
the browser (**IndexedDB**). This file is the contract the parallel work streams build against;
change it only by agreement.

## Folder ownership (one work stream per folder)

| Path | Owner | Contents |
|---|---|---|
| `engine/` | Engine | C++17 core library, console CLI (original menu preserved), Embind bindings, CMake, unit tests |
| `web/public/engine/` | Engine | Built `engine.js` + `engine.wasm` (committed; Vercel has no Emscripten) |
| `web/` (everything else except `web/src/storage/`) | Frontend | Vite + React + TS app, `web/src/engine/` typed wrapper |
| `web/src/storage/` | Storage | IndexedDB persistence module + its tests |
| root files, `.github/`, `docs/` (except this file), `vercel.json` | DevOps/Docs | CI, deploy config, README, LICENSE, CONTRIBUTING, CHANGELOG |

`ProjectCodeNetworkPacketSimulation.cpp` stays at the root until the Engine stream replaces it
with `engine/` (the Engine stream may `git mv` it).

## Engine API (WASM, Embind)

Emscripten build: `-sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createEngine`, output
`web/public/engine/engine.js` + `engine.wasm`. Nodes are **1-indexed**, as in the original.
Methods return JSON strings; the frontend's `web/src/engine/` wrapper parses them.

```ts
const Module = await createEngine();
const sim = new Module.Simulator(nodeCount /* 2..10 */, seed /* uint32, deterministic topology */);

sim.topologyJson():     '{"nodeCount":5,"links":[{"a":1,"b":2,"latencyMs":42}, ...]}'
sim.routingTableJson(): '[{"source":1,"destination":3,"latencyMs":57,"path":[1,4,3]}, ...]'
                        // latencyMs = -1 and path = [] when unreachable
sim.enqueue(source, destination, sizeKb):
                        '{"ok":true}' | '{"ok":false,"error":"..."}'
                        // errors: node out of range, source == destination, sizeKb <= 0,
                        // no route, queue full (MAX_QUEUE_SIZE = 10)
sim.queueJson():        '[{"source":1,"destination":3,"sizeKb":64,"latencyMs":57}, ...]'  // ascending latency
sim.runJson():          '{"processed":[<packet>...],"metrics":{"totalPackets":3,
                          "averageLatencyMs":51.33,"nodeTraffic":[2,1,0,1,2]}}'
                        // drains the queue; metrics are cumulative since construction/reset
sim.reset(seed):        void  // new topology from seed, empty queue, zeroed metrics
sim.delete():           void  // Embind cleanup
```

## Storage API (`web/src/storage/index.ts`)

```ts
export interface SavedRun {
  id: string;            // crypto.randomUUID()
  createdAt: string;     // ISO 8601
  name: string;
  nodeCount: number;
  seed: number;
  packets: { source: number; destination: number; sizeKb: number }[];
  metrics: { totalPackets: number; averageLatencyMs: number; nodeTraffic: number[] };
}
export function saveRun(run: Omit<SavedRun, 'id' | 'createdAt'>): Promise<SavedRun>;
export function listRuns(): Promise<SavedRun[]>;          // newest first
export function getRun(id: string): Promise<SavedRun | undefined>;
export function deleteRun(id: string): Promise<void>;
export function exportRuns(): Promise<string>;            // JSON
export function importRuns(json: string): Promise<number>; // validates, returns count imported
```
Native IndexedDB, no runtime dependency. Tests use `vitest` + `fake-indexeddb` (devDependencies
added by the Frontend stream).

## Commands (CI and docs rely on these exact names)

```bash
# engine (native)
cmake -S engine -B engine/build && cmake --build engine/build && ctest --test-dir engine/build --output-on-failure
# engine (wasm, needs emsdk on PATH) -> web/public/engine/
bash engine/build-wasm.sh
# web
cd web && npm ci && npm run lint && npm run typecheck && npm test && npm run build
```
