import test from 'node:test';
import assert from 'node:assert/strict';
import {Runner} from '../src/player/runner';
import {routeInputs} from '../src/levels/route-inputs';
import {STAGES, type StageId} from '../src/levels/courses';
import {VARIANTS, type VariantId} from '../src/levels/course-ids';
import {gateFor} from '../src/levels/play-extras';
import {dynamicsFor} from '../src/levels/play-dynamics';
import {C} from '../src/config';

function play(stage: StageId, variant: VariantId, route: 'upper' | 'lower', extras: boolean) {
  const r = new Runner(stage, 'maps', variant);
  r.state = 'playing';
  const input = routeInputs(stage, route, true, variant);
  if (extras) {
    const d = dynamicsFor(r.course, gateFor(r.course, 'x'));
    r.springs = d.spring === null ? [] : [d.spring];
    r.ropes = d.rope === null ? [] : [d.rope];
  }
  let i = 0;
  while (r.state === 'playing' && r.time < 120) {
    while (i < input.jumps.length && r.x >= input.jumps[i]) {
      r.jump();
      i++;
    }
    r.slide(input.slides.some(s => r.x >= s.start && r.x < s.end));
    r.tick();
  }
  return r;
}

test('every star of every island course lies on the high or the low route, also where a spring is placed', () => {
  for (const stage of STAGES)
    for (const variant of VARIANTS)
      for (const extras of [false, true]) {
        const up = play(stage, variant, 'upper', extras),
          low = play(stage, variant, 'lower', extras),
          // On the spring the flight catches the stars below, and no spring stands just before a high
          // star, so landing on it skips none.
          got = new Set([...up.collected, ...low.collected]),
          missed = up.course.items.filter(i => i.kind === 'star' && !got.has(i.id));
        assert.equal(up.state, 'success', `${stage}/${variant}`);
        assert.equal(low.state, 'success', `${stage}/${variant}`);
        assert.deepEqual(
          missed.map(s => s.id),
          [],
          `${stage}/${variant}${extras ? ' with spring and rope' : ''}`,
        );
      }
});

test('a jump is as high after ducking as standing, and one pressed under a low gate fires as it ends', () => {
  const peak = (duck: boolean) => {
    const r = new Runner('beach');
    r.state = 'playing';
    r.invincible = 99;
    r.x = 400;
    for (let i = 0; i < 30; i++) r.tick();
    if (duck) {
      r.slide(true);
      for (let i = 0; i < 20; i++) r.tick();
    }
    r.jump();
    let top = r.y;
    for (let i = 0; i < 90; i++) {
      r.tick();
      top = Math.min(top, r.y);
    }
    return C.ground - top;
  };
  assert.equal(peak(true), peak(false));
  // Ducking under a gate, the jump is pressed early: it is kept and fires once the hero can stand.
  const r = new Runner('beach');
  r.state = 'playing';
  r.invincible = 99;
  const gate = r.course.obstacles.find(o => o.kind === 'gate')!;
  r.x = gate.x + 20;
  r.slide(true);
  r.tick();
  r.jump();
  for (let i = 0; i < 60 && r.grounded; i++) r.tick();
  assert.equal(r.grounded, false, 'the jump fired');
  assert.ok(r.x >= gate.x + gate.w - 40, 'not before the gate ended');
});

test('every star of an endless or shuffled voyage lies on the low route, for every pair of sections', async () => {
  const {buildEndless} = await import('../src/levels/endless');
  // One order that has every section followed by every other once (an Euler circuit over the 30
  // ordered pairs), and each section alone (the intro before it and the end after it).
  const pairs = new Map([0, 1, 2, 3, 4, 5].map(a => [a, [0, 1, 2, 3, 4, 5].filter(b => b !== a)])),
    stack = [0],
    circuit: number[] = [];
  while (stack.length) {
    const top = stack.at(-1)!,
      next = pairs.get(top)!;
    if (next.length) stack.push(next.shift()!);
    else circuit.unshift(stack.pop()!);
  }
  assert.equal(circuit.length, 31, 'every ordered pair once');
  const orders = [circuit, ...[0, 1, 2, 3, 4, 5].map(k => [k])];
  for (const stage of STAGES)
    for (const order of orders) {
      const course = buildEndless(stage, 'pairs', order.length, order),
        r = new Runner(stage, 'maps', 'classic', course);
      r.state = 'playing';
      r.invincible = 1e9;
      const input = routeInputs(stage, 'lower', false, 'classic', course);
      let i = 0;
      while (r.state === 'playing' && r.x < course.length!) {
        while (i < input.jumps.length && r.x >= input.jumps[i]) {
          r.jump();
          i++;
        }
        r.slide(input.slides.some(s => r.x >= s.start && r.x < s.end));
        r.tick();
      }
      const missed = course.items.filter(s => s.kind === 'star' && !r.collected.has(s.id)).map(s => s.id);
      assert.deepEqual(missed, [], `${stage} ${order.join('')} (run npm run stars:align after changing a course)`);
    }
});
