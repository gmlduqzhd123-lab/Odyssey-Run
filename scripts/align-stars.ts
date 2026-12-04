import {writeFileSync} from 'node:fs';
import {execSync} from 'node:child_process';
import './check-routes';
import {Runner} from '../src/player/runner';
import {routeInputs} from '../src/levels/route-inputs';
import {STAGES, type StageId} from '../src/levels/courses';
import {VARIANTS, courseKey, type VariantId} from '../src/levels/course-ids';
import {getCourse, SECTION_START, SECTION_WIDTH} from '../src/levels/variants';
import {ADVENTURE_PLANS} from '../src/levels/adventure';
import {gateFor} from '../src/levels/play-extras';
import {dynamicsFor} from '../src/levels/play-dynamics';
// The harbor stretch every course of an island shares.
const SECTION_END = 22400;
import {STAR_PATHS, STAR_SEAMS} from '../src/levels/star-paths';
import {buildEndless} from '../src/levels/endless';
// Stars on the hero's way: plays each island course along its high and low route (the authored
// inputs a player follows) and moves any star neither route collects onto the nearer route's
// actual path at that x (its height only; the trails keep their spacing). Repeats until every star
// is collected, then writes src/levels/star-paths.ts. Run after changing a course:
//   npx tsx scripts/align-stars.ts
type Route = 'upper' | 'lower';
function play(stage: StageId, variant: VariantId, route: Route, spring = false) {
  const r = new Runner(stage, 'maps', variant);
  r.state = 'playing';
  // An ordinary island run also has its spring and rope (placed by the app at the start).
  if (spring) {
    const d = dynamicsFor(r.course, gateFor(r.course, 'x'));
    r.springs = d.spring === null ? [] : [d.spring];
    r.ropes = d.rope === null ? [] : [d.rope];
  }
  // Hits would bounce the hero off the route; the path, not the damage, is what counts here.
  r.invincible = 1e9;
  const input = routeInputs(stage, route, true, variant);
  const path = new Map<number, number>();
  let i = 0;
  while (r.state === 'playing' && r.time < 120) {
    while (i < input.jumps.length && r.x >= input.jumps[i]) {
      r.jump();
      i++;
    }
    r.slide(input.slides.some(s => r.x >= s.start && r.x < s.end));
    const from = Math.round(r.x / 5) * 5;
    r.tick();
    // The middle of the hero's body at each 5 px of the course (every slot it passed this step).
    for (let x = from; x <= Math.round(r.x / 5) * 5; x += 5) path.set(x, r.y - (r.sliding ? 15 : 32));
  }
  return {got: new Set([...r.collected]), path, course: r.course};
}
const table: Record<string, Record<string, number>> = structuredClone(STAR_PATHS);
for (let round = 1; round <= 6; round++) {
  let moved = 0,
    left = 0;
  for (const stage of STAGES) {
    // The intro and the harbor are the same on all three courses of an island: a star there gets
    // one height for all of them (the middle of the three paths).
    const shared = new Map<string, number[]>(),
      runs = VARIANTS.map(variant => ({
        variant,
        up: play(stage, variant, 'upper'),
        low: play(stage, variant, 'lower'),
      }));
    for (const {variant, up, low} of runs) {
      const key = courseKey(stage, variant);
      for (const star of up.course.items.filter(s => s.kind === 'star')) {
        const fixed = star.x < SECTION_START || star.x >= SECTION_END;
        const differs = new Set(VARIANTS.map(v => getCourse(stage, v).items.find(i => i.id === star.id)!.y)).size > 1;
        if (fixed && (differs || runs.some(r => !r.up.got.has(star.id) && !r.low.got.has(star.id)))) {
          const at = Math.round(star.x / 5) * 5,
            ys = [up.path.get(at), low.path.get(at)].filter((v): v is number => v !== undefined);
          if (ys.length)
            (shared.get(star.id) ?? shared.set(star.id, []).get(star.id)!).push(
              ys.sort((p, q) => Math.abs(p - star.y) - Math.abs(q - star.y))[0],
            );
          continue;
        }
        if (fixed || up.got.has(star.id) || low.got.has(star.id)) continue;
        left++;
        const at = Math.round(star.x / 5) * 5,
          a = up.path.get(at),
          b = low.path.get(at),
          // The route whose path passes nearer the star's own height (high stars stay high).
          y = [a, b]
            .filter((v): v is number => v !== undefined)
            .sort((p, q) => Math.abs(p - star.y) - Math.abs(q - star.y))[0];
        if (y === undefined) continue;
        star.y = Math.round(y);
        (table[key] ??= {})[star.id] = star.y;
        moved++;
      }
    }
    for (const [id, ys] of shared) {
      const y = Math.round(ys.reduce((n, v) => n + v, 0) / ys.length);
      left++;
      for (const variant of VARIANTS) {
        const star = getCourse(stage, variant).items.find(i => i.id === id)!;
        if (star.y === y) continue;
        star.y = y;
        (table[courseKey(stage, variant)] ??= {})[id] = y;
        moved++;
      }
    }
  }
  console.log(`round ${round}: ${left} stars off the routes, ${moved} moved`);
  if (!left) break;
}
// A star a spring's flight carries the hero past (high, just after it) moves to a height both the
// plain run and the run with the spring reach, where there is one.
for (const stage of STAGES)
  for (const variant of VARIANTS) {
    const key = courseKey(stage, variant),
      runs = () => [
        play(stage, variant, 'upper'),
        play(stage, variant, 'lower'),
        play(stage, variant, 'upper', true),
        play(stage, variant, 'lower', true),
      ];
    let all = runs();
    const missedWithSpring = all[0].course.items.filter(
      s => s.kind === 'star' && !all[2].got.has(s.id) && !all[3].got.has(s.id),
    );
    for (const star of missedWithSpring) {
      const at = Math.round(star.x / 5) * 5,
        before = star.y,
        tries = [all[2].path.get(at), all[3].path.get(at)].filter((v): v is number => v !== undefined);
      let fixed = false;
      for (const y of [...tries, ...tries.map(t => (t + before) / 2)]) {
        star.y = Math.round(y);
        all = runs();
        const plain = all[0].got.has(star.id) || all[1].got.has(star.id),
          sprung = all[2].got.has(star.id) || all[3].got.has(star.id),
          others = all[0].course.items.every(s => s.kind !== 'star' || all[0].got.has(s.id) || all[1].got.has(s.id));
        if (plain && sprung && others) {
          (table[key] ??= {})[star.id] = star.y;
          fixed = true;
          break;
        }
      }
      if (!fixed) star.y = before;
      console.log(`${key} ${star.id}: ${fixed ? 'moved to ' + star.y : 'no height fits both, kept'}`);
    }
  }
// Endless and shuffled voyages have no high route and no maps: the classic course played that way
// (low route, no maps, no branch) gives the height of every star it would pass by.
const lower: Record<string, Record<string, number>> = {};
for (const stage of STAGES) {
  const base = getCourse(stage, 'classic'),
    course = {
      ...base,
      items: base.items.filter(i => i.kind !== 'map'),
      adventure: {
        ...ADVENTURE_PLANS[stage],
        branch: {...ADVENTURE_PLANS[stage].branch, start: 1e7, end: 1e7 + 1},
        constellations: [],
        stories: [],
      },
    },
    r = new Runner(stage, 'maps', 'classic', course);
  r.state = 'playing';
  r.invincible = 1e9;
  const input = routeInputs(stage, 'lower', false, 'classic', course),
    path = new Map<number, number>();
  let i = 0;
  while (r.state === 'playing' && r.time < 120) {
    while (i < input.jumps.length && r.x >= input.jumps[i]) {
      r.jump();
      i++;
    }
    r.slide(input.slides.some(z => r.x >= z.start && r.x < z.end));
    const from = Math.round(r.x / 5) * 5;
    r.tick();
    for (let x = from; x <= Math.round(r.x / 5) * 5; x += 5) path.set(x, r.y - (r.sliding ? 15 : 32));
  }
  for (const star of course.items.filter(s => s.kind === 'star'))
    if (!r.collected.has(star.id)) {
      const y = path.get(Math.round(star.x / 5) * 5);
      if (y !== undefined) (lower[stage] ??= {})[star.id] = Math.round(y);
    }
}
// Endless and shuffled voyages join the sections in a new order every day. Where two meet, the
// hero's way depends on both: every pair (and the intro before a section, the end after it) is
// played along the low route, and each star there it misses takes the height the hero passes.
for (const k of Object.keys(STAR_SEAMS)) delete STAR_SEAMS[k];
const seams: Record<string, Record<string, Record<string, number>>> = {};
const SECTIONS = 6;
for (const stage of STAGES) {
  const orders: {order: number[]; pairs: string[]}[] = [];
  for (let b = 0; b < SECTIONS; b++) {
    orders.push({order: [b], pairs: [`i>${b}`, `${b}>e`]});
    for (let a = 0; a < SECTIONS; a++) if (a !== b) orders.push({order: [a, b], pairs: [`${a}>${b}`]});
  }
  for (const {order, pairs} of orders) {
    const course = buildEndless(stage, 'seams', order.length, order),
      r = new Runner(stage, 'maps', 'classic', course);
    r.state = 'playing';
    r.invincible = 1e9;
    const input = routeInputs(stage, 'lower', false, 'classic', course),
      path = new Map<number, number>();
    let i = 0;
    while (r.state === 'playing' && r.x < (course.length ?? 0)) {
      while (i < input.jumps.length && r.x >= input.jumps[i]) {
        r.jump();
        i++;
      }
      r.slide(input.slides.some(z => r.x >= z.start && r.x < z.end));
      const from = Math.round(r.x / 5) * 5;
      r.tick();
      for (let x = from; x <= Math.round(r.x / 5) * 5; x += 5) path.set(x, r.y - (r.sliding ? 15 : 32));
    }
    for (const star of course.items) {
      const [base, copy] = star.id.split('~');
      if (star.kind !== 'star' || !copy || r.collected.has(star.id)) continue;
      const at = Number(copy.slice(1)),
        k = order[at],
        first = star.x - (SECTION_START + at * SECTION_WIDTH) < SECTION_WIDTH / 2,
        pair = first ? `${order[at - 1] ?? 'i'}>${k}` : `${k}>${order[at + 1] ?? 'e'}`,
        y = path.get(Math.round(star.x / 5) * 5);
      if (!pairs.includes(pair) || y === undefined) continue;
      ((seams[stage] ??= {})[pair] ??= {})[base] = Math.round(y);
    }
  }
}
const body = Object.entries(table)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(
    ([key, stars]) =>
      `  '${key}': {${Object.entries(stars)
        .sort(([a], [b]) => a.localeCompare(b, 'en', {numeric: true}))
        .map(([id, y]) => `'${id}': ${y}`)
        .join(', ')}},`,
  )
  .join('\n');
writeFileSync(
  'src/levels/star-paths.ts',
  `// Generated by scripts/align-stars.ts: the height of each star moved onto the hero's way (high
// or low route) so that every star can be collected by following a route. Do not edit by hand.
export const STAR_PATHS: Record<string, Record<string, number>> = {\n${body}\n};
// Heights for endless and shuffled voyages (no high route, no maps): stars the low route would miss.
export const STAR_LOWER: Record<string, Record<string, number>> = ${JSON.stringify(lower)};
// Endless and shuffled voyages: heights for stars where two sections meet, per pair of sections.
export const STAR_SEAMS: Record<string, Record<string, Record<string, number>>> = ${JSON.stringify(seams)};\n`,
);
execSync('npx prettier --write src/levels/star-paths.ts');
