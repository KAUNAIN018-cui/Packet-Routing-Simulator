# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Architecture contract (`docs/ARCHITECTURE.md`) for turning the original console simulator
  into a browser app.
- C++ engine restructured as a library with the original console menu kept, unit tests, and a
  WebAssembly build.
- React + TypeScript web interface that runs the engine in the browser.
- Saved simulation runs stored locally in the browser (IndexedDB), with JSON export/import.
- Continuous integration (GitHub Actions) and static deployment configuration (Vercel).
- Project documentation: README, contributing guide, license.

### Changed
- The original single-file program `ProjectCodeNetworkPacketSimulation.cpp` becomes the basis of
  the `engine/` folder.
