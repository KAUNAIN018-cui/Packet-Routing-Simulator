import { useEffect, useState, useSyncExternalStore } from 'react';
import { loadEngine, type LoadedEngine } from '@/engine';
import { PacketsPage } from '@/pages/PacketsPage';
import { RoutingPage } from '@/pages/RoutingPage';
import { RunsPage } from '@/pages/RunsPage';
import { SettingsPage, type Theme } from '@/pages/SettingsPage';
import { SimulatePage } from '@/pages/SimulatePage';
import { TopologyPage } from '@/pages/TopologyPage';
import { useSession } from '@/session';

const ROUTES = [
  { path: 'topology', label: 'Topology' },
  { path: 'routing', label: 'Routing table' },
  { path: 'packets', label: 'Packets' },
  { path: 'simulate', label: 'Simulation' },
  { path: 'runs', label: 'Saved runs' },
  { path: 'settings', label: 'Settings' },
] as const;
type RoutePath = (typeof ROUTES)[number]['path'];

function useHashRoute(): RoutePath {
  const hash = useSyncExternalStore(
    (cb) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); },
    () => location.hash,
  );
  const p = hash.replace(/^#\//, '');
  return ROUTES.find((r) => r.path === p)?.path ?? 'topology';
}

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('theme') as Theme | null) ?? 'system');
  useEffect(() => {
    if (theme === 'system') { delete document.documentElement.dataset.theme; localStorage.removeItem('theme'); }
    else { document.documentElement.dataset.theme = theme; localStorage.setItem('theme', theme); }
  }, [theme]);
  return [theme, setTheme] as const;
}

export function App() {
  const [loaded, setLoaded] = useState<LoadedEngine | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  useEffect(() => { loadEngine().then(setLoaded, (e) => setFatal(String(e))); }, []);

  if (fatal) return <div className="empty"><strong>The simulator failed to start</strong>{fatal}</div>;
  if (!loaded) return <div className="empty" aria-busy="true" style={{ minHeight: '100vh', justifyContent: 'center' }}><div className="spinner" />Loading engine…</div>;
  return <Shell loaded={loaded} />;
}

function Shell({ loaded }: { loaded: LoadedEngine }) {
  const route = useHashRoute();
  const api = useSession(loaded.engine);
  const [theme, setTheme] = useTheme();
  const isDev = loaded.engine.kind === 'dev';
  const label = ROUTES.find((r) => r.path === route)!.label;

  useEffect(() => {
    document.title = `${label} · Packet Routing Simulator`;
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [label]);

  return (
    <div className="shell">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <aside className="sidebar">
        <div className="brand">
          <strong>Packet Routing Simulator</strong>
          <span>Mesh network · Dijkstra · min-heap</span>
        </div>
        <nav className="nav" aria-label="Main">
          {ROUTES.map((r) => (
            <a key={r.path} href={`#/${r.path}`} aria-current={route === r.path ? 'page' : undefined}>
              {r.label}
              {r.path === 'packets' && api.session.queue.length > 0 && <span className="count" aria-label={`${api.session.queue.length} queued`}>{api.session.queue.length}</span>}
            </a>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className={`status ${isDev ? 'status-warn' : 'status-ok'}`}>{isDev ? 'Dev adapter (engine not built)' : 'C++ engine · WebAssembly'}</span>
          <span>{api.session.config.nodeCount} nodes · seed {api.session.config.seed}</span>
        </div>
      </aside>
      <main id="main" tabIndex={-1}>
        {isDev && (
          <div className="banner banner-warn" role="note">
            <strong>Engine not built — running the in-browser dev adapter</strong>
            The WebAssembly engine at <code>/engine/engine.js</code> could not be loaded ({loaded.loadError}). Results here come from a TypeScript stand-in for development, not the C++ engine.
          </div>
        )}
        {route === 'topology' && <TopologyPage session={api.session} />}
        {route === 'routing' && <RoutingPage session={api.session} />}
        {route === 'packets' && <PacketsPage api={api} />}
        {route === 'simulate' && <SimulatePage api={api} />}
        {route === 'runs' && <RunsPage api={api} />}
        {route === 'settings' && <SettingsPage api={api} theme={theme} onTheme={setTheme} />}
      </main>
    </div>
  );
}
