import type {Page} from '@playwright/test';
// Long pages are split into tabs on phones: opens the tab that holds an element, as a player would.
export async function openTab(p: Page, selector: string) {
  const tab = await p.evaluate(s => {
    const el = [...document.querySelectorAll(s)].at(0),
      group = el?.closest('.tab-group');
    if (!group || getComputedStyle(group).display !== 'none') return null;
    const at = [...document.querySelectorAll('.tab-group')].indexOf(group);
    return document.querySelectorAll('.page-tabs [data-action]')[at]?.getAttribute('data-action') ?? null;
  }, selector);
  if (tab) await p.locator(`[data-action="${tab}"]`).click();
}
// Taps the first match, waiting for its page and opening its tab first.
export async function tapIn(p: Page, selector: string) {
  await p.locator(selector).first().waitFor({state: 'attached'});
  await openTab(p, selector);
  await p.locator(selector).first().tap();
}
