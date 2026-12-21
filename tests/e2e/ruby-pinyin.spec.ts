import type { Page } from '@playwright/test';
import { lookup } from '../../core/reading';
import { chooseMethod, expect, MARKER, markerIds, METHOD_COUNT, test } from './fixtures';

// Method B1 (id `ruby-pinyin`): <ruby> pinyin over each Han character. Test names carry the issue's R numbers (#7).

const LABEL = 'B1 — Ruby pinyin';
const RUBY = `ruby[${MARKER}="ruby-pinyin"]`;
const LOG = '[phien-am] ruby-pinyin:';
const KEEP = ['input', 'textarea', '[contenteditable]', 'pre', 'script', 'style'];

const rubyCount = (page: Page, scope = 'body') => page.locator(`${scope} ${RUBY}`).count();
const bodyHtml = (page: Page) => page.evaluate(() => document.body.innerHTML);
const leftovers = (page: Page) => page.evaluate((m) => document.querySelectorAll(`[${m}]`).length, MARKER);

// Pinyin as the page draws it: the ::before content of each <rt>, in order.
const drawnPinyin = (page: Page, selector: string) =>
  page.evaluate(
    ({ selector, ruby }) =>
      [...document.querySelectorAll(selector.split(',').map((s) => `${s} ${ruby} > rt`).join(','))].map((rt) => getComputedStyle(rt, '::before').content.replace(/^"|"$/g, '')),
    { selector, ruby: RUBY },
  );

// Waits until the first pass over the page is logged, and returns that log line.
function firstPass(page: Page): Promise<string> {
  return new Promise((resolve) => {
    const listener = (msg: { text(): string }) => {
      if (msg.text().startsWith(LOG)) {
        page.off('console', listener);
        resolve(msg.text());
      }
    };
    page.on('console', listener);
  });
}

async function enableB1(page: Page, popup: Page): Promise<string> {
  const pass = firstPass(page);
  await chooseMethod(popup, LABEL);
  return pass;
}

test('R1: the popup offers "B1 — Ruby pinyin (chỉ pinyin)" with id ruby-pinyin', async ({ openPopup }) => {
  const popup = await openPopup();
  await expect(popup.getByRole('radio')).toHaveCount(METHOD_COUNT);
  await expect(popup.getByLabel('B1 — Ruby pinyin (chỉ pinyin)')).toHaveAttribute('value', 'ruby-pinyin');
});

test('R2: every Han character in headings and paragraphs shows the pinyin the core returns', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const texts = await page.evaluate(() => [...document.querySelectorAll('h1, h2, body > p')].map((el) => el.textContent ?? ''));
  await enableB1(page, popup);

  const all = await drawnPinyin(page, 'h1, h2, body > p');
  const expected = texts.flatMap((t) => lookup(t).filter((r) => r.isHan).map((r) => r.pinyin));
  expect(all).toEqual(expected);
  expect(all.length).toBeGreaterThan(40);

  // The two examples named in the issue, read from the page itself.
  const first = await drawnPinyin(page, 'body > p:nth-of-type(1)');
  expect(first.slice(1, 3)).toEqual(['kàn', 'zhe']); // 我看著
  const second = await drawnPinyin(page, 'body > p:nth-of-type(2)');
  expect(second.slice(0, 2)).toEqual(['yín', 'háng']); // 銀行
});

test('R2 + R10: B1 ignores the reading toggles (always pinyin)', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await popup.getByRole('checkbox', { name: 'Pinyin' }).uncheck();
  await enableB1(page, popup);
  expect((await drawnPinyin(page, 'h1')).length).toBe(4);
});

test('R3: inputs, textareas, editable areas, pre/code, script and style are not touched', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const snapshot = () =>
    page.evaluate(
      (selectors) =>
        selectors.map((s) => {
          const el = document.querySelector(s) as HTMLInputElement;
          return { s, html: el.outerHTML, value: 'value' in el ? el.value : null };
        }),
      KEEP,
    );
  const before = await snapshot();
  await enableB1(page, popup);
  expect(await rubyCount(page)).toBeGreaterThan(0);
  expect(await snapshot()).toEqual(before);
  for (const s of KEEP) expect(await rubyCount(page, s)).toBe(0);
});

test('R4: a paragraph added by the page gets pinyin within 1 second', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await enableB1(page, popup);
  await page.click('#add');
  await expect.poll(() => rubyCount(page, '#dynamic'), { timeout: 1000 }).toBe(9); // 這是後來加入的段落
});

test('R5: copying gives the original text, and body.textContent does not change', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const before = await page.evaluate(() => document.body.textContent);
  await enableB1(page, popup);
  expect(await rubyCount(page)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.body.textContent)).toBe(before);

  const selected = await page.evaluate(() => {
    const out: { text: string; selected: string }[] = [];
    for (const el of document.querySelectorAll('h1, body > p')) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      out.push({ text: el.textContent ?? '', selected: sel.toString() });
    }
    return out;
  });
  for (const { text, selected: s } of selected) expect(s).toBe(text);

  // The same through the clipboard path a person uses: select all, copy, read back.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.bringToFront();
  await page.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('body > p')!);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
  });
  await page.keyboard.press('ControlOrMeta+C');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('我看著他長大，他還是很快樂。');
});

// Records the page's own text nodes (and their parents) in the page, before B1 runs.
async function recordTextNodes(page: Page) {
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes: { node: Text; parent: Node | null }[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push({ node: n as Text, parent: n.parentNode });
    (window as unknown as { __texts: typeof nodes }).__texts = nodes;
  });
}

const sameTextNodes = (page: Page) =>
  page.evaluate(() => {
    const nodes = (window as unknown as { __texts: { node: Text; parent: Node | null }[] }).__texts;
    return nodes.filter(({ node, parent }) => node.parentNode !== parent || !node.isConnected).length;
  });

for (const next of ['Tắt', 'Dummy B', 'A — Đổi font']) {
  test(`R6: switching B1 → ${next} leaves no marker, the same body HTML and the same Text objects`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    await recordTextNodes(page);
    const html = await bodyHtml(page);
    await enableB1(page, popup);
    expect(await sameTextNodes(page)).toBe(4); // the originals (h1 and three paragraphs) really were taken out

    await chooseMethod(popup, next);
    await expect.poll(() => rubyCount(page)).toBe(0);
    if (next === 'Tắt') await expect.poll(() => leftovers(page)).toBe(0);
    expect(await markerIds(page)).not.toContain('ruby-pinyin');
    // A marks the elements that keep their own font (font-keep-N); apart from that the body must be the original.
    expect((await bodyHtml(page)).replace(/ data-phien-am="font-keep-\d+"/g, '')).toBe(html);
    expect(await sameTextNodes(page)).toBe(0);
  });
}

test('R7: 10 rapid switches between Tắt, A, B1 and Dummy B end on the last choice, with no "Tắt chưa sạch"', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const html = await bodyHtml(page);
  const warnings: string[] = [];
  page.on('console', (msg) => msg.text().includes('Tắt chưa sạch') && warnings.push(msg.text()));

  const labels = [LABEL, 'A — Đổi font', 'Tắt', LABEL, 'Dummy B', LABEL, 'Tắt', 'Dummy B', 'A — Đổi font', LABEL];
  for (const label of labels) await popup.getByLabel(label).check({ noWaitAfter: true });

  await expect.poll(() => rubyCount(page)).toBeGreaterThan(40);
  await page.waitForTimeout(500); // let any switch still queued run
  expect(new Set(await markerIds(page))).toEqual(new Set(['ruby-pinyin']));
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('p')!).fontFamily)).not.toContain('Bpmf');

  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => leftovers(page)).toBe(0);
  expect(await bodyHtml(page)).toBe(html);
  expect(warnings).toEqual([]);
});

test('R8: a 2,000-paragraph page is processed in small batches without blocking the page', async ({ openTestPage, openPopup }, testInfo) => {
  test.setTimeout(60_000);
  const page = await openTestPage('/long.html');
  const popup = await openPopup();
  // The page's own timer: the longest gap between two ticks is how long the page was blocked.
  await page.evaluate(() => {
    const w = window as unknown as { __maxGap: number };
    w.__maxGap = 0;
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      w.__maxGap = Math.max(w.__maxGap, now - last);
      last = now;
    }, 5);
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => ((window as unknown as { __maxGap: number }).__maxGap = 0));

  // Chromium slows the timers of a tab that is not in front (the popup tab is), which would read as a blocked page.
  await page.bringToFront();
  const started = Date.now();
  const log = await enableB1(page, popup);
  const wall = Date.now() - started;
  const maxGap = await page.evaluate(() => (window as unknown as { __maxGap: number }).__maxGap);

  const m = /(\d+) text node\(s\) in (\d+) ms, (\d+) batch\(es\), longest (\d+) ms/.exec(log);
  expect(m).not.toBeNull();
  const [nodes, ms, batches, longest] = m!.slice(1).map(Number) as [number, number, number, number];
  const report = `R8 measured — ${nodes} text nodes in ${ms} ms, ${batches} batches, longest batch ${longest} ms; ` +
    `page timer longest gap ${Math.round(maxGap)} ms; popup click to done ${wall} ms`;
  console.log(report);
  testInfo.annotations.push({ type: 'R8', description: report });

  expect(nodes).toBe(2001); // h1 + 2,000 paragraphs
  expect(batches).toBeGreaterThan(10);
  expect(longest).toBeLessThan(100);
  expect(maxGap).toBeLessThan(250);
  expect(await page.locator(`#content > p:not(:has(${RUBY}))`).count()).toBe(0);
});

interface FrameworkState {
  tick: number;
  model: Record<string, string>;
  shown: Record<string, string>;
  refConnected: boolean;
  probeConnected: boolean;
  probeErrors: string[];
}
const framework = (page: Page) => page.evaluate(() => (window as unknown as { __framework: () => FrameworkState }).__framework());

test('R9: a page that keeps updating its own text: no uncaught error, and after Tắt it shows its latest content', async ({ openTestPage, openPopup }, testInfo) => {
  const page = await openTestPage('/framework.html');
  const popup = await openPopup();
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  const extensionErrors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && extensionErrors.push(msg.text()));

  await enableB1(page, popup);
  await expect.poll(() => rubyCount(page, '#ref')).toBeGreaterThan(0);

  // While B1 is on: how often does each region show what the page's model says?
  const regions = ['ref', 'text-content', 'list', 'probe'];
  const match: Record<string, number> = Object.fromEntries(regions.map((r) => [r, 0]));
  const withRuby: Record<string, number> = Object.fromEntries(regions.map((r) => [r, 0]));
  const SAMPLES = 20;
  for (let i = 0; i < SAMPLES; i++) {
    await page.waitForTimeout(75);
    const s = await framework(page);
    for (const r of regions) if (s.shown[r] === s.model[r]) match[r]!++;
    for (const r of regions) if ((await rubyCount(page, `#${r}`)) > 0) withRuby[r]!++;
  }
  const on = await framework(page);

  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => leftovers(page)).toBe(0);
  // Ticks keep running while Tắt is applied, so the baseline for "no more errors" is read once B1 is gone.
  const atOff = await framework(page);
  await page.waitForTimeout(250);
  const off = await framework(page);

  const report =
    `R9 measured — while on (${SAMPLES} samples): ` +
    regions.map((r) => `${r} text matches model ${match[r]}/${SAMPLES}, has pinyin ${withRuby[r]}/${SAMPLES}`).join('; ') +
    `; probe removeChild on its held Text failed ${on.probeErrors.length}× (${[...new Set(on.probeErrors)].join(', ') || 'none'}) ` +
    `while on, ${off.probeErrors.length - atOff.probeErrors.length}× after Tắt; uncaught page errors ${pageErrors.length}`;
  console.log(report);
  testInfo.annotations.push({ type: 'R9', description: report });

  expect(pageErrors).toEqual([]);
  expect(extensionErrors.filter((t) => t.includes('[phien-am]'))).toEqual([]);
  expect(off.shown).toEqual(off.model);
  expect(off.refConnected).toBe(true);
  expect(off.probeConnected).toBe(true);
  expect(off.probeErrors.length).toBe(atOff.probeErrors.length); // nothing fails any more once B1 is off
  for (const r of ['ref', 'text-content', 'list']) expect(match[r]).toBe(SAMPLES);
});

test('R10: Tắt leaves the page untouched, and B1 never re-processes its own inserts', async ({ openTestPage, openPopup, baseUrl, requests }) => {
  const page = await openTestPage();
  const html = await bodyHtml(page);
  await page.waitForTimeout(500);
  expect(await bodyHtml(page)).toBe(html); // Tắt is the default: nothing changed
  expect(await leftovers(page)).toBe(0);

  const popup = await openPopup();
  const passes: string[] = [];
  page.on('console', (msg) => msg.text().startsWith(LOG) && passes.push(msg.text()));
  await enableB1(page, popup);
  const count = await rubyCount(page);
  await page.waitForTimeout(1000);
  expect(passes).toHaveLength(1); // its own inserts did not trigger another pass
  expect(await rubyCount(page)).toBe(count);
  expect(await page.locator(`${RUBY} ${RUBY}, span[${MARKER}] span[${MARKER}]`).count()).toBe(0);

  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => leftovers(page)).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
  const stray = requests.filter((url) => !url.startsWith(baseUrl) && !url.startsWith('chrome-extension://') && !url.startsWith('data:'));
  expect(stray).toEqual([]);
});
