// The browser checks, in one list: `npm run qa` runs them, and tests/qa-suites.test.ts checks that
// the CI workflow (.github/workflows/pages.yml) runs the same npm scripts, so the two cannot drift.
// `with` names a suite that must not run at the same time as this one (they share a test server).
export interface Suite {
  name: string;
  script: string;
  env?: Record<string, string>;
  after?: string;
}
export const SUITES: Suite[] = [
  {name: 'budget', script: 'test:budget'},
  {name: 'structures', script: 'test:structures'},
  {name: 'release-1', script: 'test:release', env: {QA_PART: '1'}},
  {name: 'release-2', script: 'test:release', env: {QA_PART: '2'}},
  {name: 'offline', script: 'test:offline'},
  {name: 'loading', script: 'test:loading'},
  // Starts its own static server (port 4181): after loading, never beside it.
  {name: 'update', script: 'test:update', after: 'loading'},
  {name: 'classroom', script: 'test:classroom'},
  {name: 'extras', script: 'test:extras'},
  {name: 'access', script: 'test:access'},
  {name: 'simple', script: 'test:simple'},
  {name: 'simple-en', script: 'test:simple', env: {QA_LANG: 'en'}},
  ...['ko', 'en', 'vi', 'zh', 'ru'].map(l => ({
    name: `i18n-${l}`,
    script: 'test:i18n',
    env: {QA_LANG: l === 'ko' ? '' : l},
  })),
  {name: 'layout', script: 'test:layout'},
];
// npm scripts that are browser checks but kept out of CI on purpose (long manual-device emulations).
export const LOCAL_ONLY = ['test:browser', 'test:mobile'];
