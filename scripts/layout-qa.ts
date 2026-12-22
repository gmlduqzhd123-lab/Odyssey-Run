import './qa-defaults';
import {chromium, type Page} from '@playwright/test';
import {existsSync} from 'node:fs';
import {openTab} from './qa-tabs';
// Finds text that is cut off by a clipping box or drawn over other text, on every menu screen,
// at the viewport sizes classrooms use, in each language, with an empty and a played save.
const url = process.env.QA_URL || 'http://localhost:4176/Odyssey-Run/',
  base = new URL(url).pathname,
  SAVE = `odyssey-run:${base}:save`,
  only = process.env.QA_SCREENS?.split(','),
  legacy = 'artifacts/legacy-v1-save.json';
const VIEWPORTS = [
  {name: 'desktop-1920', width: 1920, height: 1080},
  {name: 'desktop-1440', width: 1440, height: 900},
  {name: 'laptop-1366', width: 1366, height: 768},
  {name: 'laptop-1280', width: 1280, height: 720},
  // Typical Windows browser windows: 1920×1080 at 125% scaling, and 1366×768 minus toolbars.
  {name: 'windows-1536', width: 1536, height: 730},
  {name: 'windows-1366', width: 1366, height: 650},
  {name: 'short-1280', width: 1280, height: 600},
  {name: 'chromebook-1024', width: 1024, height: 768},
  {name: 'tablet-1180', width: 1180, height: 820, touch: true},
  {name: 'phone-844', width: 844, height: 390, touch: true},
  {name: 'phone-740', width: 740, height: 360, touch: true},
  {name: 'phone-667', width: 667, height: 375, touch: true},
  // Landscape phones with the browser's address and tool bars showing.
  {name: 'phone-bars-658', width: 658, height: 320, touch: true},
  {name: 'phone-bars-740', width: 740, height: 300, touch: true},
  {name: 'phone-portrait-390', width: 390, height: 664, touch: true},
];
const RESULT_SIZES = ['chromebook-1024', 'phone-844', 'phone-portrait-390'];
const TAB_SIZES = ['phone-844', 'phone-667', 'phone-bars-740', 'phone-portrait-390'];
const RUN_SIZES = ['short-1280', 'phone-844', 'phone-667', 'phone-bars-658', 'phone-bars-740', 'phone-portrait-390'];
// Screens reached by a button on the home page (or a page reached from there).
type Screen = [string, string[], string[]?];
const SCREENS: Screen[] = [
  ['home', []],
  ['islands', ['islands']],
  ['prepare', ['islands', 'stage:beach']],
  ['challenges', ['challenges']],
  // The other tabs of the pages that are split up on phones (one page elsewhere).
  ...[1, 2].map((n): Screen => [`challenges-tab${n}`, ['challenges', `opt:tab:challenges:${n}`], TAB_SIZES]),
  ...[1, 2, 3].map((n): Screen => [`journal-tab${n}`, ['journal', `opt:tab:journal:${n}`], TAB_SIZES]),
  ...[1, 2, 3].map((n): Screen => [`settings-tab${n}`, ['settings', `opt:tab:settings:${n}`], TAB_SIZES]),
  ['contests', ['challenges', 'contests']],
  ['wardrobe', ['wardrobe']],
  ['harbor', ['harbor']],
  ['journal', ['journal']],
  ['codex', ['codex']],
  ['people', ['codex', 'people']],
  ['relics', ['codex', 'relics']],
  ['bestiary', ['codex', 'bestiary']],
  ['landscapes', ['codex', 'landscapes']],
  ['quiz', ['journal', 'quiz']],
  ['profiles', ['profiles']],
  ['live-mission', ['profiles', 'live-start']],
  ['growth', ['profiles', 'progress', 'growth']],
  ['device-check', ['settings', 'device-check']],
  ['cards', ['journal', 'cards']],
  ['readings', ['journal', 'readings']],
  ['progress', ['profiles', 'progress']],
  ['feats', ['feats']],
  ['maker', ['challenges', 'maker']],
  ['chronicle', ['chronicle']],
  ['scene', ['chronicle', 'scene:troy']],
  ['duo', ['challenges', 'duo']],
  ['gallery', ['challenges', 'contests', 'gallery']],
  ['worksheet', ['profiles', 'progress', 'worksheet']],
  ['settings', ['settings']],
  ['offline', ['settings', 'offline']],
  // A run: the countdown, a moment of play, then the pause dialog (wait:ms and key:Name are steps).
  // Runs are checked where space is tight: phones and the smallest laptop window.
  ['countdown', ['islands', 'stage:beach', 'start', 'opt:rotate-skip', 'wait:900'], RUN_SIZES],
  ['play', ['islands', 'stage:beach', 'start', 'opt:rotate-skip', 'wait:4500'], RUN_SIZES],
  ['pause', ['islands', 'stage:beach', 'start', 'opt:rotate-skip', 'wait:4500', 'key:Escape'], RUN_SIZES],
  // Photo mode from the pause dialog: the slim bar of poses along the bottom of the paused course.
  [
    'photo',
    ['islands', 'stage:beach', 'start', 'opt:rotate-skip', 'wait:4500', 'key:Escape', 'photo', 'wait:300'],
    RUN_SIZES,
  ],
  // The result screen after a run (no input, so the hero runs out of hearts): its row of three
  // buttons is where a Korean word once broke in two. Checked at a few common window sizes.
  ['result', ['islands', 'stage:beach', 'start', 'opt:rotate-skip', 'until:.result-actions'], RESULT_SIZES],
  // An upright phone is asked to turn sideways before the countdown.
  ['rotate', ['islands', 'stage:beach', 'start', 'wait:400'], ['phone-portrait-390']],
  // The same run with hazard stripes and the larger warning (a played save, see QA_PREFS below).
  ['play-marks', ['pref:hazardMarks', 'islands', 'stage:beach', 'start', 'opt:rotate-skip', 'wait:4500'], RUN_SIZES],
  // Two sailors at once on a split screen: the start panel and a moment of play with both HUDs
  // and both sets of buttons. Upright phones are told to turn the screen, so they are left out.
  [
    'duo-together',
    ['challenges', 'duo', 'fill:#duo-a=지우', 'fill:#duo-b=Alexandra', 'check:#duo-together', 'duo-start', 'wait:600'],
  ],
  [
    'duo-play',
    [
      'challenges',
      'duo',
      'fill:#duo-a=지우',
      'fill:#duo-b=Alexandra',
      'check:#duo-together',
      'duo-start',
      'start',
      'wait:4500',
    ],
    RUN_SIZES.filter(v => !v.includes('portrait')),
  ],
  ['report-all', ['profiles', 'progress', 'report-all']],
  // Printable pages as the printer sees them: only the sheet, dark text on white.
  ['worksheet-print', ['profiles', 'progress', 'worksheet', 'media:print']],
  ['report-all-print', ['profiles', 'progress', 'report-all', 'media:print']],
  ['report-print', ['profiles', 'progress', 'report:main', 'media:print']],
  // The teacher's lock, last: it stays stored, and it also guards the class progress pages above.
  // The settings section once locked, and the PIN dialog over a reset and over the class records.
  [
    'pin',
    ['settings', 'fill:#lock-pin=2468', 'fill:#lock-pin2=2468', 'lock-set', 'reload', 'settings', 'reset-confirm'],
  ],
  // With the lock from 'pin' still stored, the class progress page asks for the PIN first.
  ['pin-records', ['profiles', 'progress', 'until:#teacher-pin']],
];
// Plain source: tsx would wrap named functions with a helper the page does not have.
const SCAN = `(() => {
  const problems = [], boxes = [];
  const shown = el => el.checkVisibility ? el.checkVisibility({opacityProperty: true, visibilityProperty: true}) : true;
  const label = el => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    if (typeof el.className === 'string' && el.className.trim()) s += '.' + el.className.trim().split(/\\s+/).join('.');
    const a = el.closest('[data-action]');
    return a ? s + ' [' + a.getAttribute('data-action') + ']' : s;
  };
  const rgba = c => (c.match(/[0-9.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = v => ((v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = el => {
    if (el.closest(':disabled, [aria-disabled="true"]')) return '';
    const cs = getComputedStyle(el);
    let fg = rgba(cs.color), opacity = 1;
    for (let a = el; a; a = a.parentElement) opacity *= Number(getComputedStyle(a).opacity);
    if (opacity < 0.99 || (fg[3] ?? 1) < 0.99) return '';
    let bg = null;
    for (let a = el; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.backgroundImage !== 'none' || getComputedStyle(a, '::before').backgroundImage !== 'none') return '';
      const c = rgba(s.backgroundColor);
      if ((c[3] ?? 1) >= 0.9) { bg = c; break; }
      if ((c[3] ?? 1) > 0.05) return '';
    }
    if (!bg) return '';
    const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x), ratio = (hi + 0.05) / (lo + 0.05);
    const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    return ratio < need ? ratio.toFixed(2) + ':1 ' + cs.color + ' on rgb(' + bg.slice(0, 3).join(',') + ')' : '';
  };
  // A dialog's start button stays pinned over its scrolled text; at the end of the scroll nothing
  // lies under it, so real collisions there are still found.
  for (const bar of document.querySelectorAll('.veil .panel-actions')) {
    const panel = bar.closest('.panel');
    if (panel) panel.scrollTop = panel.scrollHeight;
  }
  const walker = document.createTreeWalker(document.querySelector('#app'), NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.nodeValue || '').trim(), el = n.parentElement;
    if (!text || !el || !shown(el) || el.closest('[hidden], [aria-hidden="true"], .sr-only, #rotate')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter(r => r.width > 1 && r.height > 1);
    for (const r of rects) {
      // Clipped: part of the glyph box lies outside an ancestor that hides overflow.
      for (let a = el; a && a !== document.body; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible' && cs.clipPath === 'none') continue;
        // Scroll containers are fine: the text is reachable by scrolling.
        if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1)) break;
        const b = a.getBoundingClientRect(), t = 2;
        if (r.left < b.left - t || r.right > b.right + t || r.top < b.top - t || r.bottom > b.bottom + t) {
          problems.push({kind: 'clipped', text: text.slice(0, 40), by: label(a), at: label(el)});
          break;
        }
      }
      boxes.push({text: text.slice(0, 40), at: label(el), el, r});
    }
    // Broken word: a Korean word split over two lines ("고르 / 기"). A text run that wraps has one
    // rect per line; each pair of neighbouring Hangul letters must sit on the same line.
    if (rects.length > 1 && text.length <= 160 && /[가-힣]{2}/.test(text)) {
      const raw = n.nodeValue || '', one = document.createRange(), top = i => {
        one.setStart(n, i);
        one.setEnd(n, i + 1);
        const r = [...one.getClientRects()].find(x => x.width > 0);
        return r ? r.top : NaN;
      };
      for (let i = 0; i + 1 < raw.length; i++) {
        if (!/[가-힣]/.test(raw[i]) || !/[가-힣]/.test(raw[i + 1])) continue;
        const a = top(i), b = top(i + 1);
        if (b - a > 4) {
          problems.push({kind: 'broken-word', text: text.slice(0, 40), at: label(el) + ' at ' + raw.slice(Math.max(0, i - 3), i + 4)});
          break;
        }
      }
    }
    // Contrast (WCAG AA): 4.5:1, or 3:1 for large text, against the nearest solid background.
    // Text over pictures, gradients or the game canvas has no single background and is skipped,
    // as are disabled controls.
    const low = contrast(el);
    if (low) problems.push({kind: 'contrast', text: text.slice(0, 40), at: label(el) + ' ' + low});
    // Ellipsis or line clamping hides the rest of the text.
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).textOverflow === 'ellipsis')
      problems.push({kind: 'ellipsis', text: text.slice(0, 40), at: label(el)});
  }
  // Off screen: a control or text run reaches past the left or right edge of the window (a top
  // bar wider than a portrait phone), unless it sits in a container that scrolls sideways.
  const vw = document.documentElement.clientWidth;
  const sideScroll = el => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (/(auto|scroll)/.test(cs.overflowX) && a.scrollWidth > a.clientWidth + 1) return true;
    }
    return false;
  };
  const controls = [...document.querySelectorAll('#app button, #app a[href], #app select, #app input, #app .ys-chip')]
    .filter(el => shown(el) && !el.closest('[hidden], [aria-hidden="true"], .sr-only, #rotate'))
    .map(el => ({text: (el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40), at: label(el), el, r: el.getBoundingClientRect()}));
  for (const b of [...boxes, ...controls]) {
    if (b.r.width < 1 || b.r.height < 1 || (b.r.right <= vw + 1 && b.r.left >= -1) || sideScroll(b.el)) continue;
    problems.push({kind: 'offscreen', text: b.text, at: b.at + ' ' + Math.round(b.r.left) + '–' + Math.round(b.r.right) + ' of ' + vw});
  }
  // Overlap: glyph boxes of two different text runs cover each other.
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const A = boxes[i], B = boxes[j];
      if (A.el === B.el) continue;
      // A dialog or the countdown deliberately covers the run underneath it.
      const cover = x => !!x.el.closest('.countdown, .veil');
      if (cover(A) !== cover(B)) continue;
      const w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left),
        h = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
      // Glyph boxes include the font's line gap, so require a real share of the shorter line.
      if (w > 3 && h > Math.max(3, 0.25 * Math.min(A.r.height, B.r.height))) problems.push({kind: 'overlap', text: A.text + ' ⟷ ' + B.text, at: A.at + ' ⟷ ' + B.at});
    }
  return problems;
})()`;
async function go(p: Page, steps: string[]) {
  await p.emulateMedia({media: null});
  await p.goto(url);
  await p.waitForSelector('.home', {timeout: 30000});
  for (const s of steps) {
    const field = s.match(/^(?:fill|check):(.*)$/)?.[1].split('=')[0];
    if (!/^(pref|opt|wait|until|key|media):/.test(s))
      await openTab(p, field ?? `[data-action="${s.replace(/"/g, '')}"]`);
    if (s.startsWith('wait:')) await p.waitForTimeout(Number(s.slice(5)));
    else if (s.startsWith('key:')) await p.keyboard.press(s.slice(4));
    // until:selector waits (up to two minutes) for something to appear, such as the result screen.
    else if (s.startsWith('until:')) await p.waitForSelector(s.slice(6), {timeout: 120000});
    // opt:action clicks a button only if it shows up (the rotate prompt appears on upright phones).
    else if (s.startsWith('opt:')) {
      const b = p.locator(`[data-action="${s.slice(4)}"]:visible`).first();
      if (
        await b.waitFor({timeout: 400}).then(
          () => true,
          () => false,
        )
      )
        await b.click();
    } else if (s.startsWith('media:')) await p.emulateMedia({media: s.slice(6) as 'print' | 'screen'});
    // reload starts the page again with what is stored (a teacher's lock asks for the PIN again).
    else if (s === 'reload') {
      await p.reload();
      await p.waitForSelector('.home');
    }
    // fill:#id=text types into a field; check:#id ticks a checkbox or toggle.
    else if (s.startsWith('fill:')) {
      const [field, ...text] = s.slice(5).split('=');
      await p.fill(field, text.join('='));
    } else if (s.startsWith('check:')) await p.locator(s.slice(6)).check({force: true});
    // pref:name turns a preference on through its settings toggle, then comes back to the start screen.
    else if (s.startsWith('pref:')) {
      await p.locator('[data-action="settings"]:visible').first().click();
      await openTab(p, `[data-pref="${s.slice(5)}"]`);
      await p.locator(`[data-pref="${s.slice(5)}"]`).check({force: true});
      await p.goto(url);
      await p.waitForSelector('.home');
    } else await p.locator(`[data-action="${s}"]:visible`).first().click();
    await p.waitForTimeout(150);
  }
  await p.waitForTimeout(250);
}
const b = await chromium.launch({
  executablePath: process.env.QA_CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--no-sandbox'],
});
const found = new Map<string, Set<string>>(),
  errors: string[] = [],
  saved = (await import('node:fs')).readFileSync(legacy, 'utf8');
// One pass of every screen for one language, save and viewport, in its own browser context.
async function pass(lang: string, played: boolean, v: (typeof VIEWPORTS)[number]) {
  const ctx = await b.newContext({
    viewport: {width: v.width, height: v.height},
    hasTouch: !!v.touch,
    isMobile: !!v.touch,
    deviceScaleFactor: v.touch ? 2 : 1,
    serviceWorkers: 'block',
    // QA_CONTRAST=more checks the device's "more contrast" setting.
    ...(process.env.QA_CONTRAST === 'more' ? {contrast: 'more' as const} : {}),
  });
  await ctx.addInitScript(
    ([lang, key, save]) => {
      localStorage.setItem('odyssey-run:lang', lang);
      if (save && !localStorage.getItem(key)) localStorage.setItem(key, save);
    },
    [lang, SAVE, played ? saved : ''],
  );
  const p = await ctx.newPage();
  // QA_ROOT_FONT=20 sets the browser's default font size, as a person raising it would.
  if (process.env.QA_ROOT_FONT)
    await (
      await ctx.newCDPSession(p)
    ).send('Page.setFontSizes', {fontSizes: {standard: Number(process.env.QA_ROOT_FONT)}});
  p.on('pageerror', e => errors.push(`${lang} ${v.name}: ${e.message}`));
  for (const [screen, steps, sizes] of SCREENS) {
    if ((only && !only.includes(screen)) || (sizes && !sizes.includes(v.name))) continue;
    try {
      await go(p, steps);
    } catch (e) {
      errors.push(`${lang} ${v.name} ${screen}: could not open (${(e as Error).message.split('\n')[0]})`);
      continue;
    }
    for (const q of (await p.evaluate(SCAN)) as {kind: string; text: string; at: string; by?: string}[]) {
      const key = `${q.kind} | ${screen} | ${q.text} | ${q.at}${q.by ? ' | by ' + q.by : ''}`;
      if (!found.has(key)) found.set(key, new Set());
      found.get(key)!.add(`${lang}${played ? '+save' : ''} ${v.name}`);
    }
  }
  await ctx.close();
}
// Passes are independent, so QA_PARALLEL of them (default 3) share the one browser at a time.
const passes: [string, boolean, (typeof VIEWPORTS)[number]][] = [];
for (const lang of (process.env.QA_LANGS || 'ko,en').split(','))
  for (const played of (process.env.QA_SAVES || 'empty,played').split(',').map(v => v === 'played'))
    for (const v of VIEWPORTS.filter(
      v => !process.env.QA_VIEWPORTS || process.env.QA_VIEWPORTS.split(',').includes(v.name),
    ))
      passes.push([lang, played, v]);
// QA_SHARD=k/n keeps every n-th pass from the k-th, so CI can spread one language over jobs.
const [shard, shards] = (process.env.QA_SHARD || '1/1').split('/').map(Number);
if (!(shards >= 1 && shard >= 1 && shard <= shards)) throw Error('QA_SHARD must look like 1/2');
passes.splice(0, passes.length, ...passes.filter((_, i) => i % shards === shard - 1));
try {
  let next = 0;
  await Promise.all(
    Array.from({length: Math.max(1, Number(process.env.QA_PARALLEL) || 3)}, async () => {
      while (next < passes.length) {
        const [lang, played, v] = passes[next++];
        await pass(lang, played, v);
      }
    }),
  );
} finally {
  await b.close();
}
for (const [key, where] of found) console.log(`${key}\n    ${[...where].join(', ')}`);
for (const e of errors) console.log('ERROR ' + e);
console.log(`layout: ${found.size} text problems, ${errors.length} errors`);
if (found.size || errors.length) process.exit(1);
