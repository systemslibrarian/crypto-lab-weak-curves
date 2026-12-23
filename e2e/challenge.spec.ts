import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const program = (path: string): string =>
  readFileSync(new URL(`../python/${path}`, import.meta.url), 'utf8');

/* ---------- This lab ---------- */

const LAB = {
  kind: 'Recover',
  level: 'Advanced',
  kit: 'weak-curves-python-kit.zip',
  reading: '#further-reading',
  readingItems: 1,
  define: 'def recover(oracle) -> bytes:',
  /** Programs that break a rule of the game, and words the error must contain. */
  misuse: [
    { body: 'return 7', says: /must return your number m as bytes, but it returned a number\. Use m\.to_bytes\(16, "big"\)/ },
    { body: 'return (7).to_bytes(3, "big")', says: /exactly 16 bytes, but it returned 3/ },
    { body: 'return oracle.info()["p"]', says: /but it returned text/ },
    { body: 'return int(oracle.info()["p"])', says: /too large to send/ },
    { body: 'return int(oracle.info("p")["p"]).to_bytes(16, "big")', says: /nothing between the parentheses/ },
    { body: 'return [oracle.info() for _ in range(9)] and bytes(16)', says: /at most 8 calls/ },
    // Catching the error does not help: the first broken rule ends the game.
    { body: 'try:\n        oracle.info("p")\n    except Exception:\n        pass\n    return bytes(16)', says: /nothing between the parentheses/ },
  ],
};

const SOLUTION = program('solutions/smart_lift.py');
const HENSEL = 'return x, y + t * p';
if (SOLUTION.split(HENSEL).length !== 2) throw new Error(`the control cannot be made: the solution must contain ${HENSEL} once`);

/**
 * The control is the solution without the Hensel step: y stays as it was. Then P and Q lie on two
 * different curves modulo p², whose ψ maps differ by a factor, and the division gives that factor
 * times m. It is right only with a chance of about 1 in p per game, so it wins none of 10 games, and it
 * never stops on an error, because 2y stays invertible modulo p.
 */
const EXERCISES = [
  {
    id: 'weak-smart-lift',
    starter: program('starters/smart_lift.py'),
    solution: SOLUTION,
    control: SOLUTION.replace(HENSEL, 'return x, y'),
    controlSays: 'm·P is not Q',
  },
];

test('the control really leaves out the Hensel step', () => {
  expect(EXERCISES[0]!.control).not.toBe(SOLUTION);
  expect(EXERCISES[0]!.control).toContain('return x, y\n');
  expect(EXERCISES[0]!.control).not.toContain(HENSEL);
});

/**
 * The second exercise is the curve that is not anomalous. Its worked program is the first solution
 * with another first comment. There P has order n ≠ p, so (p − 1)·P′ is not −P′ modulo p and the
 * division gives a meaningless number: right with a chance of about 1 in 2^111 per game, so neither
 * program wins any of 10 games. The shared loop below expects every listed solution to win, so this
 * exercise has its own test here.
 */
test.describe('Python Challenge, second exercise', () => {
  test.describe.configure({ timeout: 180_000 });

  test('weak-not-anomalous: the solution of the first exercise wins no game on a curve with p + 2 points', async ({ page }) => {
    const starter = program('starters/not_anomalous.py');
    const worked = program('solutions/not_anomalous.py');
    await page.goto('./#challenge');
    await page.locator('#student-exercise').selectOption('weak-not-anomalous');
    await expect(page.locator('#student-code')).toHaveValue(starter);
    expect(starter).toContain(LAB.define);
    expect(await wins(page, starter)).toBe(0);
    for (const source of [worked, SOLUTION]) {
      expect(await wins(page, source)).toBe(0);
      await expect(page.locator('#student-trial')).toContainText('m·P is not Q');
      await expect(page.locator('#student-trial')).toContainText('Smart’s lift finds no logarithm on such a curve');
    }
    await expect(page.locator('#student-success')).toHaveText(/^0/);
    await page.locator('#student-worked summary').click();
    await expect(page.locator('#student-worked-code')).toHaveText(worked);
  });
});

test.describe('Python Challenge, the tab', () => {
  test.describe.configure({ timeout: 180_000 });
  /** Distance in pixels from the bottom of the sticky site header to the top of the panel. */
  const belowHeader = (page: Page): Promise<number> => page.evaluate(() =>
    document.querySelector('#challenge')!.getBoundingClientRect().top
      - document.querySelector('.cl-topbar')!.getBoundingClientRect().bottom);

  test('the Challenge is the last tab, and a program survives a change of tab', async ({ page }) => {
    const tab = page.getByRole('tab', { name: 'Challenge', exact: true });
    const panel = page.locator('#panel-challenge');
    const address = (): string => new URL(page.url()).hash;

    await page.goto('./');
    // The exhibit strip shows the number 07 above the title; the number is aria-hidden, so the tab is
    // named by its title alone.
    await expect(page.getByRole('tab').last()).toHaveAccessibleName('Challenge');
    await expect(page.getByRole('tab').last()).toHaveText('07 Challenge');
    await expect(panel).toBeHidden();
    await tab.click();
    await expect(panel).toBeVisible();
    await expect(page.locator('#panel-count')).toBeHidden();
    expect(address()).toBe('#challenge');
    await page.locator('#student-code').fill('# my own program');

    // End, Home and the arrow keys include the new tab, and the first tab follows the last one.
    await tab.press('ArrowRight');
    await expect(page.locator('#tab-count')).toBeFocused();
    await expect(page.locator('#panel-count')).toBeVisible();
    await expect(panel).toBeHidden();
    expect(address()).toBe('');
    await page.locator('#tab-count').press('End');
    await expect(tab).toBeFocused();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(address()).toBe('#challenge');
    await tab.press('ArrowLeft');
    await expect(page.locator('#tab-broken')).toBeFocused();
    await page.locator('#tab-broken').press('ArrowRight');
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await tab.press('Home');
    await expect(page.locator('#tab-count')).toHaveAttribute('aria-selected', 'true');

    // Links from inside the page and the two old names open the tab too, and the program is still there.
    for (const link of ['#student-adversary', '#attack-challenge', '#challenge']) {
      await page.locator('#tab-smart').click();
      await expect(panel).toBeHidden();
      await page.evaluate((hash) => { location.hash = hash; }, link);
      await expect(panel).toBeVisible();
      expect(address()).toBe('#challenge');
    }
    await expect(page.locator('#student-code')).toHaveValue('# my own program');
  });

  test('a Challenge link and a shared-program link both show the panel’s title below the site header', async ({ page, context }) => {
    // The panel arrives late here, as on a slow connection: the page must scroll after that.
    await page.route('**/student-challenge-*.js', async (route) => {
      await new Promise((resolve) => { setTimeout(resolve, 700); });
      await route.continue();
    });
    await page.goto('./#challenge');
    await expect(page.locator('#student-code')).toBeVisible();
    await expect.poll(() => belowHeader(page)).toBeLessThan(40);
    expect(await belowHeader(page)).toBeGreaterThanOrEqual(0);

    await page.locator('#student-share').click();
    const shared = await context.newPage();
    await shared.goto(await page.locator('#student-share-link').inputValue());
    await expect(shared.locator('#student-share-status')).toContainText('Loaded a shared program');
    await expect.poll(() => belowHeader(shared)).toBeLessThan(40);
    expect(await belowHeader(shared)).toBeGreaterThanOrEqual(0);
  });

  test('when the panel itself cannot be loaded, the tab says so', async ({ page }) => {
    await page.route('**/student-challenge-*.js', (route) => route.abort());
    await page.goto('./#challenge');
    await expect(page.locator('#panel-challenge').getByRole('alert')).toHaveText(
      'The Challenge could not be loaded. Check your connection, then reload this page.',
    );
  });
});

/* ---------- The same in every lab ---------- */

const FIRST = EXERCISES[0]!;
const RUNTIME = { timeout: 120_000 };

/** Start a run and wait for that run, not an earlier one, to finish. */
async function run(page: Page, source: string, trials = 10): Promise<string> {
  const state = page.locator('#student-state');
  const previous = await state.getAttribute('data-run-id');
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(state).not.toHaveAttribute('data-run-id', previous ?? '', RUNTIME);
  await expect(state).toHaveAttribute('data-state', /^(complete|error)$/, RUNTIME);
  return (await state.getAttribute('data-state'))!;
}

async function wins(page: Page, source: string, trials = 10): Promise<number> {
  const state = await run(page, source, trials);
  expect(state, await page.locator('#student-state').innerText()).toBe('complete');
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

async function expectError(page: Page, source: string, says: string | RegExp): Promise<void> {
  expect(await run(page, source)).toBe('error');
  await expect(page.locator('#student-state')).toContainText(says);
  await expect(page.locator('#student-wins')).toHaveText('0');
}

test.describe('Python Challenge', () => {
  test.describe.configure({ timeout: 180_000 });

  test('the panel has the shared layout and loads no Python before the first run', async ({ page }) => {
    const runtimeRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) runtimeRequests.push(request.url());
    });
    await page.goto('.');
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    await page.locator('.challenge-callout a').click();
    await expect(page).toHaveURL(/#challenge$/);
    await expect(page.locator('#challenge h2').first()).toHaveText('Challenge');
    await expect(page.locator('#challenge h2').first()).toBeInViewport();
    await expect(page.locator('.challenge-kind')).toHaveText(LAB.kind);
    await expect(page.locator('.challenge-level')).toHaveText(LAB.level);
    // The panel stands after every exhibit and before the page's footer and its reading list.
    expect(await page.evaluate((reading) => {
      const panel = document.querySelector('#challenge')!;
      const before = (selector: string) =>
        Boolean(panel.compareDocumentPosition(document.querySelector(selector)!) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { count: document.querySelectorAll('#challenge').length, footer: before('footer'), reading: before(reading) };
    }, LAB.reading)).toEqual({ count: 1, footer: true, reading: true });
    // The reading list keeps every entry that it had. Later additions are welcome.
    expect(await page.locator(`${LAB.reading} li`).count()).toBeGreaterThanOrEqual(LAB.readingItems);
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    await expect(page.locator('#challenge')).toHaveAttribute('data-pyodide-version', '314.0.8');
    expect(
      await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.challengePart),
      ),
    ).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);

    for (const exercise of EXERCISES) {
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      await expect(page.locator('#student-code')).toHaveValue(exercise.starter);
      expect(exercise.starter).toContain(LAB.define);
    }
    const kit = page.locator('#student-python-kit a');
    await expect(kit).toHaveAttribute('href', LAB.kit);
    const file = await page.request.get(new URL(LAB.kit, page.url()).href);
    expect(file.status()).toBe(200);
    expect((await file.body()).subarray(0, 2).toString()).toBe('PK');
    expect(runtimeRequests).toEqual([]);
  });

  test('earlier Challenge links open the same panel', async ({ page }) => {
    for (const anchor of ['student-adversary', 'attack-challenge']) {
      await page.goto(`./#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.locator('#challenge h2').first()).toBeInViewport();
    }
    await page.evaluate(() => { location.hash = '#attack-challenge'; });
    await expect(page).toHaveURL(/#challenge$/);
  });

  for (const exercise of EXERCISES) {
    test(`${exercise.id}: the solution wins every game, the starter and the control win none`, async ({ page }) => {
      await page.goto('./#challenge');
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      expect(await wins(page, exercise.starter)).toBe(0);
      expect(await wins(page, exercise.control)).toBe(0);
      await expect(page.locator('#student-trial')).toContainText(exercise.controlSays);
      expect(await wins(page, exercise.solution)).toBe(10);
      await expect(page.locator('#student-success')).toHaveText(/100/);

      // The solution on the page is the program that was just measured.
      await page.locator('#student-worked summary').click();
      await expect(page.locator('#student-worked-code')).toHaveText(exercise.solution);
      await page.locator('#student-load-worked').click();
      await expect(page.locator('#student-code')).toHaveValue(exercise.solution);
    });
  }

  test('a result stays until the program really changes, and every run is new', async ({ page }) => {
    await page.goto('./#challenge');
    const state = page.locator('#student-state');
    expect(await wins(page, FIRST.solution)).toBe(10);
    const first = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(state).toHaveAttribute('data-state', 'complete');
    await expect(state).toHaveAttribute('data-run-id', first);

    await page.locator('#student-code').fill(`${FIRST.solution}\n# a real change\n`);
    await expect(state).toHaveAttribute('data-state', 'retired');
    await expect(state).toContainText('Run again');

    await page.locator('#student-run').click();
    await expect(state).not.toHaveAttribute('data-run-id', first);
    const second = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-run').dispatchEvent('click');
    await expect(state).toHaveAttribute('data-state', 'complete', RUNTIME);
    await expect(state).toHaveAttribute('data-run-id', second);
  });

  test('breaking a rule of the game is an error, never a win, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    for (const { body, says } of LAB.misuse) {
      await expectError(page, `${LAB.define}\n    ${body}\n`, says);
    }
    expect(await wins(page, FIRST.solution)).toBe(10);
  });

  test('exceptions, missing answers and endless loops are named, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    await expectError(page, `${LAB.define}\n    raise RuntimeError("student marker")\n`, 'student marker');
    await expectError(page, `${LAB.define}\n    pass\n`, 'finished without returning anything');
    await expectError(page, `${LAB.define}\n    while True:\n        pass\n`, 'exceeded its 4000 ms time limit');
    expect(await wins(page, FIRST.solution)).toBe(10);
  });

  test('when Python cannot load, the page says so and still offers the kit', async ({ page }) => {
    await page.route('**/pyodide/**', (route) => route.abort());
    await page.goto('./#challenge');
    await expectError(page, FIRST.solution, 'Python could not be loaded');
    await expect(page.locator('#student-python-kit a')).toBeVisible();
  });

  test('shared links carry the program without running it, and bad links are refused', async ({ page, context }) => {
    await page.goto('./#challenge');
    await page.locator('#student-code').fill(FIRST.control);
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').evaluate((node) =>
      (node as HTMLInputElement).value || (node as HTMLAnchorElement).href || node.textContent || '',
    );
    expect(link).toContain('#share=');

    await page.locator('#student-code').fill(`# ${'x'.repeat(9000)}\n${FIRST.control}`);
    await page.locator('#student-share').click();
    await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');
    await expect(page.locator('#student-share-link')).toBeHidden();

    for (const [url, opened] of [[link, true], [`${page.url().split('#')[0]}#share=not-really-base64!!`, false]] as const) {
      const other = await context.newPage();
      const requested: string[] = [];
      other.on('request', (request) => requested.push(request.url()));
      await other.goto(url);
      if (opened) await expect(other.locator('#student-code')).toHaveValue(FIRST.control);
      else await expect(other.locator('#student-share-status')).toContainText('damaged');
      await expect(other.locator('#student-completed')).toHaveText('0');
      expect(requested.some((request) => request.includes('/pyodide/'))).toBe(false);
      await other.close();
    }
  });

  for (const [name, width] of [['desktop', 1280], ['phone', 380], ['small phone', 320]] as const) {
    test(`the finished panel passes axe and fits a ${name} screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('./#challenge');
      expect(await wins(page, FIRST.solution)).toBe(10);
      await page.locator('#student-worked summary').click();
      const results = await new AxeBuilder({ page }).include('#challenge').include(LAB.reading).analyze();
      expect(results.violations).toEqual([]);
      const tooWide = await page.locator(`#challenge, ${LAB.reading}`).evaluateAll((nodes) =>
        nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.id),
      );
      expect(tooWide).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});
