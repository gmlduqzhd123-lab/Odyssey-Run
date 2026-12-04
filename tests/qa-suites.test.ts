import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SUITES, LOCAL_ONLY} from '../scripts/qa-suites';

test('npm run qa and the CI workflow run the same browser checks', () => {
  const workflow = readFileSync('.github/workflows/pages.yml', 'utf8'),
    pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {scripts: Record<string, string>},
    inCi = new Set([...workflow.matchAll(/npm run (test:[a-z0-9-]+)/g)].map(m => m[1])),
    inQa = new Set(SUITES.map(s => s.script)),
    browser = Object.keys(pkg.scripts).filter(k => k.startsWith('test:') && !LOCAL_ONLY.includes(k));
  assert.deepEqual(
    [...inCi].filter(s => !inQa.has(s)),
    [],
    'in CI but not in scripts/qa-suites.ts',
  );
  assert.deepEqual(
    [...inQa].filter(s => !inCi.has(s)),
    [],
    'in scripts/qa-suites.ts but not in CI',
  );
  assert.deepEqual(
    browser.filter(s => !inQa.has(s)),
    [],
    'a test:* script in neither list',
  );
  for (const s of SUITES) assert.ok(pkg.scripts[s.script], `${s.name}: npm script ${s.script} exists`);
});
