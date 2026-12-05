# Network Packet Simulator

**A mesh-network routing simulator in C++ — Dijkstra on a hand-written binary min-heap — compiled to
WebAssembly and run in the browser.**

[![CI](https://github.com/KAUNAIN018-cui/Packet-Routing-Simulator/actions/workflows/ci.yml/badge.svg)](https://github.com/KAUNAIN018-cui/Packet-Routing-Simulator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> **Live demo:** [packet-routing-simulator.vercel.app](https://packet-routing-simulator.vercel.app)

## Introduction

This project started as the final project for a Data Structures and Algorithms course: a single
C++ console program, [`ProjectCodeNetworkPacketSimulation.cpp`](https://github.com/KAUNAIN018-cui/Packet-Routing-Simulator/blob/1799019/ProjectCodeNetworkPacketSimulation.cpp),
that simulates packets moving through a small mesh network. It builds the network as an adjacency
matrix with random link latencies, computes shortest-path routes with Dijkstra's algorithm, queues
packets by latency and reports routing metrics.

The C++ code stays the source of truth. It is being split into a reusable engine, compiled to
WebAssembly, and driven by a React + TypeScript interface that runs entirely in the browser.

## Problem statement

Routing algorithms are usually taught on paper. A console program shows the numbers but not the
network, and it only runs for someone who can compile C++. The goal is to keep the original data
structures and algorithms intact while making the simulation visible and usable by anyone with a
browser, with no server to run or pay for.

## Objectives

- Implement shortest-path routing from first principles: Dijkstra's algorithm over a binary
  min-heap written by hand, not a library priority queue.
- Model packet scheduling with a priority queue ordered by route latency.
- Report simulation metrics: packets routed, average latency and per-node traffic (bottleneck
  analysis).
- Reuse the same C++ engine natively (tests, console CLI) and in the browser (WebAssembly).
- Ship as a static site with automated build and test checks.

## Features

| Feature | Status |
|---|---|
| Mesh topology as an adjacency matrix with random link latencies (1–100 ms) | In the original program |
| Dijkstra shortest paths over a hand-written binary min-heap | In the original program |
| Routing table for every source/destination pair | In the original program |
| Packet queue ordered by latency (max 10 packets) | In the original program |
| Metrics: total packets, average latency, per-node traffic | In the original program |
| Interactive console menu | In the original program; kept in the engine CLI |
| Configurable node count (2–10) and deterministic topology from a seed | Done |
| Full routing paths, not only path latency | Done |
| Input validation with clear errors (bad node, same source/destination, size ≤ 0, no route, queue full) | Done |
| Engine unit tests (CTest) | Done |
| Browser UI running the engine as WebAssembly | Done |
| Save, list, delete, export and import runs in the browser (IndexedDB) | Done |

## Tech stack

| Area | Technology |
|---|---|
| Engine | C++17, CMake, CTest |
| Browser build | Emscripten (Embind), WebAssembly |
| Frontend | Vite, React, TypeScript |
| Persistence | IndexedDB (native browser API) |
| Tests (web) | Vitest, fake-indexeddb |
| CI | GitHub Actions |
| Hosting | Vercel (static) |

## Architecture

```mermaid
flowchart LR
  subgraph engine["engine/ (C++17)"]
    core["Core library<br/>topology · Dijkstra + min-heap<br/>routing table · packet queue · metrics"]
    cli["Console CLI<br/>(original menu)"]
    tests["Unit tests<br/>(CTest)"]
    bind["Embind bindings"]
    core --> cli
    core --> tests
    core --> bind
  end

  bind -- "emcc<br/>engine/build-wasm.sh" --> wasm["web/public/engine/<br/>engine.js + engine.wasm<br/>(committed)"]

  subgraph browser["Browser"]
    ui["React + TypeScript UI"]
    wrap["web/src/engine/<br/>typed wrapper"]
    store["web/src/storage/<br/>saved runs"]
    idb[("IndexedDB")]
    ui --> wrap
    ui --> store
    store --> idb
  end

  wasm --> wrap
  vercel["Vercel<br/>static hosting"] -- serves --> browser
```

There is no backend: the engine runs in the browser and saved runs never leave the device. The
WebAssembly files are committed because Vercel's build does not include Emscripten; CI rebuilds
them and fails if the committed copy is out of date.

## Folder structure

```text
.
├── engine/                  # C++17 core library, console CLI, Embind bindings, CMake, tests
│   └── build-wasm.sh        # builds web/public/engine/
├── web/                     # Vite + React + TypeScript app
│   ├── public/engine/       # committed engine.js + engine.wasm
│   └── src/
│       ├── engine/          # typed wrapper around the WebAssembly module
│       └── storage/         # IndexedDB persistence
├── docs/
│   └── ARCHITECTURE.md      # contract: folders, Engine API, Storage API, commands
├── .github/workflows/ci.yml # engine, wasm and web checks
├── vercel.json              # static deploy config and security headers
├── CHANGELOG.md
├── CONTRIBUTING.md
└── LICENSE
```

## Getting started

### Prerequisites

- C++17 compiler and CMake
- Node.js LTS and npm
- [emsdk](https://emscripten.org/docs/getting_started/downloads.html) — only to rebuild the
  WebAssembly files after changing the engine (use the `EMSDK_VERSION` pinned in
  [`ci.yml`](.github/workflows/ci.yml))

### Console program

The original console menu lives on as the engine CLI. After the native build below:

```bash
./engine/build/netsim 5 2025   # [nodes=5] [seed=1]
```

The original single-file program is kept in the [first commit](https://github.com/KAUNAIN018-cui/Packet-Routing-Simulator/blob/1799019/ProjectCodeNetworkPacketSimulation.cpp).

### Engine (native build and tests)

```bash
cmake -S engine -B engine/build && cmake --build engine/build && ctest --test-dir engine/build --output-on-failure
```

### Engine (WebAssembly)

```bash
bash engine/build-wasm.sh   # writes web/public/engine/engine.js and engine.wasm
```

### Web app

```bash
cd web
npm ci
npm run dev        # local dev server
```

### Tests and checks

These are the commands CI runs:

```bash
cd web && npm ci && npm run lint && npm run typecheck && npm test && npm run build
```

## Deployment

The site is a static build of `web/`, deployed on Vercel using [`vercel.json`](vercel.json):

1. Import the repository in Vercel, keeping the project root at the repository root.
2. Vercel reads `vercel.json`: it installs and builds in `web/` and serves `web/dist`.
3. No environment variables are needed (see [`.env.example`](.env.example)).

`vercel.json` also sets the `application/wasm` content type for the engine, a single-page-app
rewrite, and security headers (Content-Security-Policy allowing `wasm-unsafe-eval`,
`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`).

## Engine API

The engine is exposed to JavaScript through Embind as a `Simulator` class. Nodes are 1-indexed and
methods return JSON strings:

| Method | Returns |
|---|---|
| `new Module.Simulator(nodeCount, seed)` | Simulator with 2–10 nodes and a seeded topology |
| `topologyJson()` | Node count and links with latencies |
| `routingTableJson()` | Latency and path for every source/destination pair |
| `enqueue(source, destination, sizeKb)` | `{"ok":true}` or `{"ok":false,"error":"..."}` |
| `queueJson()` | Queued packets, lowest latency first |
| `runJson()` | Processes the queue; returns packets and cumulative metrics |
| `reset(seed)` | New topology, empty queue, zeroed metrics |
| `delete()` | Frees the Embind object |

Full signatures, JSON shapes and the storage API are in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Screenshots

_Screenshots will be added once the web interface is deployed._

## Future improvements

- Show packets moving across the topology step by step.
- Simulate link failures and recompute routes.
- Compare Dijkstra with other routing algorithms on the same topology.
- Shareable links that encode the seed and packet list.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Kaunain
