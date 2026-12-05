# Contributing

Thanks for your interest. This is a small portfolio project, so issues and focused pull requests
are welcome.

## Before you start

Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). It defines the folder layout, the Engine
(WebAssembly) API, the storage API and the exact build/test commands that CI runs. Changes to
that contract should be discussed in an issue first.

## Prerequisites

- A C++17 compiler and CMake (engine)
- [Emscripten (emsdk)](https://emscripten.org/docs/getting_started/downloads.html) — only if you
  change the engine and need to rebuild the WebAssembly output. Use the version pinned as
  `EMSDK_VERSION` in `.github/workflows/ci.yml`.
- Node.js LTS and npm (web app)

## Run the checks CI runs

```bash
# engine (native)
cmake -S engine -B engine/build && cmake --build engine/build && ctest --test-dir engine/build --output-on-failure
# engine (wasm) -> web/public/engine/
bash engine/build-wasm.sh
# web
cd web && npm ci && npm run lint && npm run typecheck && npm test && npm run build
```

If you change anything under `engine/`, rebuild the WebAssembly output and commit the updated
`web/public/engine/engine.js` and `engine.wasm`. Vercel does not run Emscripten, and CI fails if
the committed files are out of date.

## Pull requests

- Keep each pull request to one change, with tests for new behaviour.
- Follow `.editorconfig` and the existing code style; `npm run lint` must pass.
- Add a line under `[Unreleased]` in `CHANGELOG.md` for user-visible changes.
- Never commit secrets. The app needs no environment variables (see `.env.example`).
