import {chromium} from '@playwright/test';
// The feature checks run with 처음 모드 off (it hides choices until the first island is finished);
// scripts/simple-qa.ts checks 처음 모드 itself. QA_SIMPLE=on leaves it on everywhere.
const key = `odyssey-run:${new URL(process.env.QA_URL || 'http://localhost:4176/Odyssey-Run/').pathname}:save:simple`;
const launch = chromium.launch.bind(chromium);
chromium.launch = (async (options?: Parameters<typeof launch>[0]) => {
  const b = await launch(options),
    newContext = b.newContext.bind(b);
  b.newContext = async (...args: Parameters<typeof newContext>) => {
    const c = await newContext(...args);
    if (process.env.QA_SIMPLE !== 'on')
      await c.addInitScript(k => {
        try {
          if (localStorage.getItem(k) === null) localStorage.setItem(k, 'off');
        } catch {}
      }, key);
    return c;
  };
  b.newPage = async (...args: Parameters<typeof b.newPage>) => (await b.newContext(...args)).newPage();
  return b;
}) as typeof chromium.launch;
