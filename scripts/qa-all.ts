import {spawn, spawnSync, type ChildProcess} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
// Every browser check in one go, with the preview server started and stopped here (a server left
// over from an earlier session, or one that died midway, no longer breaks the run):
//   npm run qa                     build, then every suite
//   npm run qa -- --no-build       use the dist/ already built
//   npm run qa -- release simple   only the suites named (see SUITES below)
// Each suite's output goes to artifacts/qa-<name>.log; the summary is printed at the end and the
// exit code is 1 when any suite failed. The server is restarted if it stops answering.
const PORT = Number(process.env.QA_PORT || 4176),
  BASE = process.env.PAGES_BASE || '/Odyssey-Run/',
  URL = `http://localhost:${PORT}${BASE}`;
type Suite = {name: string; script: string; env?: Record<string, string>};
const SUITES: Suite[] = [
  {name: 'budget', script: 'test:budget'},
  {name: 'structures', script: 'test:structures'},
  {name: 'release', script: 'test:release'},
  {name: 'offline', script: 'test:offline'},
  {name: 'loading', script: 'test:loading'},
  {name: 'update', script: 'test:update'},
  {name: 'classroom', script: 'test:classroom'},
  {name: 'extras', script: 'test:extras'},
  {name: 'access', script: 'test:access'},
  {name: 'simple', script: 'test:simple'},
  {name: 'simple-en', script: 'test:simple', env: {QA_LANG: 'en'}},
  ...['ko', 'en', 'vi', 'zh', 'ru'].map(l => ({
    name: `i18n-${l}`,
    script: 'test:i18n',
    env: {QA_LANG: l === 'ko' ? '' : l},
  })),
  {name: 'layout', script: 'test:layout'},
];
const args = process.argv.slice(2),
  build = !args.includes('--no-build'),
  wanted = args.filter(a => !a.startsWith('--')),
  unknown = wanted.filter(w => !SUITES.some(s => s.name === w));
if (unknown.length) {
  console.error(`unknown suite: ${unknown.join(', ')} (one of ${SUITES.map(s => s.name).join(', ')})`);
  process.exit(2);
}
const chosen = wanted.length ? SUITES.filter(s => wanted.includes(s.name)) : SUITES;
const env = {
  ...process.env,
  QA_URL: URL,
  ...(process.env.QA_CHROMIUM_PATH || !existsSync('/opt/pw-browsers/chromium')
    ? {}
    : {QA_CHROMIUM_PATH: '/opt/pw-browsers/chromium'}),
};
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let server: ChildProcess | null = null;
async function start() {
  if (await up()) return; // already serving this build (for example a dev's own preview)
  server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: 'ignore',
    detached: true,
    env,
  });
  for (let i = 0; i < 100; i++) {
    if (await up()) return;
    await new Promise(r => setTimeout(r, 200));
  }
  throw Error(`the preview server did not answer at ${URL}`);
}
function stop() {
  if (server?.pid)
    try {
      process.kill(-server.pid);
    } catch {}
  server = null;
}
process.on('exit', stop);
process.on('SIGINT', () => process.exit(130));
if (build && spawnSync('npm', ['run', 'build'], {stdio: 'inherit', env}).status !== 0) process.exit(1);
await mkdir('artifacts', {recursive: true});
const results: {name: string; ok: boolean; seconds: number}[] = [];
try {
  for (const s of chosen) {
    await start();
    const t = Date.now();
    const r = spawnSync('npm', ['run', '-s', s.script], {
      env: {...env, ...s.env},
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
    await writeFile(`artifacts/qa-${s.name}.log`, (r.stdout ?? '') + (r.stderr ?? ''));
    results.push({name: s.name, ok: r.status === 0, seconds: Math.round((Date.now() - t) / 1000)});
    console.log(`${r.status === 0 ? '✓' : '✗'} ${s.name} (${results.at(-1)!.seconds}s)`);
  }
} finally {
  stop();
}
const failed = results.filter(r => !r.ok);
console.log(
  failed.length
    ? `\n${failed.length} of ${results.length} failed: ${failed.map(f => `${f.name} (artifacts/qa-${f.name}.log)`).join(', ')}`
    : `\nall ${results.length} suites passed`,
);
process.exit(failed.length ? 1 : 0);
