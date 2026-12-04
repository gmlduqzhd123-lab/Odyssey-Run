import {spawn, spawnSync, type ChildProcess} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {SUITES, type Suite} from './qa-suites';
// Every browser check in one go, with the preview server started and stopped here (a server left
// over from an earlier session, or one that died midway, no longer breaks the run):
//   npm run qa                         build, then every suite (scripts/qa-suites.ts)
//   npm run qa -- --no-build           use the dist/ already built
//   npm run qa -- --jobs 2             two suites at a time (about half the time on 4+ cores)
//   npm run qa -- release simple       only the suites named
// Each suite's output goes to artifacts/qa-<name>.log; the summary is printed at the end and the
// exit code is 1 when any suite failed. The server is restarted if it stops answering.
const PORT = Number(process.env.QA_PORT || 4176),
  BASE = process.env.PAGES_BASE || '/Odyssey-Run/',
  URL = `http://localhost:${PORT}${BASE}`;
const args = process.argv.slice(2),
  build = !args.includes('--no-build'),
  jobsAt = args.indexOf('--jobs'),
  jobs = jobsAt >= 0 ? Math.max(1, Math.min(4, Number(args[jobsAt + 1]) || 1)) : 1,
  wanted = args.filter((a, i) => !a.startsWith('--') && i !== jobsAt + 1),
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
let server: ChildProcess | null = null,
  starting: Promise<void> | null = null;
async function launch() {
  if (await up()) return; // already serving this build (for example a dev's own preview)
  stop();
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
// Workers share one server: the first to find it down starts it, the others wait for that.
const ensure = () => (starting ??= launch().finally(() => (starting = null)));
function stop() {
  if (server?.pid)
    try {
      process.kill(-server.pid);
    } catch {}
  server = null;
}
process.on('exit', stop);
process.on('SIGINT', () => process.exit(130));
function run(s: Suite) {
  return new Promise<boolean>(done => {
    const child = spawn('npm', ['run', '-s', s.script], {env: {...env, ...s.env}}),
      out: Buffer[] = [];
    child.stdout.on('data', d => out.push(d));
    child.stderr.on('data', d => out.push(d));
    child.on('close', async code => {
      await writeFile(`artifacts/qa-${s.name}.log`, Buffer.concat(out));
      done(code === 0);
    });
  });
}
if (build && spawnSync('npm', ['run', 'build'], {stdio: 'inherit', env}).status !== 0) process.exit(1);
await mkdir('artifacts', {recursive: true});
// A suite that must follow another rides in the same queue entry, so they never overlap.
const queue: Suite[][] = [];
for (const s of chosen) {
  const lead = s.after ? queue.find(q => q.some(o => o.name === s.after)) : undefined;
  if (lead) lead.push(s);
  else queue.push([s]);
}
const results: {name: string; ok: boolean; seconds: number}[] = [];
try {
  await Promise.all(
    Array.from({length: jobs}, async () => {
      for (let group = queue.shift(); group; group = queue.shift())
        for (const s of group) {
          await ensure();
          const t = Date.now(),
            ok = await run(s),
            seconds = Math.round((Date.now() - t) / 1000);
          results.push({name: s.name, ok, seconds});
          console.log(`${ok ? '✓' : '✗'} ${s.name} (${seconds}s)`);
        }
    }),
  );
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
