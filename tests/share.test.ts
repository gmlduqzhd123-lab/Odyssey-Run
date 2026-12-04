import test from 'node:test';
import {qrSvg} from '../src/systems/qr';
import assert from 'node:assert/strict';
import {COURSE_LAYOUT} from '../src/storage/journal';
import {
  encodeLink,
  decodeLink,
  linkUrl,
  parseLinkText,
  packSteps,
  unpackSteps,
  toBase64Url,
  fromBase64Url,
  type RivalLink,
  NEWER,
} from '../src/systems/share';
import {Runner} from '../src/player/runner';

const ghostRun = () => {
  const r = new Runner('beach');
  r.state = 'playing';
  for (let i = 0; i < 60 * 40 && r.state === 'playing'; i++) {
    if (i % 25 === 0) r.jump();
    r.tick();
  }
  return r;
};

test('base64url and 9-bit step packing round-trip', () => {
  for (const bytes of [[], [0], [1, 2], [255, 254, 253], [0, 128, 7, 9]])
    assert.deepEqual([...fromBase64Url(toBase64Url(new Uint8Array(bytes)))], bytes);
  const samples = [0, 320, 641, 641, 900, 1226];
  assert.deepEqual(unpackSteps(packSteps(samples), samples.length - 1), samples);
  assert.throws(() => packSteps([0, 600]));
  assert.throws(() => fromBase64Url('a'));
});

test('a real run ghost survives the share link, including a Korean name', () => {
  const r = ghostRun();
  const ghost = {score: r.points, duration: r.time, samples: r.trace.slice(0, Math.floor(r.time) + 1)};
  const link: RivalLink = {kind: 'ghost', name: '지우', stage: 'beach', variant: 'remix-a', score: r.points, ghost};
  const url = linkUrl(link, 'https://example.org/Odyssey-Run/#old');
  assert.ok(url.startsWith('https://example.org/Odyssey-Run/#g=g2.'));
  assert.ok(url.length < 400, 'fits a phone-scannable QR: ' + url.length);
  const back = parseLinkText(url) as RivalLink;
  assert.equal(back.name, '지우');
  assert.equal(back.variant, 'remix-a');
  assert.equal(back.score, r.points);
  assert.deepEqual(back.ghost.samples, ghost.samples);
  assert.equal(back.ghost.layout, COURSE_LAYOUT, 'the code carries the course layout');
  assert.ok(qrSvg(url).startsWith('<svg'));
  // An older g1 code still opens, its layout unknown; a code from a newer game asks for an update.
  const code = url.split('#g=')[1],
    body = code.split('.').slice(0, -2).join('.').replace(/^g2/, 'g1'),
    reseal = (b: string) => {
      let h = 7;
      for (const c of b) h = (h * 31 + c.charCodeAt(0)) % 997;
      return `${b}.${h.toString(36)}`;
    };
  const old = decodeLink(reseal(body)) as RivalLink;
  assert.equal(old.ghost.layout, undefined);
  assert.deepEqual(old.ghost.samples, ghost.samples);
  assert.throws(() => decodeLink(reseal(body.replace(/^g1/, 'g2') + '.' + (COURSE_LAYOUT + 1))), /새 버전/);
  assert.throws(() => decodeLink(reseal('g9.beach')), /새 버전/);
});

test('contest and result codes round-trip and reject tampering or nonsense', () => {
  const contest = {
    kind: 'contest',
    id: 'abc123',
    title: '3반 대회',
    stage: 'cave',
    variant: 'classic',
    assist: false,
  } as const;
  assert.deepEqual(decodeLink(encodeLink(contest)), contest);
  const result = {
    kind: 'result',
    contest: 'abc123',
    name: '민준',
    score: 3210,
    complete: true,
    stars: 77,
    maps: 2,
    hpLoss: 1,
    time: 78.4,
  } as const;
  assert.deepEqual(decodeLink(encodeLink(result)), result);
  assert.deepEqual(parseLinkText('r=' + encodeLink(result)), result);
  // A result with the run's ghost (r2) and a contest link carrying the leader's ghost (c3).
  const ghost = {score: 3210, duration: 78.4, samples: Array.from({length: 79}, (_, i) => Math.min(24000, i * 305))};
  const withGhost = {...result, ghost};
  const r2 = encodeLink(withGhost);
  assert.ok(r2.startsWith('r2.'));
  assert.ok(r2.length < 420, 'fits a phone-scannable QR: ' + r2.length);
  assert.deepEqual(decodeLink(r2), withGhost);
  const race = {...contest, leader: {name: '민준', score: 3210, ghost}};
  const c3 = encodeLink(race);
  assert.ok(c3.startsWith('c3.'));
  assert.deepEqual(decodeLink(c3), race);
  assert.throws(() => decodeLink(c3.replace('.3210.', '.9999.')), /잘렸거나/);
  const code = encodeLink(result);
  assert.throws(() => decodeLink(code.replace('.3210.', '.9999.')), /잘렸거나/);
  assert.throws(() => decodeLink(code.slice(0, -3)));
  const forged = (body: string) => {
    let h = 7;
    for (const c of body) h = (h * 31 + c.charCodeAt(0)) % 997;
    return body + '.' + h.toString(36);
  };
  assert.throws(() => decodeLink(forged('r1.abc123.99999.1.0.0.0.10.AA')), /올바르지/);
  assert.throws(() => decodeLink(forged('c1.abc123.atlantis.classic.0.AA')), /올바르지/);
  assert.throws(() => decodeLink(forged('g1.beach.classic.4000.20.AAAA.AA')), /올바르지/);
  assert.throws(() => decodeLink(forged('x1.whatever')), /알 수 없는/);
});

test('a course with blocks from a newer version asks for an update instead of saying the code is wrong', () => {
  const code = encodeLink({kind: 'course', stage: 'beach', blocks: 'fjrteffffff'.slice(0, 10), title: 'x'});
  assert.ok(decodeLink(code));
  // The same code with a block letter this version does not have, sealed again.
  const body = code.slice(0, code.lastIndexOf('.')).replace('fjrteffff', 'fjrtezfff');
  let h = 7;
  for (const c of body) h = (h * 31 + c.charCodeAt(0)) % 997;
  assert.throws(
    () => decodeLink(`${body}.${h.toString(36)}`),
    (e: Error) => e.message === NEWER,
  );
});
