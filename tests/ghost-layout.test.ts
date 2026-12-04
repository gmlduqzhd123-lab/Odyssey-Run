import test from 'node:test';
import assert from 'node:assert/strict';
import {COURSE_LAYOUT, oldLayout, validateGhost} from '../src/storage/journal';
import {mergeResult, emptySave, courseGhost} from '../src/storage/save';

test('a ghost keeps the course layout it was run on, and one from an earlier layout gives way', () => {
  const ghost = {score: 100, duration: 2, samples: [0, 300, 600]};
  assert.equal(oldLayout(validateGhost(ghost, 1000)), true, 'saved before layouts were kept');
  assert.equal(oldLayout(validateGhost({...ghost, layout: COURSE_LAYOUT}, 1000)), false);
  assert.equal(validateGhost({...ghost, layout: 99}, 1000).layout, undefined, 'an unknown layout is dropped');
  const save = emptySave();
  save.courses['beach/classic'] = {...save.stages.beach, bestScore: 900, ghost: {...ghost, score: 900}};
  const run = {
    stage: 'beach',
    variant: 'classic',
    complete: false,
    score: 200,
    rating: 1,
    stars: 3,
    maps: [],
    distance: 600,
    hpLoss: 3,
    adventure: {
      stamps: [],
      stories: [],
      constellations: [],
      combos: [],
      routes: [],
      nearMisses: 0,
      evaded: 0,
      tricked: 0,
      ghost: {...ghost, score: 200, layout: COURSE_LAYOUT},
    },
  } as unknown as Parameters<typeof mergeResult>[1];
  const out = mergeResult(save, run);
  assert.equal(courseGhost(out, 'beach', 'classic')!.score, 200, 'a run on today’s course replaces the old ghost');
  assert.equal(
    mergeResult(out, {
      ...run,
      adventure: {...run.adventure!, ghost: {...ghost, score: 150, layout: COURSE_LAYOUT}},
    } as typeof run).courses['beach/classic']!.ghost!.score,
    200,
    'a lower score on the same layout keeps the better ghost',
  );
});
