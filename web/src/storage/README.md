# Storage

Browser persistence for saved simulation runs, on native IndexedDB (no runtime dependency).
The public API is fixed by `docs/ARCHITECTURE.md` ("Storage API"); `StorageError`, `LIMITS` and
the name/version constants are additional exports.

## Schema

| Item | Value |
|---|---|
| Database | `network-packet-sim` (`DB_NAME`) |
| Version | `1` (`DB_VERSION`) |
| Object store | `runs`, keyPath `id` |
| Index | `createdAt` (non-unique); `listRuns()` reads it in reverse for newest first |

A record is a `SavedRun` exactly as typed in `index.ts`: `id` (UUID), `createdAt` (ISO 8601),
`name`, `nodeCount`, `seed`, `packets[]`, `metrics`.

## Versioning and migrations

- `MIGRATIONS[i]` upgrades the schema from version `i` to `i + 1`. `onupgradeneeded` runs every
  step from the browser's current version up to `DB_VERSION`, so a user several versions behind
  is brought forward in one open.
- To change the schema: append a migration, bump `DB_VERSION`. Never edit or reorder an existing
  migration; users already have it applied.
- If another tab holds an older connection, it closes itself on `versionchange`. If the upgrade
  is still blocked, `open` fails with `StorageError('unavailable')` asking to close other tabs.

## Errors

All failures are `StorageError` with a `code`:

- `unavailable`: IndexedDB missing, blocked (some private-browsing modes) or the upgrade is blocked.
- `invalid`: `saveRun` got a bad run, or an import file is malformed.
- `failed`: a transaction errored or aborted (for example, quota exceeded).

## Import / export format

`exportRuns()` returns:

```json
{
  "version": 1,
  "runs": [
    {
      "id": "3f1c…",
      "createdAt": "2026-12-05T10:00:00.000Z",
      "name": "5-node demo",
      "nodeCount": 5,
      "seed": 42,
      "packets": [{ "source": 1, "destination": 3, "sizeKb": 64 }],
      "metrics": { "totalPackets": 1, "averageLatencyMs": 57, "nodeTraffic": [1, 0, 1, 0, 0] }
    }
  ]
}
```

`importRuns(json)` treats the file as untrusted. It parses with `JSON.parse` only (never `eval`)
and:

- **Throws** `StorageError('invalid')` if the text exceeds 5,000,000 chars, is not JSON, is not
  `{ "version": 1, "runs": [...] }`, or has more than 1000 runs.
- **Skips** a run that fails any of: `name` a non-blank string of at most 100 chars;
  `nodeCount` an integer 2..10; `seed` a uint32; at most 1000 `packets`, each with integer
  `source`/`destination` in `1..nodeCount`, `source != destination`, finite `sizeKb > 0`;
  `metrics.totalPackets` a non-negative integer; `metrics.averageLatencyMs` finite and ≥ 0;
  `metrics.nodeTraffic` exactly `nodeCount` non-negative integers.
- **Copies only known fields**, so extra keys (including `__proto__`) are dropped.
- **Keeps `id`** only if it is a UUID not already in the store or earlier in the same file;
  otherwise generates a new one, so an import never overwrites an existing run.
- **Keeps `createdAt`** if it parses as a date (normalised to ISO); otherwise uses now.
- Writes all accepted runs in one transaction and returns how many were imported.

## Tests

`storage.test.ts` (vitest + `fake-indexeddb/auto`) covers CRUD, newest-first ordering,
export/import round-trip, id conflicts, malformed files and hostile run entries.
Run with `npm test` from `web/`.
