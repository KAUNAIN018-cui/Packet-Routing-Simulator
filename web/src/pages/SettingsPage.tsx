import { useState, type FormEvent } from 'react';
import { MAX_NODES, MIN_NODES } from '@/engine';
import type { SessionApi } from '@/session';
import { useToast } from '@/toast';

export type Theme = 'system' | 'light' | 'dark';

interface Props { api: SessionApi; theme: Theme; onTheme(t: Theme): void }

export function SettingsPage({ api, theme, onTheme }: Props) {
  const toast = useToast();
  const { config } = api.session;
  const [nodes, setNodes] = useState(String(config.nodeCount));
  const [seed, setSeed] = useState(String(config.seed));
  const nodesErr = /^\d+$/.test(nodes) && +nodes >= MIN_NODES && +nodes <= MAX_NODES ? null : `Enter a whole number from ${MIN_NODES} to ${MAX_NODES}.`;
  const seedErr = /^\d+$/.test(seed) && +seed <= 0xffffffff ? null : 'Enter a whole number from 0 to 4294967295.';
  const [touched, setTouched] = useState(false);

  function apply(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (nodesErr || seedErr) return;
    api.configure({ nodeCount: +nodes, seed: +seed });
    toast(`New topology: ${nodes} nodes, seed ${seed}. Queue and metrics cleared.`);
  }

  return (
    <>
      <header className="page-head">
        <div><h1>Settings</h1><p>The same node count and seed always produce the same topology.</p></div>
      </header>
      <div className="stack" style={{ maxWidth: 640 }}>
        <section className="card" aria-labelledby="topo-h">
          <div className="card-head"><h2 id="topo-h">Topology</h2></div>
          <form onSubmit={apply} noValidate>
            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <div className="field">
                <label htmlFor="set-nodes">Node count</label>
                <input id="set-nodes" inputMode="numeric" value={nodes} onChange={(e) => setNodes(e.target.value)} aria-invalid={touched && !!nodesErr} aria-describedby="set-nodes-hint" />
                <span id="set-nodes-hint" className={touched && nodesErr ? 'error' : 'hint'}>{touched && nodesErr ? nodesErr : `${MIN_NODES}–${MAX_NODES} nodes`}</span>
              </div>
              <div className="field">
                <label htmlFor="set-seed">Seed</label>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input id="set-seed" inputMode="numeric" value={seed} onChange={(e) => setSeed(e.target.value)} aria-invalid={touched && !!seedErr} aria-describedby="set-seed-hint" />
                  <button className="btn" type="button" onClick={() => setSeed(String(crypto.getRandomValues(new Uint32Array(1))[0]))}>Random</button>
                </div>
                <span id="set-seed-hint" className={touched && seedErr ? 'error' : 'hint'}>{touched && seedErr ? seedErr : 'Unsigned 32-bit integer'}</span>
              </div>
            </div>
            <div className="row" style={{ marginTop: 'var(--sp-4)' }}>
              <button className="btn btn-primary" type="submit">Apply</button>
              <button className="btn" type="button" onClick={() => { api.reset(); toast('Queue and metrics cleared.'); }}>Reset current topology</button>
            </div>
          </form>
        </section>
        <section className="card" aria-labelledby="theme-h">
          <div className="card-head"><h2 id="theme-h">Appearance</h2></div>
          <div className="seg" role="group" aria-labelledby="theme-h">
            {(['system', 'light', 'dark'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={theme === t} onClick={() => onTheme(t)}>{t[0]!.toUpperCase() + t.slice(1)}</button>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
