import test from 'node:test';
import assert from 'node:assert/strict';
import {firstRunGuide} from '../src/levels/first-run';
import {getCourse} from '../src/levels/variants';
import {missionsFor, dynamicsFor} from '../src/levels/play-dynamics';
import {gateFor} from '../src/levels/play-extras';
import {STAGES} from '../src/levels/courses';
import {starChecklist, comboLabel} from '../src/ui/play-extras-view';
import {SIMPLE_KEY, setSimpleAllowed, simpleAllowed} from '../src/storage/simple-mode';

test('처음 모드 captions come after the course hints, in order, and end before the next starts', () => {
  for (const stage of STAGES) {
    const course = getCourse(stage, 'classic'),
      d = dynamicsFor(course, gateFor(course, 'x')),
      guide = firstRunGuide(course, {
        springs: d.spring === null ? [] : [d.spring],
        ropes: d.rope === null ? [] : [d.rope],
        missions: missionsFor(course, STAGES.indexOf(stage)),
      });
    assert.ok(guide.length >= 3, stage);
    for (const [i, c] of guide.entries()) {
      assert.ok(c.x >= 3300 && c.until > c.x, `${stage} ${c.text}`);
      if (i) assert.ok(c.x >= guide[i - 1].x);
    }
    assert.ok(
      guide.some(c => c.text.includes('지도 조각')),
      stage,
    );
  }
});
test('the result stars read as a checklist, and the combo loses its multiplier in 처음 모드', () => {
  const html = starChecklist({complete: true, stars: 40, hpLoss: 0});
  assert.equal((html.match(/class="ok"/g) ?? []).length, 2);
  assert.ok(html.includes('별 70개 모으기'));
  assert.equal(comboLabel(12), '콤보 12 ×1.5');
  assert.equal(comboLabel(12, true), '🔥 콤보 12');
  assert.equal(comboLabel(0, true), '');
});
test('처음 모드 is on unless a teacher turns it off for the device', () => {
  const m = new Map<string, string>(),
    s = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  assert.equal(simpleAllowed(s), true);
  setSimpleAllowed(s, false);
  assert.equal(m.get(SIMPLE_KEY), 'off');
  assert.equal(simpleAllowed(s), false);
  setSimpleAllowed(s, true);
  assert.equal(simpleAllowed(s), true);
  assert.equal(simpleAllowed(null), true);
});
