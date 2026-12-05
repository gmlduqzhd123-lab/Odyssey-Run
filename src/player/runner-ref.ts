import type {Runner} from './runner';
// The run engine is loaded when an island is being prepared, not with the home screen: the start
// scripts stay small on a slow school connection. The app (and the course maker's check) reach it
// through here once loaded; node tests register it at once (tests/setup.ts).
let loaded: typeof Runner | null = null;
export const useRunner = (r: typeof Runner) => void (loaded = r);
export const runnerReady = () => loaded !== null;
export const loadRunner = () => (loaded ? Promise.resolve(loaded) : import('./runner').then(m => (loaded = m.Runner)));
export function runnerClass() {
  if (!loaded) throw Error('the run engine is not loaded yet');
  return loaded;
}
