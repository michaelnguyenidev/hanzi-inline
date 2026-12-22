import type { Page } from '@playwright/test';
import { lookup } from '../../core/reading';
import { chooseMethod, expect, lishuFaces, MARKER, markerIds, METHOD_COUNT, storeZhuyinLook, test, ZHUYIN_LOOKS, type ZhuyinLook } from './fixtures';

// Methods B1, B2, B3 (ids `ruby-pinyin`, `ruby-zhuyin`, `ruby-hanviet`): <ruby> over each Han character. One suite, run
// once per method: the three share one page walker and differ only in what they draw. Test names carry the R numbers
// of #7 (all of R1-R10 for every method, #9 V3), plus the examples of #9 (V1, V2). B2 runs once per look (#13 AC4, AC5):
// zhuyin at the side or on top, page font or clerical script. What each look draws is in ruby-zhuyin.spec.ts.
import type { ReadingChar } from '../../core/reading';

interface Method {
  name: string; // B1, B3, or B2 with its look
  id: 'ruby-pinyin' | 'ruby-zhuyin' | 'ruby-hanviet';
  label: string; // the part of the popup label before the parenthesis
  full: string; // the whole popup label
  annotate: (r: ReadingChar) => string | null; // what the method draws, as the core gives it
  example: { selector: string; skip: number; drawn: string[] }; // a first-hand example from the issue
  look?: ZhuyinLook; // B2 only
}

const METHODS: Method[] = [
  { name: 'B1', id: 'ruby-pinyin', label: 'B1 — Ruby pinyin', full: 'B1 — Ruby pinyin (chỉ pinyin)', annotate: (r) => r.pinyin,
    example: { selector: 'body > p:nth-of-type(1)', skip: 1, drawn: ['kàn', 'zhe'] } }, // 我看著
  ...ZHUYIN_LOOKS.map((look): Method => ({
    name: `B2 ${look.position}/${look.font}`, look,
    id: 'ruby-zhuyin', label: 'B2 — Ruby zhuyin', full: 'B2 — Ruby zhuyin (chỉ zhuyin)', annotate: (r) => r.zhuyin,
    example: { selector: 'body > p:nth-of-type(1)', skip: 1, drawn: ['ㄎㄢˋ', '˙ㄓㄜ'] } })), // 我看著
  { name: 'B3', id: 'ruby-hanviet', label: 'B3 — Ruby Hán Việt', full: 'B3 — Ruby Hán Việt (chỉ Hán Việt)', annotate: (r) => r.hanViet[0] ?? null,
    example: { selector: 'body > p:nth-of-type(2)', skip: 0, drawn: ['ngân', 'hàng'] } }, // 銀行
];

const KEEP = ['input', 'textarea', '[contenteditable]', 'pre', 'script', 'style'];

for (const m of METHODS) {
  const LABEL = m.label;
  const RUBY = `ruby[${MARKER}="${m.id}"]`;
  const LOG = `[phien-am] ${m.id}:`;

  const rubyCount = (page: Page, scope = 'body') => page.locator(`${scope} ${RUBY}`).count();
  const bodyHtml = (page: Page) => page.evaluate(() => document.body.innerHTML);
  const leftovers = (page: Page) => page.evaluate((m) => document.querySelectorAll(`[${m}]`).length, MARKER);

  // The annotation as the page draws it: the ::before content of each <rt>, in order. B2 at the side draws one symbol
  // per line and the tone mark in ::after; joined, that is the zhuyin again.
  const drawn = (page: Page, selector: string) =>
    page.evaluate(
      ({ selector, ruby }) =>
        [...document.querySelectorAll(selector.split(',').map((s) => `${s} ${ruby} > rt`).join(','))].map((rt) =>
          ['::before', '::after']
            .map((pseudo) => getComputedStyle(rt, pseudo).content)
            .map((content) => (content === 'none' ? '' : content.replace(/^"|"$/g, '').replace(/\\a |\n/g, '')))
            .join(''),
        ),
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

  async function enableRuby(page: Page, popup: Page): Promise<string> {
    if (m.look) await storeZhuyinLook(popup, m.look);
    const pass = firstPass(page);
    await chooseMethod(popup, LABEL);
    return pass;
  }

  test(`[${m.name}] R1/V1: the popup offers "${m.full}" with id ${m.id}`, async ({ openPopup }) => {
    const popup = await openPopup();
    await expect(popup.locator('input[name="method"]')).toHaveCount(METHOD_COUNT);
    await expect(popup.getByLabel(m.full)).toHaveAttribute('value', m.id);
  });

  test(`[${m.name}] R2/V2: every Han character in headings and paragraphs shows what the core returns`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    const texts = await page.evaluate(() => [...document.querySelectorAll('h1, h2, body > p')].map((el) => el.textContent ?? ''));
    await enableRuby(page, popup);

    // A character the core has no reading for (B3 only) stays plain text and draws nothing.
    const all = await drawn(page, 'h1, h2, body > p');
    const expected = texts.flatMap((t) => lookup(t).filter((r) => r.isHan).map(m.annotate)).filter((a) => a !== null);
    expect(all).toEqual(expected);
    expect(all.length).toBeGreaterThan(40);

    // The example named in the issue for this method, read from the page itself.
    const example = await drawn(page, m.example.selector);
    expect(example.slice(m.example.skip, m.example.skip + m.example.drawn.length)).toEqual(m.example.drawn);
  });

  test(`[${m.name}] R2 + R10: ignores the reading toggles (always its own reading)`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    for (const name of ['Pinyin', 'Zhuyin', 'Hán Việt']) await popup.getByRole('checkbox', { name }).uncheck();
    await enableRuby(page, popup);
    expect((await drawn(page, 'h1')).length).toBe(4);
  });

  test(`[${m.name}] R3: inputs, textareas, editable areas, pre/code, script and style are not touched`, async ({ openTestPage, openPopup }) => {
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
    await enableRuby(page, popup);
    expect(await rubyCount(page)).toBeGreaterThan(0);
    expect(await snapshot()).toEqual(before);
    for (const s of KEEP) expect(await rubyCount(page, s)).toBe(0);
  });

  test(`[${m.name}] R4: a paragraph added by the page gets its annotation within 1 second`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    await enableRuby(page, popup);
    await page.click('#add');
    const expected = lookup('這是後來加入的段落').filter((r) => m.annotate(r) !== null).length; // all 9 for B1/B2
    await expect.poll(() => rubyCount(page, '#dynamic'), { timeout: 1000 }).toBe(expected);
  });

  test(`[${m.name}] R5: copying gives the original text, and body.textContent does not change`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    const before = await page.evaluate(() => document.body.textContent);
    await enableRuby(page, popup);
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
    test(`[${m.name}] R6: switching ${m.name} → ${next} leaves no marker, the same body HTML and the same Text objects`, async ({ openTestPage, openPopup }) => {
      const page = await openTestPage();
      const popup = await openPopup();
      await recordTextNodes(page);
      const html = await bodyHtml(page);
      await enableRuby(page, popup);
      expect(await lishuFaces(page)).toBe(m.look?.font === 'lishu' ? 1 : 0);
      expect(await sameTextNodes(page)).toBe(4); // the originals (h1 and three paragraphs) really were taken out

      await chooseMethod(popup, next);
      await expect.poll(() => rubyCount(page)).toBe(0);
      if (next === 'Tắt') await expect.poll(() => leftovers(page)).toBe(0);
      expect(await markerIds(page)).not.toContain(m.id);
      // A marks the elements that keep their own font (font-keep-N); apart from that the body must be the original.
      expect((await bodyHtml(page)).replace(/ data-phien-am="font-keep-\d+"/g, '')).toBe(html);
      expect(await sameTextNodes(page)).toBe(0);
      expect(await lishuFaces(page)).toBe(0);
    });
  }

  test(`[${m.name}] R7: 10 rapid switches between Tắt, A, ${m.name} and Dummy B end on the last choice, with no "Tắt chưa sạch"`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    if (m.look) await storeZhuyinLook(popup, m.look);
    const html = await bodyHtml(page);
    const warnings: string[] = [];
    page.on('console', (msg) => msg.text().includes('Tắt chưa sạch') && warnings.push(msg.text()));

    const labels = [LABEL, 'A — Đổi font', 'Tắt', LABEL, 'Dummy B', LABEL, 'Tắt', 'Dummy B', 'A — Đổi font', LABEL];
    for (const label of labels) await popup.getByLabel(label).check({ noWaitAfter: true });

    await expect.poll(() => rubyCount(page)).toBeGreaterThan(40);
    await page.waitForTimeout(500); // let any switch still queued run
    expect(new Set(await markerIds(page))).toEqual(new Set([m.id]));
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('p')!).fontFamily)).not.toContain('Bpmf');

    await chooseMethod(popup, 'Tắt');
    await expect.poll(() => leftovers(page)).toBe(0);
    expect(await bodyHtml(page)).toBe(html);
    expect(warnings).toEqual([]);
  });

  test(`[${m.name}] R8: a 2,000-paragraph page is processed in small batches without blocking the page`, async ({ openTestPage, openPopup }, testInfo) => {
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
    const log = await enableRuby(page, popup);
    const wall = Date.now() - started;
    const maxGap = await page.evaluate(() => (window as unknown as { __maxGap: number }).__maxGap);

    const stats = /(\d+) text node\(s\) in (\d+) ms, (\d+) batch\(es\), longest (\d+) ms/.exec(log);
    expect(stats).not.toBeNull();
    const [nodes, ms, batches, longest] = stats!.slice(1).map(Number) as [number, number, number, number];
    const report = `R8 measured (${m.name}) — ${nodes} text nodes in ${ms} ms, ${batches} batches, longest batch ${longest} ms; ` +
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

  test(`[${m.name}] R9: a page that keeps updating its own text: no uncaught error, and after Tắt it shows its latest content`, async ({ openTestPage, openPopup }, testInfo) => {
    const page = await openTestPage('/framework.html');
    const popup = await openPopup();
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    const extensionErrors: string[] = [];
    page.on('console', (msg) => msg.type() === 'error' && extensionErrors.push(msg.text()));

    await enableRuby(page, popup);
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
      `R9 measured (${m.name}) — while on (${SAMPLES} samples): ` +
      regions.map((r) => `${r} text matches model ${match[r]}/${SAMPLES}, has ruby ${withRuby[r]}/${SAMPLES}`).join('; ') +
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

  test(`[${m.name}] R10: Tắt leaves the page untouched, and ${m.name} never re-processes its own inserts`, async ({ openTestPage, openPopup, baseUrl, requests }) => {
    const page = await openTestPage();
    const html = await bodyHtml(page);
    await page.waitForTimeout(500);
    expect(await bodyHtml(page)).toBe(html); // Tắt is the default: nothing changed
    expect(await leftovers(page)).toBe(0);

    const popup = await openPopup();
    const passes: string[] = [];
    page.on('console', (msg) => msg.text().startsWith(LOG) && passes.push(msg.text()));
    await enableRuby(page, popup);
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
}
