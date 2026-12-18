import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Menu text (descriptions, buttons, notes) stays at 12px or more on every screen size: on phones
// and tablets the cqw-based sizes used to bottom out at 9–11px, too small for young readers.
// The run's HUD, the footer and decorative labels drawn on art keep their compact sizes.
const KEEP =
  /footer|ys-credit|\.edition|hud-caption|route-progress|run-details|#effects|adventure-hud|play-ui|\.control |countdown|progress-label|\.eyebrow|small-num|relic-kind|fleet-label/;
test('menu text has a 12px floor', () => {
  const small: string[] = [];
  let selector = '';
  readFileSync('src/style.css', 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (line.includes('{')) selector = line.trim();
      if (KEEP.test(selector)) return;
      if (/font-size: (\d|10|11)px|clamp\((\d|10|11)px,/.test(line)) small.push(`${i + 1}: ${selector} ${line.trim()}`);
    });
  assert.deepEqual(small, []);
});
test('the page description names all seven islands', () => {
  for (const f of ['index.html', 'public/manifest.webmanifest']) {
    const text = readFileSync(f, 'utf8');
    assert.match(text, /일곱 섬을 달려/, f);
    assert.doesNotMatch(text, /네 개의 섬/, f);
  }
});
