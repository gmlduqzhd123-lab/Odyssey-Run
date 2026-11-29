import {execSync} from 'node:child_process';
import {EN} from '../../src/i18n/en';
// Lists Korean text added since a base (default origin/main) that has no translation yet, to add
// to the newest tr*.py table: npx tsx scripts/i18n/missing.ts [base]
const base = process.argv[2] || 'origin/main',
  added = execSync(`git diff ${base} -U0 -- src ':!src/i18n'`, {encoding: 'utf8', maxBuffer: 1 << 26})
    .split('\n')
    .filter(l => l.startsWith('+') && !/^\+\s*\/\//.test(l));
const squash = (s: string) => s.replace(/\s+/g, ' ').trim(),
  have = new Set(Object.keys(EN).map(squash)),
  found = new Set<string>();
for (const line of added)
  for (const m of line.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g))
    for (let part of (m[1] ?? m[2] ?? '').split(/<[^>]+>/)) {
      part = part.replace(/\$\{[^}]*\}/g, '{x}').trim();
      if (/[가-힣]/.test(part)) found.add(squash(part));
    }
const missing = [...found].filter(s => !have.has(s));
console.log(missing.join('\n'));
console.error(`${found.size} found, ${missing.length} missing`);
