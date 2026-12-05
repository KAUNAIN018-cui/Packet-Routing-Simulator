// IndexedDB persistence for saved simulation runs. Contract: docs/ARCHITECTURE.md ("Storage API").

export interface SavedRun {
  id: string; // crypto.randomUUID()
  createdAt: string; // ISO 8601
  name: string;
  nodeCount: number;
  seed: number;
  packets: { source: number; destination: number; sizeKb: number }[];
  metrics: { totalPackets: number; averageLatencyMs: number; nodeTraffic: number[] };
}

export type StorageErrorCode = 'unavailable' | 'invalid' | 'failed';

export class StorageError extends Error {
  readonly code: StorageErrorCode;
  constructor(code: StorageErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageError';
    this.code = code;
  }
}

export const DB_NAME = 'network-packet-sim';
export const DB_VERSION = 1;
export const STORE = 'runs';
export const EXPORT_VERSION = 1;

// Limits for data crossing the import trust boundary.
export const LIMITS = {
  minNodes: 2,
  maxNodes: 10,
  maxNameLength: 100,
  maxPackets: 1000,
  maxRunsPerImport: 1000,
  maxImportChars: 5_000_000,
} as const;

// Each entry upgrades the schema from version i to i+1. Append, never edit, when bumping DB_VERSION.
const MIGRATIONS: ((db: IDBDatabase) => void)[] = [
  (db) => {
    const store = db.createObjectStore(STORE, { keyPath: 'id' });
    store.createIndex('createdAt', 'createdAt');
  },
];

let dbPromise: Promise<IDBDatabase> | undefined;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new StorageError('unavailable', 'IndexedDB is not available in this browser'));
      return;
    }
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (cause) {
      // Some private-browsing modes throw synchronously here.
      reject(new StorageError('unavailable', 'IndexedDB is blocked (private browsing?)', { cause }));
      return;
    }
    req.onupgradeneeded = (e) => {
      for (let v = e.oldVersion; v < DB_VERSION; v++) {
        const migrate = MIGRATIONS[v];
        // Throwing aborts the upgrade transaction, so open fails instead of leaving a half-built schema.
        if (!migrate) throw new Error(`No migration from schema version ${v}`);
        migrate(req.result);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab is upgrading: let go so it can proceed; we reopen on next call.
      db.onversionchange = () => {
        db.close();
        dbPromise = undefined;
      };
      resolve(db);
    };
    req.onerror = () =>
      reject(new StorageError('unavailable', 'Could not open IndexedDB (private browsing?)', { cause: req.error }));
    req.onblocked = () =>
      reject(new StorageError('unavailable', 'Database upgrade blocked: close other tabs of this app'));
  });
  dbPromise.catch(() => (dbPromise = undefined));
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(req ? req.result : (undefined as T));
        t.onerror = () => reject(new StorageError('failed', 'IndexedDB transaction failed', { cause: t.error }));
        t.onabort = () => reject(new StorageError('failed', 'IndexedDB transaction aborted', { cause: t.error }));
      }),
  );
}

// ---- validation (shared by saveRun and importRuns) ----

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isNum = (v: unknown, min: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min;

/** Returns a clean copy with only known fields, or a reason string when invalid. */
function sanitizeBody(raw: unknown): Omit<SavedRun, 'id' | 'createdAt'> | string {
  if (!isObj(raw)) return 'run is not an object';
  const { name, nodeCount, seed, packets, metrics } = raw;
  if (typeof name !== 'string' || name.trim() === '') return 'name must be a non-empty string';
  if (name.length > LIMITS.maxNameLength) return `name longer than ${LIMITS.maxNameLength}`;
  if (!isInt(nodeCount, LIMITS.minNodes, LIMITS.maxNodes)) return 'nodeCount out of range';
  if (!isInt(seed, 0, 0xffffffff)) return 'seed must be a uint32';
  if (!Array.isArray(packets) || packets.length > LIMITS.maxPackets) return 'packets invalid';
  const cleanPackets: SavedRun['packets'] = [];
  for (const p of packets) {
    if (!isObj(p)) return 'packet is not an object';
    const { source, destination, sizeKb } = p;
    if (!isInt(source, 1, nodeCount) || !isInt(destination, 1, nodeCount)) return 'packet node out of range';
    if (source === destination) return 'packet source equals destination';
    if (!isNum(sizeKb, 0) || sizeKb === 0) return 'packet sizeKb must be > 0';
    cleanPackets.push({ source, destination, sizeKb });
  }
  if (!isObj(metrics)) return 'metrics missing';
  const { totalPackets, averageLatencyMs, nodeTraffic } = metrics;
  if (!isInt(totalPackets, 0, Number.MAX_SAFE_INTEGER)) return 'metrics.totalPackets invalid';
  if (!isNum(averageLatencyMs, 0)) return 'metrics.averageLatencyMs invalid';
  if (!Array.isArray(nodeTraffic) || nodeTraffic.length !== nodeCount) return 'metrics.nodeTraffic length mismatch';
  if (!nodeTraffic.every((n) => isInt(n, 0, Number.MAX_SAFE_INTEGER))) return 'metrics.nodeTraffic invalid';
  return {
    name: name.trim(),
    nodeCount,
    seed,
    packets: cleanPackets,
    metrics: { totalPackets, averageLatencyMs, nodeTraffic: [...(nodeTraffic as number[])] },
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validDate(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 40) return undefined;
  const t = Date.parse(v);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

// ---- public API ----

export async function saveRun(run: Omit<SavedRun, 'id' | 'createdAt'>): Promise<SavedRun> {
  const body = sanitizeBody(run);
  if (typeof body === 'string') throw new StorageError('invalid', `Invalid run: ${body}`);
  const saved: SavedRun = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...body };
  await tx('readwrite', (s) => s.add(saved));
  return saved;
}

/** Newest first. */
export async function listRuns(): Promise<SavedRun[]> {
  const runs = await tx<SavedRun[]>('readonly', (s) => s.index('createdAt').getAll());
  return runs.reverse();
}

export function getRun(id: string): Promise<SavedRun | undefined> {
  return tx<SavedRun | undefined>('readonly', (s) => s.get(id));
}

export async function deleteRun(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
}

export async function exportRuns(): Promise<string> {
  return JSON.stringify({ version: EXPORT_VERSION, runs: await listRuns() }, null, 2);
}

/**
 * Imports runs from exportRuns() JSON. Throws StorageError('invalid') if the file itself is
 * malformed; individual invalid runs are skipped. Ids are kept unless missing, malformed or
 * already taken, in which case a fresh one is generated. Returns the number imported.
 */
export async function importRuns(json: string): Promise<number> {
  if (typeof json !== 'string' || json.length > LIMITS.maxImportChars)
    throw new StorageError('invalid', 'Import file is too large or not text');
  let doc: unknown;
  try {
    doc = JSON.parse(json);
  } catch (cause) {
    throw new StorageError('invalid', 'Import file is not valid JSON', { cause });
  }
  if (!isObj(doc) || doc.version !== EXPORT_VERSION || !Array.isArray(doc.runs))
    throw new StorageError('invalid', `Import file must be { "version": ${EXPORT_VERSION}, "runs": [...] }`);
  if (doc.runs.length > LIMITS.maxRunsPerImport)
    throw new StorageError('invalid', `Import file has more than ${LIMITS.maxRunsPerImport} runs`);

  const existing = new Set(await tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys()));
  const toAdd: SavedRun[] = [];
  for (const raw of doc.runs) {
    const body = sanitizeBody(raw);
    if (typeof body === 'string') continue;
    const r = raw as Record<string, unknown>;
    let id = typeof r.id === 'string' && UUID_RE.test(r.id) ? r.id.toLowerCase() : '';
    if (!id || existing.has(id)) id = crypto.randomUUID();
    existing.add(id);
    toAdd.push({ id, createdAt: validDate(r.createdAt) ?? new Date().toISOString(), ...body });
  }
  if (toAdd.length) await tx('readwrite', (s) => void toAdd.forEach((run) => s.add(run)));
  return toAdd.length;
}
