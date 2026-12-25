import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import type { RubySettings } from '../../utils/settings';
import { chooseMethod, expect, familyOf, fontsOf, MARKER, markerIds, storeSettings, test } from './fixtures';

// "Hold Alt" mode (#12). Test names carry the AC numbers of the issue.

interface Method {
  name: string; // also in the names of the screenshots
  id: 'font' | 'ruby' | 'tooltip';
  label: 'Đổi font' | 'Ruby' | 'Tooltip';
  ruby?: RubySettings;
}

const ruby = (name: string, reading: RubySettings['reading'], hanViet: boolean, font: RubySettings['font'] = 'page'): Method => ({
  name, id: 'ruby', label: 'Ruby', ruby: { reading, hanViet, font },
});
const PINYIN = ruby('pinyin', 'pinyin', false);
const RUBY_METHODS: Method[] = [
  PINYIN,
  ruby('zhuyin', 'zhuyin-side', false),
  ruby('zhuyin-lishu', 'zhuyin-side', false, 'lishu'),
  ruby('hanviet', 'none', true),
  ruby('zhuyin-hanviet', 'zhuyin-side', true), // #15 AC8
];
const FONT: Method = { name: 'font', id: 'font', label: 'Đổi font' };
const FONT_FAMILY = familyOf(fontsOf('font')[0]!.id); // the default one
const TOOLTIP: Method = { name: 'tooltip', id: 'tooltip', label: 'Tooltip' };
const TEXT_METHODS = [FONT, ...RUBY_METHODS]; // the methods that use the scope
const THRESHOLD = 150;

const bodyHtml = (page: Page) => page.evaluate(() => document.body.innerHTML);
const box = (page: Page) => page.locator(`[${MARKER}="tooltip"] .box.on`);

async function recordTextNodes(page: Page) {
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes: { node: Node; parent: Node | null }[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push({ node: n, parent: n.parentNode });
    (window as unknown as { __texts: typeof nodes }).__texts = nodes;
  });
}
const movedTextNodes = (page: Page) =>
  page.evaluate(() => (window as unknown as { __texts: { node: Node; parent: Node | null }[] }).__texts
    .filter(({ node, parent }) => node.parentNode !== parent || !node.isConnected).length);

/** Turns the mode on in the popup, for one method and scope, and waits until the page has what it loads ahead. */
async function setUp(page: Page, popup: Page, method: Method, scope: 'screen' | 'paragraph' = 'screen') {
  const ready = method.id === 'font' ? null : page.waitForRequest(/\/reading\.js$/);
  if (method.ruby) await storeSettings(popup, { ruby: method.ruby });
  await popup.getByLabel('Chỉ hiện khi giữ Alt').check(); // the scope shows only now, and not with Tooltip
  if (method !== TOOLTIP) await popup.getByLabel('Phạm vi khi giữ Alt').selectOption(scope);
  await chooseMethod(popup, method.label);
  await page.bringToFront();
  await ready;
  await page.waitForTimeout(600); // the core or the font chunks finish loading
}

/** Paragraphs (and headings) of the page that show the method, by whether they are on screen. */
const annotated = (page: Page, id: string) =>
  page.evaluate(
    ({ marker, id }) => {
      const out = { on: 0, onTotal: 0, off: 0, ids: [] as string[] };
      for (const p of document.querySelectorAll('h1, p')) {
        const r = p.getBoundingClientRect();
        const visible = r.bottom > 0 && r.top < innerHeight;
        const has = id === 'font' ? p.getAttribute(marker) === 'font-text' : p.querySelector(`ruby[${marker}="${id}"]`) !== null;
        if (visible) out.onTotal++;
        if (has) out.ids.push(p.id);
        if (has && visible) out.on++;
        if (has && !visible) out.off++;
      }
      return out;
    },
    { marker: MARKER, id },
  );

const allVisibleShown = async (page: Page, id: string) => {
  const a = await annotated(page, id);
  return a.onTotal > 0 && a.on === a.onTotal;
};

async function expectClean(page: Page, html: string) {
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(await bodyHtml(page)).toBe(html);
}

const watchLog = (page: Page) => {
  const bad: string[] = [];
  page.on('console', (m) => m.text().includes('[phien-am]') && ['warning', 'error'].includes(m.type()) && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(e.message));
  return bad;
};

const charPoint = (page: Page, selector: string, n: number) =>
  page.evaluate(
    ([sel, i]) => {
      const text = [...document.querySelector(sel as string)!.childNodes].find((c) => c.nodeType === Node.TEXT_NODE)!;
      const range = document.createRange();
      range.setStart(text, i as number);
      range.setEnd(text, (i as number) + 1);
      const r = range.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    [selector, n] as const,
  );

/**
 * The line of text nearest to the middle of the screen, from the line boxes themselves (not the extension's way of
 * looking). `near` is a few characters in: readings change where lines wrap, so a character at either end of the line can
 * end up on the line before or after. `along` is further on.
 */
const lineNearMiddle = (page: Page) =>
  page.evaluate(() => {
    const middle = innerHeight / 2;
    const away = (r: DOMRect) => Math.max(0, r.top - middle, middle - r.bottom);
    const rects = [...document.querySelectorAll('p')].flatMap((p) => {
      const range = document.createRange();
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const out: DOMRect[] = [];
      while (walker.nextNode()) {
        range.selectNodeContents(walker.currentNode);
        out.push(...[...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0));
      }
      return out;
    });
    const best = rects.reduce((a, b) => (away(b) < away(a) ? b : a));
    const y = (best.top + best.bottom) / 2;
    const left = Math.min(...rects.filter((r) => r.top <= y && r.bottom >= y).map((r) => r.left));
    return { near: { x: left + 60, y }, along: { x: left + 200, y } };
  });

// A character by its place in the text of its paragraph, which no method changes. The paragraph is remembered in the page.
const charOffsetAt = (page: Page, point: { x: number; y: number }) =>
  page.evaluate(({ x, y }) => {
    const caret = document.caretPositionFromPoint(x, y)!;
    const p = caret.offsetNode.parentElement!.closest('p')!;
    (window as unknown as { __p: Element }).__p = p;
    const before = document.createRange();
    before.setStart(p, 0);
    before.setEnd(caret.offsetNode, caret.offset);
    return Math.min(before.toString().length, p.textContent!.length - 1);
  }, point);

const charYs = (page: Page, offsets: number[]) =>
  page.evaluate((offsets) => {
    const { __p: p } = window as unknown as { __p: Element };
    return offsets.map((offset) => {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
        if (offset < n.data.length) {
          const range = document.createRange();
          range.setStart(n, offset);
          range.setEnd(n, offset + 1);
          const r = range.getBoundingClientRect();
          return (r.top + r.bottom) / 2;
        }
        offset -= n.data.length;
      }
      throw new Error('character not found');
    });
  }, offsets);

test('AC1: the popup has the switch (off) and the scope (whole screen); both are kept after a reload', async ({ openPopup }) => {
  const popup = await openPopup();
  const hold = popup.getByLabel('Chỉ hiện khi giữ Alt');
  const scope = popup.getByLabel('Phạm vi khi giữ Alt');
  await expect(hold).not.toBeChecked();
  await expect(scope).toBeHidden();
  await hold.check();
  await expect(scope).toHaveValue('screen');
  await expect(scope.locator('option')).toHaveText(['Cả phần đang thấy trên màn hình', 'Chỉ đoạn văn dưới con trỏ chuột']);
  mkdirSync('evidence', { recursive: true });
  await popup.screenshot({ path: 'evidence/hold-alt-popup.png' });

  await scope.selectOption('paragraph');
  await popup.reload();
  await expect(hold).toBeChecked();
  await expect(scope).toHaveValue('paragraph');
});

test('AC2: with the switch off, Alt does nothing and the method is on all the time', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await chooseMethod(popup, PINYIN.label);
  await expect.poll(() => page.locator('body ruby').count()).toBeGreaterThan(40);
  await page.bringToFront();
  const on = await bodyHtml(page);
  await page.keyboard.down('Alt');
  await page.waitForTimeout(400);
  expect(await bodyHtml(page)).toBe(on);
  await page.keyboard.up('Alt');
  await page.waitForTimeout(100);
  expect(await bodyHtml(page)).toBe(on);
});

for (const m of TEXT_METHODS) {
  test(`[${m.name}] AC3-AC5, screen: nothing until Alt is held 150 ms, then the text on screen only, then the page as before`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage('/long.html');
    const popup = await openPopup();
    const bad = watchLog(page);
    const html = await bodyHtml(page);
    await recordTextNodes(page);
    await setUp(page, popup, m);
    await expectClean(page, html); // AC3
    expect(await page.evaluate(() => [...document.fonts].length)).toBe(0);

    for (let round = 0; round < 2; round++) {
      await page.keyboard.down('Alt');
      await page.waitForTimeout(THRESHOLD - 90);
      expect(await markerIds(page)).toEqual([]); // not yet
      await expect.poll(() => allVisibleShown(page, m.id)).toBe(true);
      const shown = await annotated(page, m.id);
      expect(shown.off).toBeLessThan(shown.on * 2); // pushed off screen by the taller lines, not the other 1,900
      if (m.id === 'font') {
        const family = (n: number) => page.evaluate((i) => getComputedStyle(document.querySelectorAll('p')[i]!).fontFamily, n);
        expect(await family(0)).toContain(FONT_FAMILY);
        expect(await family(1500)).not.toContain(FONT_FAMILY);
      } else expect(await movedTextNodes(page)).toBeGreaterThan(5);
      if (round === 0) await page.screenshot({ path: `evidence/hold-alt-screen-${m.name}.png`, caret: 'initial' });

      await page.keyboard.up('Alt');
      await expectClean(page, html); // AC5
      expect(await movedTextNodes(page)).toBe(0);
      expect(await page.evaluate(() => [...document.fonts].length)).toBe(0);
    }
    expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
    expect(bad).toEqual([]);
  });

  test(`[${m.name}] AC4-AC6, paragraph: only the paragraph under the pointer, and it follows the pointer`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage('/hold-alt.html');
    const popup = await openPopup();
    const html = await bodyHtml(page);
    await recordTextNodes(page);
    await setUp(page, popup, m, 'paragraph');
    const over = async (selector: string) => {
      const { x, y } = await charPoint(page, selector, 5);
      await page.mouse.move(x, y);
    };
    await over('#article-2');
    await page.keyboard.down('Alt');
    await expect.poll(async () => (await annotated(page, m.id)).ids).toEqual(['article-2']);
    await page.screenshot({ path: `evidence/hold-alt-paragraph-${m.name}.png`, caret: 'initial' });

    // The text of article-3 is inside a <p> not yet touched, so its own Text node is there to aim at.
    await over('#article-3');
    await expect.poll(async () => (await annotated(page, m.id)).ids).toEqual(['article-3']);

    await page.keyboard.up('Alt');
    await expectClean(page, html);
    expect(await movedTextNodes(page)).toBe(0);
  });

  test(`[${m.name}] AC6, screen: scrolling while Alt is held shows readings on what comes into view`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage('/long.html');
    const popup = await openPopup();
    const html = await bodyHtml(page);
    await setUp(page, popup, m);
    await page.keyboard.down('Alt');
    await expect.poll(() => allVisibleShown(page, m.id)).toBe(true);
    await page.mouse.move(300, 300);
    await page.mouse.wheel(0, 3000);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(2000);
    await expect.poll(() => allVisibleShown(page, m.id)).toBe(true);
    await page.mouse.wheel(0, -1500); // back up: text comes in from the top
    await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2500);
    await expect.poll(() => allVisibleShown(page, m.id)).toBe(true);
    await page.keyboard.up('Alt');
    await expectClean(page, html);
  });

  for (const scope of ['screen', 'paragraph'] as const) {
    test(`[${m.name}] AC11, ${scope}: the line being read moves at most 5 px on press and on release`, async ({ openTestPage, openPopup }, testInfo) => {
      const page = await openTestPage('/hold-alt.html');
      const popup = await openPopup();
      await setUp(page, popup, m, scope);
      const seen: number[] = [];
      // Several places on the page, so the middle of the screen falls on a line, between lines and between paragraphs.
      for (const top of [500, 709, 1187]) {
        await page.evaluate((t) => scrollTo(0, t), top);
        await page.waitForTimeout(150);
        const line = await lineNearMiddle(page);
        const point = scope === 'paragraph' ? line.along : line.near; // the character under the pointer, or the line
        if (scope === 'paragraph') await page.mouse.move(point.x, point.y);
        const char = [await charOffsetAt(page, point)];
        const y = async () => (await charYs(page, char))[0]!;
        const start = await y();
        for (let i = 0; i < 2; i++) {
          await page.keyboard.down('Alt');
          await expect.poll(async () => (await markerIds(page)).length).toBeGreaterThan(1);
          await page.waitForTimeout(300); // every batch, and frames in which the browser could move the page itself
          seen.push((await y()) - start);
          await page.keyboard.up('Alt');
          await expect.poll(() => markerIds(page)).toEqual([]);
          await page.waitForTimeout(100);
          seen.push((await y()) - start);
        }
      }
      const report = `AC11 measured (${m.name}, ${scope}) — px from the start after press/release: ${seen.map((v) => v.toFixed(1)).join(', ')}`;
      console.log(report);
      testInfo.annotations.push({ type: 'AC11', description: report });
      for (const v of seen) expect(Math.abs(v)).toBeLessThanOrEqual(5);
    });
  }

  test(`[${m.name}] AC11: after scrolling with Alt held, the line then at the middle stays on release`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage('/hold-alt.html');
    const popup = await openPopup();
    await setUp(page, popup, m);
    await page.mouse.move(700, 300);
    await page.keyboard.down('Alt');
    await expect.poll(async () => (await markerIds(page)).length).toBeGreaterThan(1);
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(800); // the scroll and the readings on what it revealed are done
    // The lines wrap again on release, so the characters of this one spread over two: one of them has to stay.
    const { near } = await lineNearMiddle(page);
    const line: number[] = [];
    for (let i = 0; i < 12; i++) line.push(await charOffsetAt(page, { x: near.x - 55 + i * 30, y: near.y }));
    const before = await charYs(page, line);
    await page.keyboard.up('Alt');
    await expect.poll(() => markerIds(page)).toEqual([]);
    await page.waitForTimeout(100);
    const after = await charYs(page, line);
    expect(Math.min(...after.map((y, i) => Math.abs(y - before[i]!)))).toBeLessThanOrEqual(5);
  });

  test(`[${m.name}] AC10: on long.html, readings are on all visible text within 300 ms after the 150 ms`, async ({ openTestPage, openPopup }, testInfo) => {
    const page = await openTestPage('/long.html');
    const popup = await openPopup();
    await setUp(page, popup, m);
    const measure = () =>
      page.evaluate(
        ({ marker, id }) =>
          new Promise<number>((resolve) => {
            addEventListener('keydown', () => {
              const start = performance.now();
              const look = () => {
                const visible = [...document.querySelectorAll('h1, p')].slice(0, 80).filter((p) => p.getBoundingClientRect().top < innerHeight && p.getBoundingClientRect().bottom > 0);
                const done = visible.every((p) => (id === 'font' ? p.getAttribute(marker) === 'font-text' : p.querySelector(`ruby[${marker}]`)));
                if (done) resolve(performance.now() - start);
                else requestAnimationFrame(look);
              };
              look();
            }, { once: true, capture: true });
          }),
        { marker: MARKER, id: m.id },
      );
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const time = measure();
      await page.waitForTimeout(50); // the listener is in place
      await page.keyboard.down('Alt');
      times.push((await time) - THRESHOLD);
      await page.keyboard.up('Alt');
      await expect.poll(() => markerIds(page)).toEqual([]);
    }
    const report = `AC10 measured (${m.name}) — ms after the 150 ms threshold, 3 presses: ${times.map(Math.round).join(', ')}`;
    console.log(report);
    testInfo.annotations.push({ type: 'AC10', description: report });
    for (const t of times) expect(t).toBeLessThanOrEqual(300);
  });
}

test('[tooltip] AC3-AC6: the box shows for the word under the pointer while Alt is held, follows the pointer, and goes', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/tooltip.html');
  const popup = await openPopup();
  const html = await bodyHtml(page);
  await setUp(page, popup, TOOLTIP);
  const bank = await charPoint(page, '#bank', 1);
  await page.mouse.move(bank.x, bank.y);
  await page.waitForTimeout(400);
  await expectClean(page, html); // hovering alone shows nothing

  await page.keyboard.down('Alt');
  await expect(box(page)).toBeVisible({ timeout: THRESHOLD + 300 });
  await expect(box(page).locator('.word')).toHaveText('銀行');
  const long = await charPoint(page, '#long', 4);
  await page.mouse.move(long.x, long.y);
  await expect(box(page).locator('.word')).toHaveText('長大');
  await page.keyboard.up('Alt');
  await expectClean(page, html);
});

test('AC7: other keys do not end the hold; releasing Alt does, at once', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const html = await bodyHtml(page);
  await setUp(page, popup, PINYIN);
  await page.keyboard.down('Alt');
  await expect.poll(() => page.locator('body ruby').count()).toBeGreaterThan(40);
  for (const key of ['q', 'Shift', 'ArrowDown']) await page.keyboard.press(key);
  await page.waitForTimeout(300);
  expect(await page.locator('body ruby').count()).toBeGreaterThan(40);
  await page.keyboard.up('Alt');
  await expectClean(page, html);
});

test('AC7: losing the window ends the hold and only a new press shows readings again; AltGr never does', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const html = await bodyHtml(page);
  await setUp(page, popup, PINYIN);
  await page.keyboard.down('Alt');
  await expect.poll(() => page.locator('body ruby').count()).toBeGreaterThan(40);
  // Playwright keeps every page focused, so the event Alt+Tab causes is sent by hand; the key stays down.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expectClean(page, html);
  await page.keyboard.up('Alt');
  await page.keyboard.down('Alt');
  await expect.poll(() => page.locator('body ruby').count()).toBeGreaterThan(40);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); // leaving the page, to be kept for "back"
  await expectClean(page, html);
  await page.keyboard.down('Alt'); // already down: a repeat, as after coming back with Alt still held
  await page.waitForTimeout(400);
  await expectClean(page, html);
  await page.keyboard.up('Alt');
  await page.keyboard.down('Alt');
  await expect.poll(() => page.locator('body ruby').count()).toBeGreaterThan(40);
  await page.keyboard.up('Alt');
  await expectClean(page, html);

  await page.keyboard.down('AltGraph');
  await page.waitForTimeout(400);
  expect(await markerIds(page)).toEqual([]);
  await page.keyboard.up('AltGraph');
});

test('AC8: in an input, a textarea or an editable area Alt shows nothing and no key is blocked', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/hold-alt.html');
  const popup = await openPopup();
  await setUp(page, popup, PINYIN);
  await page.evaluate(() => {
    const blocked: string[] = [];
    (window as unknown as { __blocked: string[] }).__blocked = blocked;
    for (const type of ['keydown', 'keyup']) window.addEventListener(type, (e) => e.defaultPrevented && blocked.push(`${type} ${(e as KeyboardEvent).key}`));
  });
  for (const selector of ['#field', '#area', '#edit']) {
    await page.click(selector);
    await page.keyboard.down('Alt');
    await page.waitForTimeout(350);
    expect(await markerIds(page), selector).toEqual([]);
    await page.keyboard.up('Alt');
    await page.keyboard.type('abc');
    expect(await page.evaluate((s) => { const el = document.querySelector(s) as HTMLInputElement; return el.value ?? el.textContent; }, selector)).toContain('abc');
  }
  expect(await page.evaluate(() => (window as unknown as { __blocked: string[] }).__blocked)).toEqual([]);

  // A control that takes no text does not count as typing.
  await page.focus('#check');
  await page.keyboard.down('Alt');
  await expect.poll(() => page.locator('body ruby').count()).toBeGreaterThan(0);
  await page.keyboard.up('Alt');
  await expect.poll(() => markerIds(page)).toEqual([]);
});

for (const m of [...TEXT_METHODS, TOOLTIP]) {
  test(`[${m.name}] AC9: 10 quick presses, short and long, end with a clean page and no warning`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage('/long.html');
    const popup = await openPopup();
    const bad = watchLog(page);
    const html = await bodyHtml(page);
    await recordTextNodes(page);
    await setUp(page, popup, m);
    await page.mouse.move(60, 200);
    for (let i = 0; i < 10; i++) {
      await page.keyboard.down('Alt');
      await page.waitForTimeout([20, 155, 170, 200, 260][i % 5]!);
      await page.keyboard.up('Alt');
    }
    await page.waitForTimeout(400);
    await expectClean(page, html);
    expect(await movedTextNodes(page)).toBe(0);
    expect(bad).toEqual([]);
  });
}

for (const m of [FONT, PINYIN, TOOLTIP]) {
  test(`[${m.name}] AC9: Alt released while the method is still loading leaves the page untouched`, async ({ context, openTestPage, openPopup }) => {
    let loads = 0;
    await context.route(m.id === 'font' ? /\.(woff2|ttf)$/ : /\/reading\.js$/, async (route) => {
      loads++;
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.continue();
    });
    const page = await openTestPage('/tooltip.html');
    const popup = await openPopup();
    const bad = watchLog(page);
    const html = await bodyHtml(page);
    if (m.ruby) await storeSettings(popup, { ruby: m.ruby });
    await popup.getByLabel('Chỉ hiện khi giữ Alt').check();
    await chooseMethod(popup, m.label);
    await page.bringToFront();
    const at = await charPoint(page, '#bank', 1);
    await page.mouse.move(at.x, at.y);
    await expect.poll(() => loads).toBeGreaterThan(0);

    await page.keyboard.down('Alt');
    await page.waitForTimeout(300);
    await page.keyboard.up('Alt');
    // From here on nothing may be added, not even for a moment. (Đổi font puts its empty <style> in before it loads.)
    await page.evaluate(() => {
      const w = window as unknown as { __added: number };
      w.__added = 0;
      new MutationObserver((records) => records.forEach((r) => (w.__added += r.addedNodes.length))).observe(document, { childList: true, subtree: true });
    });
    await expectClean(page, html);
    await page.waitForTimeout(1500); // the load finishes now
    await expectClean(page, html);
    expect(await page.evaluate(() => (window as unknown as { __added: number }).__added)).toBe(0);
    expect(bad).toEqual([]);

    // And the next press works.
    await page.keyboard.down('Alt');
    await expect.poll(async () => (await markerIds(page)).length).toBeGreaterThan(0);
    await page.keyboard.up('Alt');
    await expectClean(page, html);
  });
}

test('[pinyin] text the page adds or changes while Alt is held gets its reading, and the page keeps its change after release', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await setUp(page, popup, PINYIN);
  await page.keyboard.down('Alt');
  await expect.poll(() => page.locator('body ruby').count()).toBeGreaterThan(40);
  await page.click('#add');
  await expect.poll(() => page.locator('#dynamic ruby').count()).toBe(9);
  await page.keyboard.up('Alt');
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(await page.locator('#dynamic').innerHTML()).toBe('<p>這是後來加入的段落。</p>');
});

test('the paragraph scope reads <br><br> as a border inside one block', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/hold-alt.html');
  const popup = await openPopup();
  await setUp(page, popup, PINYIN, 'paragraph');
  const shown = () => page.evaluate(() => [...document.querySelectorAll('#breaks ruby')].map((r) => r.textContent).join(''));
  const { x, y } = await charPoint(page, '#breaks', 2);
  await page.mouse.move(x, y);
  await page.keyboard.down('Alt');
  await expect.poll(shown).toBe('第一段的文字在這裡第一段的第二行');
  const b = (await page.locator('#breaks b').boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await expect.poll(shown).toBe('第二段的文字在這裡');
  await page.keyboard.up('Alt');
});

test('AC6, paragraph: a block taller than the screen is read only where it is on screen, and scrolling adds to it', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/hold-alt.html');
  const popup = await openPopup();
  await setUp(page, popup, PINYIN, 'paragraph');
  await page.evaluate(() => document.querySelector('#huge')!.scrollIntoView());
  await page.mouse.move(100, 300);
  const lines = () => page.locator(`#huge > span[${MARKER}]`).count();
  await page.keyboard.down('Alt');
  await expect.poll(lines).toBeGreaterThan(5);
  await page.waitForTimeout(300);
  const first = await lines();
  expect(first).toBeLessThan(60); // of 200
  await page.mouse.wheel(0, 1500);
  await expect.poll(lines).toBeGreaterThan(first);
  await page.keyboard.up('Alt');
  await expect.poll(() => markerIds(page)).toEqual([]);
});

test('AC11: inside a scrolling area, the area is scrolled to keep the line under the pointer', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/hold-alt.html');
  const popup = await openPopup();
  await setUp(page, popup, PINYIN);
  await page.evaluate(() => {
    document.querySelector('#inner')!.scrollIntoView({ block: 'center' });
    document.querySelector('#inner')!.scrollTop = 400;
  });
  const before = await page.evaluate(() => {
    const r = document.querySelector('#inner')!.getBoundingClientRect();
    return { y: (r.top + r.bottom) / 2 };
  });
  const lineAt = (y: number) => page.evaluate((y) => {
    const c = document.caretPositionFromPoint(120, y)!;
    const p = c.offsetNode.parentElement!.closest('p')!;
    const range = document.createRange();
    range.selectNodeContents(p);
    return { id: p.id, scroll: document.querySelector('#inner')!.scrollTop, char: c.offsetNode.textContent!.slice(c.offset, c.offset + 1) };
  }, y);
  const line = await lineAt(before.y);
  await page.keyboard.down('Alt');
  await expect.poll(() => page.locator('#inner ruby').count()).toBeGreaterThan(20);
  await page.waitForTimeout(300);
  expect((await lineAt(before.y)).id).toBe(line.id);
  await page.keyboard.up('Alt');
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(Math.abs((await lineAt(before.y)).scroll - line.scroll)).toBeLessThanOrEqual(5);
});

// "Cỡ chữ" at 200% (#27 AC9), against the same page whose own CSS has the text twice as big.
const BIG_CSS = 'body { font-size: 32px !important; } input, textarea { font-size: 26.667px !important; }';

for (const m of [FONT, PINYIN, RUBY_METHODS[1]!, TOOLTIP]) {
  for (const scope of m === TOOLTIP ? (['screen'] as const) : (['screen', 'paragraph'] as const)) {
    test(`[${m.name}] #27 AC9, ${scope}: at 200% the page is clean on release, and the line moves no more than on a page with big text`, async ({ openTestPage, openPopup }, testInfo) => {
      const popup = await openPopup();

      /** How far the line being read is from its start after each press and release. */
      const drift = async (arm: 'level' | 'page') => {
        const page = await openTestPage('/hold-alt.html');
        const fontSize = () => page.locator('#article-1').evaluate((el) => getComputedStyle(el).fontSize);
        if (arm === 'page') {
          await popup.evaluate(() => (globalThis as unknown as { chrome: { storage: { local: { remove(k: string): Promise<void> } } } }).chrome.storage.local.remove('textSize:127.0.0.1'));
          await page.addStyleTag({ content: BIG_CSS });
        } else {
          await popup.evaluate(() => (globalThis as unknown as { chrome: { storage: { local: { set(items: object): Promise<void> } } } }).chrome.storage.local.set({ 'textSize:127.0.0.1': 200 }));
        }
        await expect.poll(fontSize).toBe('32px');
        await setUp(page, popup, m, scope);
        const html = await bodyHtml(page);
        const seen: number[] = [];
        for (const top of [500, 709, 1187]) {
          await page.evaluate((t) => scrollTo(0, t), top);
          await page.waitForTimeout(150);
          const line = await lineNearMiddle(page);
          const point = scope === 'paragraph' ? line.along : line.near;
          await page.mouse.move(point.x, point.y);
          const char = [await charOffsetAt(page, point)];
          const y = async () => (await charYs(page, char))[0]!;
          const start = await y();
          await page.keyboard.down('Alt');
          if (m === TOOLTIP) await expect(box(page)).toBeVisible();
          else await expect.poll(async () => (await markerIds(page)).length).toBeGreaterThan(1);
          await page.waitForTimeout(300);
          seen.push((await y()) - start);
          await page.keyboard.up('Alt');
          await expectClean(page, html);
          expect(await fontSize()).toBe('32px');
          await page.waitForTimeout(100);
          seen.push((await y()) - start);
        }
        await page.close();
        return seen;
      };

      const withPage = await drift('page');
      await chooseMethod(popup, 'Tắt'); // the second arm starts as the first did
      const withLevel = await drift('level');
      const show = (seen: number[]) => seen.map((v) => v.toFixed(1)).join(', ');
      const report = `#27 AC9 measured (${m.name}, ${scope}) — px after press/release; big text of the page: ${show(withPage)}; level 200%: ${show(withLevel)}`;
      console.log(report);
      testInfo.annotations.push({ type: 'AC9', description: report });
      for (const [i, v] of withLevel.entries()) expect(Math.abs(v)).toBeLessThanOrEqual(Math.abs(withPage[i]!) + 2);
    });
  }
}
