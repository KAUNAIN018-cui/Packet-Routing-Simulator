import { useCallback, useEffect, useRef, useState } from 'react';
import { MetricsPanel } from '@/components/Metrics';
import type { SessionApi } from '@/session';
import { deleteRun, exportRuns, getRun, importRuns, listRuns, type SavedRun } from '@/storage';
import { useToast } from '@/toast';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function RunsPage({ api }: { api: SessionApi }) {
  const toast = useToast();
  const [runs, setRuns] = useState<SavedRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<SavedRun | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => listRuns().then((r) => { setRuns(r); setError(null); }, (e) => setError(msg(e))), []);
  useEffect(() => { refresh(); }, [refresh]);

  async function view(id: string) {
    try {
      const r = await getRun(id);
      if (!r) { toast('That run no longer exists.', 'error'); return refresh(); }
      setOpen(r);
    } catch (e) { toast(`Could not open run: ${msg(e)}`, 'error'); }
  }
  async function remove(r: SavedRun) {
    if (!window.confirm(`Delete “${r.name}”? This cannot be undone.`)) return;
    try {
      await deleteRun(r.id);
      if (open?.id === r.id) setOpen(null);
      toast('Run deleted.');
      refresh();
    } catch (e) { toast(`Could not delete run: ${msg(e)}`, 'error'); }
  }
  async function doExport() {
    try {
      const blob = new Blob([await exportRuns()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `packet-sim-runs-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { toast(`Export failed: ${msg(e)}`, 'error'); }
  }
  async function doImport(file: File) {
    try {
      const n = await importRuns(await file.text());
      toast(`Imported ${n} run${n === 1 ? '' : 's'}.`);
      refresh();
    } catch (e) { toast(`Import failed: ${msg(e)}`, 'error'); }
  }
  function replay(r: SavedRun) {
    const errors = api.load({ nodeCount: r.nodeCount, seed: r.seed }, r.packets);
    if (errors.length) toast(`${errors.length} packet(s) could not be re-queued: ${errors[0]}`, 'error');
    else toast(`Loaded topology and ${r.packets.length} packet(s). Run the simulation to replay.`);
    location.hash = '#/simulate';
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Saved runs</h1>
          <p>Runs are stored in this browser (IndexedDB). Export them as JSON to keep a copy or move them to another browser.</p>
        </div>
        <div className="row">
          <input ref={fileRef} type="file" accept="application/json,.json" className="visually-hidden" tabIndex={-1} aria-hidden="true"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) doImport(f); }} />
          <button className="btn" type="button" onClick={() => fileRef.current?.click()} disabled={!!error}>Import JSON</button>
          <button className="btn" type="button" onClick={doExport} disabled={!runs?.length}>Export JSON</button>
        </div>
      </header>

      {error ? (
        <div className="banner banner-error" role="alert"><strong>Saved runs are unavailable</strong>{error}</div>
      ) : runs === null ? (
        <div className="card empty" aria-busy="true"><div className="spinner" />Loading saved runs…</div>
      ) : runs.length === 0 ? (
        <div className="card empty"><strong>No saved runs yet</strong>Run a simulation and press “Save run” to keep its metrics here.<a className="btn" href="#/simulate">Open simulation</a></div>
      ) : (
        <div className="grid-2">
          <section className="card" aria-labelledby="runs-h">
            <div className="card-head"><h2 id="runs-h">{runs.length} run{runs.length === 1 ? '' : 's'}</h2></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Name</th><th>Saved</th><th className="num">Avg ms</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id} aria-selected={open?.id === r.id}>
                      <td><button type="button" className="btn btn-sm" onClick={() => view(r.id)} aria-label={`View ${r.name}`}>{r.name}</button></td>
                      <td className="muted">{new Date(r.createdAt).toLocaleString()}</td>
                      <td className="num">{r.metrics.averageLatencyMs.toFixed(1)}</td>
                      <td><button type="button" className="btn btn-sm btn-danger" onClick={() => remove(r)} aria-label={`Delete ${r.name}`}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card" aria-labelledby="run-detail-h">
            {open ? (
              <>
                <div className="card-head">
                  <h2 id="run-detail-h">{open.name}</h2>
                  <button className="btn btn-primary btn-sm" type="button" onClick={() => replay(open)}>Load into simulator</button>
                </div>
                <p className="muted" style={{ marginBottom: 'var(--sp-3)' }}>{open.nodeCount} nodes · seed <code>{open.seed}</code> · {open.packets.length} packets</p>
                <MetricsPanel metrics={open.metrics} />
              </>
            ) : (
              <div className="empty" id="run-detail-h"><strong>Select a run</strong>Its metrics and bottleneck chart appear here.</div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
