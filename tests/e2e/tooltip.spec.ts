import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { chooseMethod, expect, markerIds, MARKER, storeSettings, test } from './fixtures';

const BOX = `[${MARKER}="tooltip"] .box`;
const SHOWN = `${BOX}.on`;
const PAGE = '/tooltip.html';

// Centre of the n-th UTF-16 character of the first text node of `selector`, in viewport coordinates.
async function charPoint(page: Page, selector: string, n: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([sel, i]) => {
      const el = document.querySelector(sel as string)!;
      const text = [...el.childNodes].find((c) => c.nodeType === Node.TEXT_NODE)!;
      const range = document.createRange();
      range.setStart(text, i as number);
      range.setEnd(text, (i as number) + 1);
      const r = range.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    [selector, n] as const,
  );
}

async function hover(page: Page, selector: string, n: number) {
  const { x, y } = await charPoint(page, selector, n);
  await page.mouse.move(x, y);
  return { x, y };
}

const isShown = (page: Page) => page.locator(SHOWN).count().then((c) => c > 0);

async function enableTooltip(popup: Page) {
  await chooseMethod(popup, 'Tooltip');
}

test('T1: the popup offers "Tooltip" with value tooltip', async ({ openPopup }) => {
  const popup = await openPopup();
  await expect(popup.getByRole('radio', { name: 'Tooltip' })).toHaveAttribute('value', 'tooltip');
});

test('T2: hovering 行 in 銀行 shows the word with pinyin, zhuyin and Hán Việt after a short dwell, near the pointer', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);

  const { x, y } = await hover(page, '#bank', 1);
  expect(await isShown(page)).toBe(false); // not yet: the pointer has to rest first
  await expect(page.locator(SHOWN)).toBeVisible();
  await expect(page.locator(`${BOX} .word`)).toHaveText('銀行');
  await expect(page.locator(`${BOX} .row`).nth(0)).toHaveText(/Pinyin\s*yín háng/);
  await expect(page.locator(`${BOX} .row`).nth(1)).toHaveText(/Zhuyin\s*ㄧㄣˊ ㄏㄤˊ/);
  await expect(page.locator(`${BOX} .row`).nth(2)).toHaveText(/Hán Việt\s*ngân hàng/);

  mkdirSync('evidence', { recursive: true });
  await page.screenshot({ path: 'evidence/tooltip-hover.png' }); // evidence for the reviewer, git-ignored

  const rect = (await page.locator(SHOWN).boundingBox())!;
  const view = page.viewportSize()!;
  // The host is 0 px wide; without `width: max-content` the box shrinks to one character per line.
  expect(rect.width).toBeGreaterThan(150);
  expect(rect.height).toBeLessThan(120);
  expect(Math.abs(rect.x - x)).toBeLessThan(60);
  expect(Math.abs(rect.y - y)).toBeLessThan(80);
  expect(rect.x + rect.width).toBeLessThanOrEqual(view.width);
  expect(rect.y + rect.height).toBeLessThanOrEqual(view.height);
});

test('T2: the word and its readings follow the pointer, and a polyphone takes its reading from the sentence', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);

  await hover(page, '#bank', 3); // 長 in 行長
  await expect(page.locator(`${BOX} .word`)).toHaveText('行長');
  await expect(page.locator(`${BOX} .row`).nth(0)).toHaveText(/Pinyin\s*háng zhǎng/);

  await hover(page, '#long', 4); // 長 in 長大
  await expect(page.locator(`${BOX} .word`)).toHaveText('長大');
  await expect(page.locator(`${BOX} .row`).nth(0)).toHaveText(/Pinyin\s*zhǎng dà/);
  // One reading per character; a character with several Hán Việt readings shows them all, joined by "/".
  await expect(page.locator(`${BOX} .row`).nth(2)).toHaveText(/Hán Việt\s*trưởng đại/);
});

test('#15 AC5: the box has a row for each ticked reading only, and follows a change in the popup', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const popup = await openPopup();
  await enableTooltip(popup);
  const labels = async () => {
    await expect.poll(() => markerIds(page)).toEqual(['tooltip']);
    await page.mouse.move(600, 700);
    await hover(page, '#bank', 1);
    await expect(page.locator(SHOWN)).toBeVisible();
    await expect(page.locator(`${BOX} .word`)).toHaveText('銀行');
    return page.locator(`${BOX} .label`).allTextContents();
  };
  expect(await labels()).toEqual(['Pinyin', 'Zhuyin', 'Hán Việt']);
  const ROWS = { pinyin: 'Pinyin', zhuyin: 'Zhuyin', hanViet: 'Hán Việt' };
  for (const rows of [{ pinyin: false, zhuyin: true, hanViet: true }, { pinyin: true, zhuyin: false, hanViet: false }, { pinyin: false, zhuyin: false, hanViet: true }]) {
    await storeSettings(popup, { tooltip: rows });
    const wanted = Object.entries(ROWS).flatMap(([id, label]) => (rows[id as keyof typeof rows] ? [label] : []));
    await expect.poll(labels).toEqual(wanted);
  }
  await expect(page.locator(`${BOX} .value`)).toHaveText(/^ngân hàng/); // the row left is the Hán Việt one, with its own text

  // Through the popup itself.
  await popup.reload();
  await popup.getByRole('group', { name: 'Tùy chọn Tooltip' }).getByLabel('Zhuyin').check();
  await expect.poll(labels).toEqual(['Zhuyin', 'Hán Việt']);
});

test('#14: the box shows Mainland pinyin next to Taiwan zhuyin', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);

  await hover(page, '#taiwan', 3); // 圾 in 垃圾
  await expect(page.locator(`${BOX} .word`)).toHaveText('垃圾');
  await expect(page.locator(`${BOX} .row`).nth(0)).toHaveText(/Pinyin\s*lā jī/);
  await expect(page.locator(`${BOX} .row`).nth(1)).toHaveText(/Zhuyin\s*ㄌㄜˋ ㄙㄜˋ/);
  mkdirSync('evidence', { recursive: true });
  await page.screenshot({ path: 'evidence/tooltip-taiwan.png' }); // evidence for the reviewer, git-ignored
});

test('T3: leaving the character, scrolling or Esc hides the box; a non-Han character shows nothing', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);

  const { x, y } = await hover(page, '#bank', 1);
  await expect(page.locator(SHOWN)).toBeVisible();
  await page.mouse.move(600, 700); // empty space
  await expect(page.locator(SHOWN)).toHaveCount(0);

  await page.mouse.move(x, y);
  await expect(page.locator(SHOWN)).toBeVisible();
  await page.mouse.wheel(0, 300);
  await expect(page.locator(SHOWN)).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(600, 700);

  const again = await hover(page, '#bank', 1);
  await expect(page.locator(SHOWN)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator(SHOWN)).toHaveCount(0);
  await page.mouse.move(again.x + 1, again.y); // still on the same character: stays hidden
  await page.waitForTimeout(400);
  expect(await isShown(page)).toBe(false);

  await hover(page, '#latin', 2);
  await page.waitForTimeout(400);
  expect(await isShown(page)).toBe(false);
});

test('T4: the box is one marked element with its style isolated in a Shadow DOM, in both directions', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);
  await hover(page, '#bank', 1);
  await expect(page.locator(SHOWN)).toBeVisible();

  // The page's `div, span { display:none; background:red; font-size:3px !important }` does not reach the box.
  const inside = await page.evaluate((m) => {
    const host = document.querySelector(`[${m}="tooltip"]`)!;
    const box = host.shadowRoot!.querySelector('.box')!;
    const cs = getComputedStyle(box);
    return { shadow: host.shadowRoot !== null, bg: cs.backgroundColor, size: cs.fontSize, display: cs.display, hostDisplay: getComputedStyle(host).display, hostPointer: getComputedStyle(host).pointerEvents, count: document.querySelectorAll(`[${m}]`).length };
  }, MARKER);
  expect(inside).toMatchObject({ shadow: true, bg: 'rgb(31, 41, 55)', size: '13px', display: 'block', hostDisplay: 'block', hostPointer: 'none', count: 1 });

  // The box's classes (.box .row .label .word .value .on) styled nothing on the page.
  const leak = await page.evaluate(() => {
    const el = document.querySelector('#leak')!;
    const cs = getComputedStyle(el);
    return { display: cs.display, size: cs.fontSize, position: cs.position, sheets: document.styleSheets.length, adopted: document.adoptedStyleSheets.length };
  });
  expect(leak).toEqual({ display: 'block', size: '28px', position: 'static', sheets: 1, adopted: 0 });
});

test('T4: the box also works under a page CSP without inline style (default-src self)', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/csp.html?policy=default-src');
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);
  await hover(page, 'p:nth-of-type(2)', 1); // 銀行的行長說… : 行 in 銀行
  await expect(page.locator(SHOWN)).toBeVisible();
  await expect(page.locator(`${BOX} .word`)).toHaveText('銀行');
  expect(await page.locator(BOX).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(31, 41, 55)');
});

test('T5: no tooltip in input, textarea, contenteditable, pre and code', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);

  // Control: the same kind of move on a normal paragraph does show it.
  await hover(page, '#bank', 1);
  await expect(page.locator(SHOWN)).toBeVisible();

  for (const sel of ['#field', '#area', '#edit', '#pre', '#code']) {
    await page.mouse.move(600, 700);
    await expect(page.locator(SHOWN)).toHaveCount(0);
    const box = (await page.locator(sel).boundingBox())!;
    // One short move per field: several steps over a form field stall ~3 s in headless Chromium, extension or not.
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.waitForTimeout(400);
    expect(await isShown(page), sel).toBe(false);
  }
});

test('T6: page text and body HTML stay exactly as they were, and a flood of mousemove stays cheap', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const snapshot = () => page.evaluate(() => ({ text: document.body.textContent, html: document.body.innerHTML }));
  const before = await snapshot();
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);

  await hover(page, '#bank', 1);
  await expect(page.locator(SHOWN)).toBeVisible();
  expect(await snapshot()).toEqual(before);

  // 3000 mousemove events in one task. The handler is throttled (unit-tested in throttle.test.ts), so the
  // task stays short and the box ends on the character under the last event.
  const { x, y } = await charPoint(page, '#bank', 3);
  const ms = await page.evaluate(([px, py]) => {
    const t0 = performance.now();
    for (let i = 0; i < 3000; i++) document.dispatchEvent(new MouseEvent('mousemove', { clientX: px, clientY: py, bubbles: true }));
    return performance.now() - t0;
  }, [x, y] as const);
  expect(ms).toBeLessThan(300);
  await expect(page.locator(`${BOX} .word`)).toHaveText('行長');
  expect(await snapshot()).toEqual(before);
  expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
});

test('T7: switching or turning off removes the box and every listener', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage(PAGE);
  const popup = await openPopup();
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);
  const { x, y } = await hover(page, '#bank', 1);
  await expect(page.locator(SHOWN)).toBeVisible();

  await chooseMethod(popup, 'Ruby');
  await expect.poll(() => page.locator('body ruby').count()).toBeGreaterThan(0);
  expect(await page.locator(`[${MARKER}="tooltip"]`).count()).toBe(0);

  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => markerIds(page)).toEqual([]);
  await page.mouse.move(600, 700);
  await page.mouse.move(x, y, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.move(x + 1, y);
  await page.waitForTimeout(500);
  expect(await markerIds(page)).toEqual([]); // nothing came back: no listener is left
  expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);

  // And it comes back clean when chosen again.
  await enableTooltip(popup);
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);
  await page.mouse.move(600, 700);
  await hover(page, '#bank', 1);
  await expect(page.locator(SHOWN)).toBeVisible();
});
