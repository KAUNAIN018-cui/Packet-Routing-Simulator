// shortcut: placeholder for `@/storage` until web/src/storage/ (Storage stream) is merged.
// vite.config.ts and tsconfig.json resolve `@/storage` here only when that folder is missing.
// Delete this folder after the merge. Every call rejects so the UI shows its error state.
export interface SavedRun {
  id: string;
  createdAt: string;
  name: string;
  nodeCount: number;
  seed: number;
  packets: { source: number; destination: number; sizeKb: number }[];
  metrics: { totalPackets: number; averageLatencyMs: number; nodeTraffic: number[] };
}
const missing = () => Promise.reject(new Error('Storage module not available in this build'));
export const saveRun = (run: Omit<SavedRun, 'id' | 'createdAt'>): Promise<SavedRun> => (void run, missing());
export const listRuns = (): Promise<SavedRun[]> => missing();
export const getRun = (id: string): Promise<SavedRun | undefined> => (void id, missing());
export const deleteRun = (id: string): Promise<void> => (void id, missing());
export const exportRuns = (): Promise<string> => missing();
export const importRuns = (json: string): Promise<number> => (void json, missing());
