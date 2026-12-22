import {button} from './html';
// Long pages (special voyages, the journal, the settings) were nine phone screens tall. On a phone
// their sections share the page as tabs; on a larger screen the tab row is hidden (style.css) and
// every section shows, as before.
const chosen: Record<string, number> = {};
export const tabbed = (page: string, tabs: [string, string][]) => {
  const at = chosen[page] ?? 0;
  return `<nav class="page-tabs" aria-label="나누어 보기">${tabs
    .map(([name], i) => button(`tab:${page}:${i}`, name, 'book-tab', i === at ? 'aria-current="true"' : ''))
    .join(
      '',
    )}</nav>${tabs.map(([, html], i) => `<div class="tab-group${i === at ? ' on' : ''}">${html}</div>`).join('')}`;
};
export function showTab(root: HTMLElement, arg: string) {
  const [page, n] = arg.split(':'),
    at = (chosen[page] = Number(n)),
    nav = root.querySelector('.page-tabs');
  nav?.querySelectorAll('button').forEach((b, i) => {
    if (i === at) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
  root.querySelectorAll('.tab-group').forEach((g, i) => g.classList.toggle('on', i === at));
  nav?.scrollIntoView({block: 'nearest'});
}
