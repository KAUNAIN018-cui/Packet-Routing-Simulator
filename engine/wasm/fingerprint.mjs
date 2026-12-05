// Prints the engine's JSON output for fixed scenarios. CI runs it on the committed build and a
// fresh one and diffs the results: Emscripten's bytes differ across OSes, behaviour must not.
// Usage: node engine/wasm/fingerprint.mjs path/to/engine.js
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const { default: createEngine } = await import(pathToFileURL(resolve(process.argv[2])).href);
const M = await createEngine();

for (const [nodes, seed] of [[2, 1], [5, 2025], [7, 42], [10, 4294967295]]) {
  const sim = new M.Simulator(nodes, seed);
  console.log(nodes, seed, sim.topologyJson());
  console.log(sim.routingTableJson());
  for (const [s, d, kb] of [[1, 2, 64], [2, 1, 8], [1, 1, 5], [0, 2, 5], [1, nodes + 1, 5], [1, 2, 0]]) {
    console.log(sim.enqueue(s, d, kb));
  }
  console.log(sim.queueJson());
  console.log(sim.runJson());
  sim.reset(seed + 1);
  console.log(sim.topologyJson());
  sim.delete();
}
