import {existsSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';
// 처음 모드 for a first-time sailor on a fresh device: a hint on the home screen and the rest under
// 「더 보기」, a big practice card on the island map, the start button high on the preparation with
// the choices folded away, a quieter run, a confirm before quitting, a short result with the star
// checklist, and the settings switch. With QA_LANG (en, vi, zh, ru) every screen is also checked
// for Korean left untranslated.
const url = process.env.QA_URL || 'http://localhost:4176/Odyssey-Run/',
  lang = process.env.QA_LANG || '';
const b = await chromium.launch({
  executablePath: process.env.QA_CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--no-sandbox'],
});
const errors: string[] = [];
await mkdir('artifacts', {recursive: true});
try {
  const c = await b.newContext({viewport: {width: 1280, height: 800}});
  if (lang) await c.addInitScript(l => localStorage.setItem('odyssey-run:lang', l), lang);
  const p = await c.newPage();
  p.on('pageerror', e => errors.push(e.message));
  const tap = (s: string) => p.locator(s).first().click(),
    shot = (name: string) => p.screenshot({path: `artifacts/simple-${name}${lang ? '-' + lang : ''}.png`});
  await p.goto(url);
  await p.waitForSelector('.home');
  await expect(p.locator('#app')).toHaveAttribute('data-simple', '');
  await expect(p.locator('.first-hint')).toBeVisible();
  await expect(p.locator('.home-more')).not.toHaveAttribute('open');
  await expect(p.locator('.edition')).toBeHidden();
  await shot('home');
  await tap('[data-action="islands"]');
  await expect(p.locator('.prologue-card [data-action="prologue"]')).toBeVisible();
  await shot('islands');
  await tap('[data-action="stage:beach"]');
  await p.waitForSelector('.prepare.simple');
  // The start button is on the first screen of the preparation, the choices are folded away and
  // the locked weather is not shown.
  const start = (await p.locator('[data-action="start"]').boundingBox())!;
  expect(start.y + start.height).toBeLessThan(800);
  for (const size of [{width: 667, height: 375}, p.viewportSize()!]) {
    await p.setViewportSize(size);
    await expect(p.locator('[data-action="start"]')).toBeInViewport({ratio: 1});
  }
  await expect(p.locator('.more-options')).not.toHaveAttribute('open');
  await expect(p.locator('.weather-picker')).toHaveCount(0);
  await shot('prepare');
  await tap('[data-action="start"]');
  await p.waitForSelector('.countdown', {state: 'detached', timeout: 30000});
  await p.waitForTimeout(6000);
  await expect(p.locator('.adventure-hud')).toBeHidden();
  await expect(p.locator('#combo')).not.toContainText('×');
  await shot('play');
  // Quitting from the pause asks first; going back returns to the pause.
  await p.keyboard.press('Escape');
  await tap('[data-action="quit-ask"]');
  await expect(p.locator('h1')).toContainText(lang ? /./ : '정말 그만할까요?');
  await tap('[data-action="pause-back"]');
  await tap('[data-action="resume"]');
  await p.waitForSelector('.result', {timeout: 120000});
  await expect(p.locator('.star-checklist li')).toHaveCount(3);
  await expect(p.locator('.result-more')).not.toHaveAttribute('open');
  await expect(p.locator('.mission-badge')).toHaveCount(0);
  // Running again never needs a scroll, on a phone either.
  for (const size of [{width: 667, height: 375}, p.viewportSize()!]) {
    await p.setViewportSize(size);
    await expect(p.locator('.panel-actions [data-action="restart"]')).toBeInViewport({ratio: 1});
  }
  await shot('result');
  // The teacher's switch turns it off for the device.
  await tap('[data-action="islands"]');
  await tap('[data-action="home"]');
  await tap('.home-more summary');
  await tap('[data-action="settings"]');
  await tap('[data-action="simple-off"]');
  await expect(p.locator('[data-action="simple-on"]')).toBeVisible();
  await tap('[data-action="home"]');
  await expect(p.locator('#app')).not.toHaveAttribute('data-simple', '');
  await expect(p.locator('.home-more')).toHaveCount(0);
  // The platform's own link script (not the game) adds its author's name.
  const missed: string[] = lang
    ? ((await p.evaluate('[...(window.__i18nMissing || [])]')) as string[]).filter(t => !t.includes('엽쌤'))
    : [];
  expect(errors).toEqual([]);
  await writeFile(`artifacts/simple-qa${lang ? '-' + lang : ''}.json`, JSON.stringify({missed, errors}, null, 1));
  if (missed.length) throw Error('untranslated: ' + missed.join(' | '));
  console.log(
    `simple${lang ? ' ' + lang : ''}: home, practice card, short preparation, quiet run, quit check, short result and switch passed`,
  );
} finally {
  await b.close();
}
