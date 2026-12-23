import type { Page } from '@playwright/test';
import { lookup } from '../../core/reading';
import { annotateFor } from '../../renderers/ruby';
import type { RubySettings } from '../../utils/settings';
import { chooseMethod, COMBINATIONS, expect, lishuFaces, MARKER, markerIds, nameOf, storeSettings, test, usedFonts } from './fixtures';

// Method Ruby (id `ruby`). Its options make sixteen combinations: four readings, Hán Việt below or not, two fonts (#15 AC2).
// What a combination draws (R2), copying (R5) and going back to the page as it was (R6) run for all sixteen; the whole
// suite R1-R10 (the numbers of #7) for the four in FULL. How zhuyin at the side and clerical script look, and where lines
// break, is in ruby-zhuyin.spec.ts.

const FULL = ['zhuyin-side, page', 'zhuyin-top + Hán Việt, page', 'pinyin + Hán Việt, page', 'zhuyin-side + Hán Việt, lishu'];

/** A Han character as the page draws it. */
interface Drawn {
  char: string;
  reading: string | null;
  hanViet: string | null;
}

// The markers: `ruby` is on the wrappers and on the outermost <ruby> of a character, the others on the parts inside it.
const RUBY = `ruby[${MARKER}="ruby"]`;
const WRAPPER = `span[${MARKER}="ruby"]`;
const FONT = `span[${MARKER}="ruby-font"]`;
const LOG = '[phien-am] ruby:';
const KEEP = ['input', 'textarea', '[contenteditable]', 'pre', 'script', 'style'];

const rubyCount = (page: Page, scope = 'body') => page.locator(`${scope} ${RUBY}`).count();
const bodyHtml = (page: Page) => page.evaluate(() => document.body.innerHTML);
const leftovers = (page: Page) => page.evaluate((m) => document.querySelectorAll(`[${m}]`).length, MARKER);

// The annotated characters in order, as the page draws them: the ::before (and ::after) content of each <rt>. Zhuyin at the
// side draws one symbol per line and the tone mark in ::after; joined, that is the zhuyin again.
const drawn = (page: Page, selector: string): Promise<Drawn[]> =>
  page.evaluate(
    ({ selector, ruby }) => {
      const text = (rt: Element | null) =>
        rt &&
        ['::before', '::after']
          .map((pseudo) => getComputedStyle(rt, pseudo).content)
          .map((content) => (content === 'none' ? '' : content.replace(/^"|"$/g, '').replace(/\\a |\n/g, '')))
          .join('');
      return [...document.querySelectorAll(selector.split(',').map((s) => `${s} ${ruby}`).join(','))].map((el) => ({
        char: el.textContent!,
        reading: text(el.querySelector(':scope > rt[data-rt]')),
        hanViet: text(el.querySelector('rt[data-hv]')),
      }));
    },
    { selector, ruby: RUBY },
  );

/** What the core says a combination draws for a text. A character with neither a reading nor Hán Việt is not annotated. */
const expected = (text: string, options: RubySettings): Drawn[] =>
  lookup(text).flatMap((r) => {
    const annotation = r.isHan ? annotateFor(options)(r) : null;
    return annotation ? [{ char: r.char, ...annotation }] : [];
  });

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

async function enableRuby(page: Page, popup: Page, options: RubySettings): Promise<string> {
  await storeSettings(popup, { ruby: options });
  const pass = firstPass(page);
  await chooseMethod(popup, 'Ruby');
  return pass;
}

// Records the page's own text nodes (and their parents) in the page, before Ruby runs.
async function recordTextNodes(page: Page) {
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes: { node: Text; parent: Node | null }[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push({ node: n as Text, parent: n.parentNode });
    (window as unknown as { __texts: typeof nodes }).__texts = nodes;
  });
}

const movedTextNodes = (page: Page) =>
  page.evaluate(() => {
    const nodes = (window as unknown as { __texts: { node: Text; parent: Node | null }[] }).__texts;
    return nodes.filter(({ node, parent }) => node.parentNode !== parent || !node.isConnected).length;
  });

const TEXTS = 'h1, h2, body > p'; // everything on basic.html that may be annotated

for (const ruby of COMBINATIONS) {
  const name = nameOf(ruby);
  const nothing = ruby.reading === 'none' && !ruby.hanViet && ruby.font === 'page';
  const fontOnly = ruby.reading === 'none' && !ruby.hanViet && ruby.font === 'lishu';
  // With nothing to show no pass is made, so there is no log line to wait for.
  const enable = async (page: Page, popup: Page) => {
    if (!nothing) return void (await enableRuby(page, popup, ruby));
    await storeSettings(popup, { ruby });
    await chooseMethod(popup, 'Ruby');
    await page.waitForTimeout(500);
  };

  test(`[${name}] R2, #15 AC2: draws exactly what the core returns, for every Han character in headings and paragraphs`, async ({ openTestPage, openPopup, requests }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    await page.evaluate(() => (document.querySelector('h2')!.textContent += '（人々𠮷）')); // 々 has no Hán Việt, 𠮷 no reading at all
    const texts = await page.evaluate((s) => [...document.querySelectorAll(s)].map((el) => el.textContent ?? ''), TEXTS);
    const html = await bodyHtml(page);
    await recordTextNodes(page);
    await enable(page, popup);

    if (nothing) { // #15 AC4: the page is not touched at all
      expect(await leftovers(page)).toBe(0);
      expect(await bodyHtml(page)).toBe(html);
      expect(await movedTextNodes(page)).toBe(0);
      return;
    }
    const all = await drawn(page, TEXTS);
    expect(all).toEqual(texts.flatMap((text) => expected(text, ruby)));
    // First-hand examples (#7, #9), not taken from the core: 看著 in the first paragraph, 銀行 in the second.
    if (!fontOnly) {
      const zhuyin = ruby.reading.startsWith('zhuyin');
      const some = (await drawn(page, 'body > p:nth-of-type(1)')).slice(1, 3).concat((await drawn(page, 'body > p:nth-of-type(2)')).slice(0, 2));
      expect(some.map((d) => d.reading)).toEqual(
        ruby.reading === 'none' ? [null, null, null, null] : zhuyin ? ['ㄎㄢˋ', '˙ㄓㄜ', 'ㄧㄣˊ', 'ㄏㄤˊ'] : ['kàn', 'zhe', 'yín', 'háng'],
      );
      expect(some.slice(2).map((d) => d.hanViet)).toEqual(ruby.hanViet ? ['ngân', 'hàng'] : [null, null]);
    }
    if (fontOnly) expect(requests.filter((url) => url.endsWith('/reading.js'))).toEqual([]);
    else expect(all.length).toBeGreaterThan(40);

    // In clerical script, every Han character that is not annotated is in a font span, and nothing else is.
    const inFont = await page.evaluate((s) => [...document.querySelectorAll(s)].map((el) => el.textContent).join(''), FONT);
    const annotated = all.map((d) => d.char);
    const others = texts.flatMap((text) => lookup(text).filter((r) => r.isHan).map((r) => r.char)).filter((char) => {
      if (char !== annotated[0]) return true;
      annotated.shift();
      return false;
    });
    expect(others).toContain('𠮷');
    expect(inFont).toBe(ruby.font === 'lishu' ? others.join('') : '');
    if (ruby.font === 'lishu') {
      const cdp = await page.context().newCDPSession(page);
      const first = fontOnly ? FONT : ruby.hanViet && ruby.reading !== 'none' ? `ruby[${MARKER}="ruby-hv"]` : RUBY;
      expect((await usedFonts(cdp, first)).join()).toMatch(/MOE-Li|教育部隸書/);
    }
  });

  test(`[${name}] R5, #15 AC8: copying gives the original text, and body.textContent does not change`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    const before = await page.evaluate(() => document.body.textContent);
    await enable(page, popup);
    expect((await leftovers(page)) > 0).toBe(!nothing);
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

    // The same through the clipboard path a person uses: select, copy, read back. Narrow, so the text is on several lines.
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.bringToFront();
    await page.evaluate(() => {
      const p = document.querySelector<HTMLElement>('body > p')!;
      p.style.width = '150px';
      const range = document.createRange();
      range.selectNodeContents(p);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    });
    await page.keyboard.press('ControlOrMeta+C');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('我看著他長大，他還是很快樂。');
  });

  for (const next of FULL.includes(name) ? (['Tắt', 'Tooltip', 'Đổi font'] as const) : (['Tắt'] as const)) {
    test(`[${name}] R6, #15 AC8: switching to ${next} leaves no marker, the same body HTML and the same Text objects`, async ({ openTestPage, openPopup }) => {
      const page = await openTestPage();
      const popup = await openPopup();
      await recordTextNodes(page);
      const html = await bodyHtml(page);
      await enable(page, popup);
      expect(await lishuFaces(page)).toBe(ruby.font === 'lishu' ? 1 : 0);
      expect(await movedTextNodes(page)).toBe(nothing ? 0 : 4); // the originals (h1 and three paragraphs) really were taken out

      await chooseMethod(popup, next);
      await expect.poll(async () => (await markerIds(page)).filter((id) => id.startsWith('ruby'))).toEqual([]);
      if (next === 'Tắt') await expect.poll(() => leftovers(page)).toBe(0);
      else await expect.poll(() => markerIds(page)).toContain(next === 'Tooltip' ? 'tooltip' : 'font');
      // Đổi font marks the elements that keep their own font (font-keep-N); apart from that the body must be the original.
      expect((await bodyHtml(page)).replace(/ data-phien-am="font-keep-\d+"/g, '')).toBe(html);
      expect(await movedTextNodes(page)).toBe(0);
      expect(await lishuFaces(page)).toBe(0);
    });
  }
}

for (const reading of ['zhuyin-side', 'zhuyin-top', 'pinyin', 'none'] as const) {
  test(`#15 AC3: Hán Việt is below the character with reading ${reading}`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    await enableRuby(page, popup, { reading, hanViet: true, font: 'page' });
    const boxes = await page.evaluate(
      (ruby) =>
        [...document.querySelectorAll(`body > p ${ruby}:has(rt[data-hv])`)].map((el) => {
          const range = document.createRange();
          range.selectNodeContents(document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!);
          const box = (r?: DOMRect) => r && { left: r.left, right: r.right, top: r.top, bottom: r.bottom, middle: (r.top + r.bottom) / 2 };
          return {
            char: box(range.getBoundingClientRect())!,
            hv: box(el.querySelector('rt[data-hv]')!.getBoundingClientRect())!,
            reading: box(el.querySelector(':scope > rt[data-rt]')?.getBoundingClientRect()),
          };
        }),
      RUBY,
    );
    expect(boxes.length).toBeGreaterThan(30);
    for (const { char, hv, reading: above } of boxes) {
      expect(hv.top).toBeGreaterThanOrEqual(char.middle);
      expect(hv.bottom).toBeGreaterThan(char.bottom);
      expect(hv.left).toBeLessThan(char.right);
      expect(hv.right).toBeGreaterThan(char.left);
      expect(above === undefined).toBe(reading === 'none');
      if (reading === 'zhuyin-side') expect(above!.left).toBeGreaterThanOrEqual(char.right - 0.5);
      else if (above) expect(above.bottom).toBeLessThanOrEqual(char.middle);
    }
  });
}

for (const m of COMBINATIONS.map((ruby) => ({ name: nameOf(ruby), ruby })).filter(({ name }) => FULL.includes(name))) {
  test(`[${m.name}] R1: chosen with the popup's own controls, the page draws it; the tooltip's options change nothing`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    await storeSettings(popup, { tooltip: { pinyin: false, zhuyin: false, hanViet: true } });
    const label = { 'zhuyin-side': 'Zhuyin bên phải', 'zhuyin-top': 'Zhuyin trên đầu', pinyin: 'Pinyin', none: 'Không' }[m.ruby.reading];
    await chooseMethod(popup, 'Ruby');
    await popup.getByRole('radio', { name: label, exact: true }).check();
    await popup.getByRole('checkbox', { name: 'Hán Việt (dưới chữ)' }).setChecked(m.ruby.hanViet);
    await popup.getByRole('radio', { name: m.ruby.font === 'lishu' ? 'Lệ thư' : 'Font của trang' }).check();
    await expect.poll(() => drawn(page, 'body > p')).toEqual(
      ['我看著他長大，他還是很快樂。', '銀行的行長說：「這件事得好好想想，我們得到的結果還不夠。」', '他為了大家，一直為人民服務。'].flatMap((text) => expected(text, m.ruby)),
    );
    await expect.poll(() => lishuFaces(page)).toBe(m.ruby.font === 'lishu' ? 1 : 0);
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
    await enableRuby(page, popup, m.ruby);
    expect(await rubyCount(page)).toBeGreaterThan(0);
    expect(await snapshot()).toEqual(before);
    for (const s of KEEP) expect(await rubyCount(page, s)).toBe(0);
  });

  test(`[${m.name}] R4: a paragraph added by the page gets its annotation within 1 second`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    await enableRuby(page, popup, m.ruby);
    await page.click('#add');
    const count = expected('這是後來加入的段落', m.ruby).length;
    await expect.poll(() => rubyCount(page, '#dynamic'), { timeout: 1000 }).toBe(count);
  });

  test(`[${m.name}] R7: 10 rapid switches between Tắt, Đổi font, Ruby and Tooltip end on the last choice, with no "Tắt chưa sạch"`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    await storeSettings(popup, { ruby: m.ruby });
    const html = await bodyHtml(page);
    const warnings: string[] = [];
    page.on('console', (msg) => msg.text().includes('Tắt chưa sạch') && warnings.push(msg.text()));

    const labels = ['Ruby', 'Đổi font', 'Tắt', 'Ruby', 'Tooltip', 'Ruby', 'Tắt', 'Tooltip', 'Đổi font', 'Ruby'] as const;
    for (const label of labels) await chooseMethod(popup, label);

    await expect.poll(() => rubyCount(page)).toBeGreaterThan(40);
    await page.waitForTimeout(500); // let any switch still queued run
    expect((await markerIds(page)).filter((id) => !id.startsWith('ruby'))).toEqual([]);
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
    const log = await enableRuby(page, popup, m.ruby);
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

    await enableRuby(page, popup, m.ruby);
    await expect.poll(() => rubyCount(page, '#ref')).toBeGreaterThan(0);

    // While Ruby is on: how often does each region show what the page's model says?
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
    // Ticks keep running while Tắt is applied, so the baseline for "no more errors" is read once Ruby is gone.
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
    expect(off.probeErrors.length).toBe(atOff.probeErrors.length); // nothing fails any more once Ruby is off
    for (const r of ['ref', 'text-content', 'list']) expect(match[r]).toBe(SAMPLES);
  });

  test(`[${m.name}] R10: Tắt leaves the page untouched, and Ruby never re-processes its own inserts`, async ({ openTestPage, openPopup, baseUrl, requests }) => {
    const page = await openTestPage();
    const html = await bodyHtml(page);
    await page.waitForTimeout(500);
    expect(await bodyHtml(page)).toBe(html); // Tắt is the default: nothing changed
    expect(await leftovers(page)).toBe(0);

    const popup = await openPopup();
    const passes: string[] = [];
    page.on('console', (msg) => msg.text().startsWith(LOG) && passes.push(msg.text()));
    await enableRuby(page, popup, m.ruby);
    const count = await rubyCount(page);
    await page.waitForTimeout(1000);
    expect(passes).toHaveLength(1); // its own inserts did not trigger another pass
    expect(await rubyCount(page)).toBe(count);
    // No wrapper in a wrapper, one <ruby> of ours per character, and the parts inside it only inside it.
    expect(await page.locator(`${WRAPPER} ${WRAPPER}, ${RUBY} ${RUBY}`).count()).toBe(0);
    expect(await page.locator(RUBY).evaluateAll((all) => all.filter((el) => !/^\p{Script=Han}$/u.test(el.textContent ?? '')).length)).toBe(0);
    const inner = `ruby[${MARKER}="ruby-hv"], span[${MARKER}="ruby-box"]`;
    expect(await page.locator(inner).evaluateAll((all, ruby) => all.filter((el) => !el.parentElement!.closest(ruby)).length, RUBY)).toBe(0);
    expect((await page.locator(inner).count()) > 0).toBe(m.ruby.hanViet);

    await chooseMethod(popup, 'Tắt');
    await expect.poll(() => leftovers(page)).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
    const stray = requests.filter((url) => !url.startsWith(baseUrl) && !url.startsWith('chrome-extension://') && !url.startsWith('data:'));
    expect(stray).toEqual([]);
  });
}
