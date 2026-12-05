import { useState, type FormEvent } from 'react';
import type { EnqueueResult } from '@/engine';

interface Props {
  nodeCount: number;
  disabled?: boolean;
  onEnqueue(source: number, destination: number, sizeKb: number): EnqueueResult;
  onSuccess?(msg: string): void;
}
type Errors = Partial<Record<'source' | 'destination' | 'size', string>>;

export function validatePacket(nodeCount: number, source: string, destination: string, size: string): Errors {
  const e: Errors = {};
  const node = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
  const s = node(source), d = node(destination);
  if (!source.trim()) e.source = 'Choose a source node.';
  else if (!(s >= 1 && s <= nodeCount)) e.source = `Must be a node from 1 to ${nodeCount}.`;
  if (!destination.trim()) e.destination = 'Choose a destination node.';
  else if (!(d >= 1 && d <= nodeCount)) e.destination = `Must be a node from 1 to ${nodeCount}.`;
  else if (s === d) e.destination = 'Destination must differ from the source.';
  if (!size.trim()) e.size = 'Enter a size in KB.';
  else if (!/^\d+$/.test(size.trim()) || Number(size) <= 0) e.size = 'Size must be a whole number greater than 0.';
  else if (Number(size) > 1_000_000) e.size = 'Size must be at most 1,000,000 KB.';
  return e;
}

export function EnqueueForm({ nodeCount, disabled, onEnqueue, onSuccess }: Props) {
  const [source, setSource] = useState('');
  const [destination, setDestination] = useState('');
  const [size, setSize] = useState('64');
  const [errors, setErrors] = useState<Errors>({});
  const [engineError, setEngineError] = useState<string | null>(null);
  const nodes = Array.from({ length: nodeCount }, (_, i) => i + 1);

  function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validatePacket(nodeCount, source, destination, size);
    setErrors(e);
    setEngineError(null);
    if (Object.keys(e).length) return;
    const r = onEnqueue(Number(source), Number(destination), Number(size));
    if (!r.ok) return setEngineError(r.error);
    onSuccess?.(`Queued ${size} KB from node ${source} to node ${destination}.`);
  }

  const field = (id: 'source' | 'destination' | 'size') => ({
    id: `pkt-${id}`,
    'aria-invalid': errors[id] ? true : undefined,
    'aria-describedby': errors[id] ? `pkt-${id}-err` : undefined,
  });

  return (
    <form onSubmit={submit} noValidate aria-label="Enqueue packet">
      <div className="form-grid">
        <div className="field">
          <label htmlFor="pkt-source">Source</label>
          <select {...field('source')} value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Select…</option>
            {nodes.map((n) => <option key={n} value={n}>Node {n}</option>)}
          </select>
          {errors.source && <span className="error" id="pkt-source-err">{errors.source}</span>}
        </div>
        <div className="field">
          <label htmlFor="pkt-destination">Destination</label>
          <select {...field('destination')} value={destination} onChange={(e) => setDestination(e.target.value)}>
            <option value="">Select…</option>
            {nodes.map((n) => <option key={n} value={n}>Node {n}</option>)}
          </select>
          {errors.destination && <span className="error" id="pkt-destination-err">{errors.destination}</span>}
        </div>
        <div className="field">
          <label htmlFor="pkt-size">Size (KB)</label>
          <input {...field('size')} inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} />
          {errors.size && <span className="error" id="pkt-size-err">{errors.size}</span>}
        </div>
      </div>
      {engineError && (
        <div className="banner banner-error" role="alert" style={{ marginTop: 'var(--sp-3)', marginBottom: 0 }}>
          <strong>Engine rejected the packet</strong>
          {engineError}
        </div>
      )}
      <div className="row" style={{ marginTop: 'var(--sp-3)' }}>
        <button className="btn btn-primary" type="submit" disabled={disabled}>Enqueue packet</button>
      </div>
    </form>
  );
}
