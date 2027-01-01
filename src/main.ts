import './style.css';
import { renderBrokenPanel } from './ui/brokenPanel';
import { renderCountPanel } from './ui/countPanel';
import { renderFindPanel } from './ui/findPanel';
import { renderMovPanel } from './ui/movPanel';
import { renderSmartPanel } from './ui/smartPanel';
import { renderWeakPanel } from './ui/weakPanel';

type PanelKey = 'count' | 'smart' | 'find' | 'mov' | 'weak' | 'broken' | 'miller' | 'challenge';

/** Settles when the Challenge panel stands on the page, or when its message says why it does not. */
let challengeMounted: Promise<void> = Promise.resolve();

const renderers: Record<PanelKey, (root: HTMLElement) => void> = {
  count: renderCountPanel,
  smart: renderSmartPanel,
  find: renderFindPanel,
  mov: renderMovPanel,
  weak: renderWeakPanel,
  broken: renderBrokenPanel,
  // Exhibit 7 arrives in its own chunk the first time its tab opens, so the first paint carries the
  // same six exhibits' code as before it was added.
  miller: (root) => {
    import('./ui/millerPanel').then(
      ({ renderMillerPanel }) => { renderMillerPanel(root); },
      (cause: unknown) => {
        const message = document.createElement('p');
        message.setAttribute('role', 'alert');
        message.textContent = 'Exhibit 7 could not be loaded. Check your connection, then reload this page.';
        root.replaceChildren(message);
        console.error(cause);
      },
    );
  },
  // The Challenge arrives in its own chunk the first time its tab opens, so the first paint stays as
  // small as before. It is mounted once and never drawn again, so a student's program survives every
  // change of tab. Python itself loads only on the first Run.
  challenge: (root) => {
    const mountPoint = root.querySelector<HTMLElement>('#challenge');
    if (!mountPoint) throw new Error('The Challenge mount point is missing.');
    challengeMounted = import('./student-challenge').then(
      ({ mountWeakCurvesChallenge }) => { mountWeakCurvesChallenge(mountPoint); },
      (cause: unknown) => {
        // Never leave the tab empty: say what happened and what to do.
        mountPoint.innerHTML = '<p role="alert">The Challenge could not be loaded. Check your connection, then reload this page.</p>';
        console.error(cause);
      },
    );
  },
};

const rendered = new Set<PanelKey>();

function panelEl(key: PanelKey): HTMLElement {
  return document.getElementById(`panel-${key}`) as HTMLElement;
}

function ensureRendered(key: PanelKey): void {
  if (rendered.has(key)) return;
  renderers[key](panelEl(key));
  rendered.add(key);
}

function selectTab(key: PanelKey): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  for (const tab of tabs) {
    const isActive = tab.dataset.panel === key;
    tab.setAttribute('aria-selected', String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    tab.classList.toggle('active', isActive);
    panelEl(tab.dataset.panel as PanelKey).hidden = !isActive;
  }
  ensureRendered(key);
}

/** Old names of the Challenge link; each one opens the Challenge tab. */
const CHALLENGE_HASHES = ['#challenge', '#student-adversary', '#attack-challenge'];

/** Opening the Challenge by hand puts #challenge in the address, and any other tab takes it out. */
function openTabByHand(key: PanelKey): void {
  if (key === 'challenge') {
    if (location.hash !== '#challenge') history.replaceState(null, '', `${location.pathname}${location.search}#challenge`);
  } else if (CHALLENGE_HASHES.includes(location.hash)) {
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }
  selectTab(key);
}

function wireTabs(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  tabs.forEach((tab, i) => {
    // A click (or Enter or Space) on a tab in the exhibit strip opens its panel and brings the panel's top
    // to just under the sticky top bar (the panel's scroll-margin-top). The arrow keys only switch tabs.
    tab.addEventListener('click', () => {
      const key = tab.dataset.panel as PanelKey;
      openTabByHand(key);
      panelEl(key).scrollIntoView({ block: 'start' });
    });
    // Roving tabindex with arrow keys (WAI-ARIA tabs pattern).
    tab.addEventListener('keydown', (e) => {
      let next = -1;
      if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next >= 0) {
        e.preventDefault();
        tabs[next].focus();
        openTabByHand(tabs[next].dataset.panel as PanelKey);
      }
    });
  });
}

/**
 * #challenge, the two older names for it, and shared-program links (#share=...) open the Challenge
 * tab, at page load and on every hash change. The older names become #challenge.
 */
function openChallengeFromHash(): boolean {
  const shared = location.hash.startsWith('#share=');
  if (!shared && !CHALLENGE_HASHES.includes(location.hash)) return false;
  if (!shared && location.hash !== '#challenge') history.replaceState(null, '', `${location.pathname}${location.search}#challenge`);
  selectTab('challenge');
  // The page has its final height only after the panel's chunk has arrived, so scroll after that.
  void challengeMounted.then(() => requestAnimationFrame(() => panelEl('challenge').scrollIntoView({ block: 'start' })));
  return true;
}

wireTabs();
if (!openChallengeFromHash()) selectTab('count');
window.addEventListener('hashchange', openChallengeFromHash);
