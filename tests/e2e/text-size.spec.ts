import type { BrowserContext, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { chooseMethod, expect, familyOf, fontsOf, MARKER, markerIds, SIZE_MARKER, test } from './fixtures';

// "Cỡ chữ" in the popup (#27). Test names carry the AC numbers of the issue.
// The popup is a tab of its own here: the test page is brought to the front and the popup reloaded, so that the popup's
// "active tab" is the test page, as it is under the toolbar popup.

const LEVELS = [100, 125, 150, 200, 250, 300, 350];
const RUBY = `ruby[${MARKER}="ruby"]`;
// What the test page has text in, one selector for each case.
const TEXTS = ['#title', '#px', '#ratio', '#nest', '#mid', '#deep', '#link', '#button', '#input', '#select', '#area', '#loud', '#slow-text', '#fixed', '#page p'];

type Local = { get(keys: null): Promise<Record<string, unknown>> };
type Chrome = { chrome: { storage: { local: Local } } };

async function popupFor(page: Page, openPopup: () => Promise<Page>) {
  const popup = await openPopup();
  const errors: string[] = [];
  popup.on('pageerror', (error) => errors.push(error.message));
  popup.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const select = popup.getByRole('combobox', { name: 'Cỡ chữ' });
  const reopen = async () => {
    await page.bringToFront();
    await popup.reload();
    await expect(select).toBeEnabled();
  };
  await reopen();
  return {
    popup,
    errors,
    select,
    reopen,
    pick: (percent: number) => select.selectOption(String(percent)),
    stored: () => popup.evaluate(() => (globalThis as unknown as Chrome).chrome.storage.local.get(null)),
  };
}

const sizes = (page: Page, selectors = TEXTS) =>
  page.evaluate(
    (selectors) =>
      selectors.map((s) => {
        const style = getComputedStyle(document.querySelector(s)!);
        return { selector: s, font: parseFloat(style.fontSize), line: style.lineHeight === 'normal' ? null : parseFloat(style.lineHeight) };
      }),
    selectors,
  );
type Sizes = Awaited<ReturnType<typeof sizes>>;

/** The elements whose size or line height is not `base` times the level, within 1%. */
const wrong = (now: Sizes, base: Sizes, percent: number) =>
  now.flatMap((n, i) => {
    const b = base[i]!;
    const off = (got: number | null, was: number | null) => (was === null ? got !== null : got === null || Math.abs(got / ((was * percent) / 100) - 1) > 0.01);
    return off(n.font, b.font) || off(n.line, b.line) ? [`${n.selector}: ${n.font}/${n.line} from ${b.font}/${b.line}`] : [];
  });

const expectSizes = (page: Page, base: Sizes, percent: number) =>
  expect.poll(async () => wrong(await sizes(page, base.map((b) => b.selector)), base, percent)).toEqual([]);

const boxes = (page: Page) =>
  page.evaluate(() => ['#picture', '#fixed', '#drawing'].map((s) => {
    const r = document.querySelector(s)!.getBoundingClientRect();
    return s === '#drawing' ? getComputedStyle(document.querySelector(s)!).fontSize : `${r.width}x${r.height}`;
  }));

const html = (page: Page) => page.evaluate(() => document.documentElement.outerHTML);
const marks = (page: Page) => page.locator(`[${SIZE_MARKER}]`).count();
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);
const watchLog = (page: Page) => {
  const bad: string[] = [];
  page.on('console', (m) => m.text().includes('[phien-am]') && ['warning', 'error'].includes(m.type()) && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(e.message));
  return bad;
};

test('#27 AC1: seven levels under every method, Tắt too, no "Cỡ trang", and the zoom of Chrome stays', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const { popup, select, pick } = await popupFor(page, openPopup);
  mkdirSync('evidence', { recursive: true });
  for (const method of ['Tắt', 'Đổi font', 'Ruby', 'Tooltip'] as const) {
    await chooseMethod(popup, method);
    await expect(popup.getByRole('group', { name: 'Cỡ chữ' })).toBeVisible();
    await expect(select.locator('option')).toHaveText(LEVELS.map((l) => `${l}%`));
    await expect(select).toHaveValue('100');
  }
  await expect(popup.getByText('Cỡ trang')).toHaveCount(0);
  const view = await page.evaluate(() => [innerWidth, devicePixelRatio]);
  await pick(350);
  await expect.poll(() => marks(page)).toBeGreaterThan(10);
  expect(await page.evaluate(() => [innerWidth, devicePixelRatio])).toEqual(view);
  await popup.screenshot({ path: 'evidence/popup-text-size.png', fullPage: true });
});

test('#27 AC2 + AC3 + AC8: each level scales every text once, pictures and fixed boxes stay, and 100% leaves the page as it was', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const bad = watchLog(page);
  const { pick } = await popupFor(page, openPopup);
  const base = await sizes(page);
  const fixed = await boxes(page);
  const before = await html(page);

  for (const percent of [125, 150, 200, 250, 300, 350]) {
    await pick(percent);
    await expectSizes(page, base, percent);
    expect(await boxes(page)).toEqual(fixed);
    if (percent === 200) await page.screenshot({ path: 'evidence/text-size-200.png', caret: 'initial', fullPage: true });
  }
  await pick(100);
  await expect.poll(() => marks(page)).toBe(0);
  await expectSizes(page, base, 100);
  expect(await html(page)).toBe(before);
  expect(await violations(page)).toEqual([]);
  expect(bad).toEqual([]);
});

test('#27 AC4: kept per hostname, for a reload and other tabs of it, not for another hostname; the popup shows it', async ({ openTestPage, openPopup, baseUrl }) => {
  const page = await openTestPage('/text-size.html');
  const base = await sizes(page);
  const second = await openTestPage('/basic.html');
  const other = await openTestPage('/basic.html');
  await other.goto(`${baseUrl.replace('127.0.0.1', 'localhost')}/basic.html`);
  const paragraph = await sizes(second, ['p']);
  const { pick, select, stored, reopen } = await popupFor(page, openPopup);

  await pick(200);
  await expectSizes(page, base, 200);
  await expectSizes(second, paragraph, 200);
  expect(await stored()).toEqual({ 'textSize:127.0.0.1': 200 });
  expect(await marks(other)).toBe(0);
  await expectSizes(other, paragraph, 100);

  await page.reload();
  await expectSizes(page, base, 200);
  await reopen();
  await expect(select).toHaveValue('200');
  await other.bringToFront();
  await reopen(); // brings `page` to the front again
  await expect(select).toHaveValue('200');

  await pick(100);
  await expect.poll(stored).toEqual({});
  await expect.poll(() => marks(second)).toBe(0);
});

test('#27 AC5 + AC6: a level does not run the method again or touch the settings, a method change keeps the level, and Ruby grows with the text', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const bad = watchLog(page);
  const base = await sizes(page);
  const { popup, pick, stored, reopen } = await popupFor(page, openPopup);
  await chooseMethod(popup, 'Ruby');
  await expect.poll(() => page.locator(RUBY).count()).toBeGreaterThan(40);
  await reopen();

  const annotation = () => page.locator(`#page ${RUBY} > rt`).first().evaluate((rt) => ({ font: parseFloat(getComputedStyle(rt).fontSize), height: rt.parentElement!.getBoundingClientRect().height }));
  const small = await annotation();
  const drawn = await page.locator(RUBY).elementHandles();
  const settings = (await stored()).settings;

  await pick(200);
  await expectSizes(page, base, 200);
  expect((await annotation()).font / small.font).toBeCloseTo(2, 1);
  expect((await annotation()).height / small.height).toBeGreaterThan(1.8);
  await pick(150);
  await expectSizes(page, base, 150);
  expect((await annotation()).font / small.font).toBeCloseTo(1.5, 1);
  for (const element of drawn) expect(await element.evaluate((el) => el.isConnected)).toBe(true);
  expect((await stored()).settings).toEqual(settings);

  for (const method of ['Tooltip', 'Đổi font', 'Tắt', 'Ruby'] as const) {
    await chooseMethod(popup, method);
    await page.waitForTimeout(300);
    await expectSizes(page, base, 150);
  }
  await expect.poll(() => page.locator(RUBY).count()).toBeGreaterThan(40);
  await page.screenshot({ path: 'evidence/text-size-ruby-150.png', caret: 'initial' });
  await pick(100);
  await expectSizes(page, base, 100);
  expect(await page.locator(RUBY).count()).toBeGreaterThan(40);
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(await marks(page)).toBe(0);
  expect(bad).toEqual([]);
});

test('#27 AC5 + AC6: with the level chosen first, Ruby and Đổi font draw on the big text', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const base = await sizes(page);
  const { popup, pick } = await popupFor(page, openPopup);
  await pick(200);
  await expectSizes(page, base, 200);
  await chooseMethod(popup, 'Ruby');
  await expect.poll(() => page.locator(RUBY).count()).toBeGreaterThan(40);
  const sizeOf = (selector: string) => page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(await sizeOf(`#px ${RUBY}`)).toBe(28);
  await expectSizes(page, base, 200);

  await chooseMethod(popup, 'Đổi font');
  await expect.poll(() => page.locator('#px').evaluate((el) => getComputedStyle(el).fontFamily)).toContain(familyOf(fontsOf('font')[0]!.id));
  await expectSizes(page, base.filter((b) => b.selector !== '#input' && b.selector !== '#area'), 200);
});

test('#27 AC6: the Tooltip box keeps its own size', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const { popup, pick } = await popupFor(page, openPopup);
  await chooseMethod(popup, 'Tooltip');
  await pick(350);
  await expect.poll(() => marks(page)).toBeGreaterThan(10);
  await page.bringToFront();
  await page.locator('#px').hover({ position: { x: 20, y: 20 } });
  const box = page.locator(`[${MARKER}="tooltip"] .box.on`);
  await expect(box).toBeVisible();
  expect(await box.evaluate((el) => getComputedStyle(el).fontSize)).toBe('13px');
  expect(await box.locator('.word').evaluate((el) => getComputedStyle(el).fontSize)).toBe('20px');
});

test('#27 AC7: text added later is scaled once, inside scaled parents and page transitions too', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const { pick } = await popupFor(page, openPopup);
  await pick(200);
  await expect.poll(() => marks(page)).toBeGreaterThan(10);
  await page.waitForTimeout(2500); // the page's own 2s transition on #slow is over
  const before = await sizes(page);

  const add = (host: string, id: string, tag = 'p') =>
    page.evaluate(
      ([host, id, tag]) => {
        const el = document.createElement(tag!);
        el.id = id!;
        el.textContent = '後來加入的文字';
        document.querySelector(host!)!.append(el);
      },
      [host, id, tag],
    );
  // Under the unscaled div (16px → 32), a <small> in the 14.4px span (12px → 24, not 48), and under `transition: all`.
  await add('#wrapper', 'late');
  await add('#mid', 'late-mid', 'small');
  await add('#slow-text', 'late-slow', 'span');
  const font = (selector: string) => () => page.locator(selector).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await expect.poll(font('#late')).toBe(32);
  await expect.poll(font('#late-mid')).toBe(24); // <small> is its parent / 1.2
  await expect.poll(font('#late-slow')).toBe(32);
  // No transition ran on what was there: the sizes are unchanged right away.
  expect(wrong(await sizes(page), before, 100)).toEqual([]);

  // An element that had no text gets some, and a text node changes from empty.
  await page.evaluate(() => {
    const empty = document.createElement('div');
    empty.id = 'empty';
    const node = document.createTextNode('');
    empty.append(node);
    document.querySelector('#nest')!.append(empty);
    setTimeout(() => (node.data = '晚到的字'), 300);
  });
  await expect.poll(font('#empty')).toBe(36);
  // The added elements are the test's own; the extension changes no other attribute of the page.
  expect((await violations(page)).filter((v) => !v.startsWith('added '))).toEqual([]);
});

test('#27 AC8: what the page took out while scaled has no mark left when it comes back', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const { pick } = await popupFor(page, openPopup);
  const before = await html(page);
  await pick(200);
  await expect.poll(() => marks(page)).toBeGreaterThan(10);
  await page.evaluate(() => {
    const window_ = window as unknown as { __out: Element; __next: Node | null };
    window_.__out = document.querySelector('#px')!;
    window_.__next = window_.__out.nextSibling;
    window_.__out.remove();
  });
  await pick(100);
  await expect.poll(() => marks(page)).toBe(0);
  await page.evaluate(() => {
    const window_ = window as unknown as { __out: Element; __next: Node | null };
    document.body.insertBefore(window_.__out, window_.__next);
  });
  expect(await html(page)).toBe(before);
});

test('#27 AC2: under a strict CSP the sizes still apply', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/csp.html?policy=default-src');
  const base = await sizes(page, ['h1', 'p']);
  const { pick } = await popupFor(page, openPopup);
  await pick(200);
  await expectSizes(page, base, 200);
});

async function closed(context: BrowserContext, openPopup: () => Promise<Page>, address: string) {
  const page = await context.newPage();
  await page.goto(address);
  const popup = await openPopup();
  const errors: string[] = [];
  popup.on('pageerror', (error) => errors.push(error.message));
  await page.bringToFront();
  await popup.reload();
  return { popup, errors };
}

test('#27 AC10: on a chrome:// page the choice is off with a message, and the rest of the popup works', async ({ context, openPopup }) => {
  const { popup, errors } = await closed(context, openPopup, 'chrome://version');
  await expect(popup.locator('#text-size-status')).toHaveText('Trang này không đổi cỡ chữ được.');
  await expect(popup.getByRole('combobox', { name: 'Cỡ chữ' })).toBeDisabled();
  await chooseMethod(popup, 'Ruby');
  await expect(popup.getByRole('group', { name: 'Tùy chọn Ruby' })).toBeVisible();
  await popup.screenshot({ path: 'evidence/popup-text-size-refused.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('#27 AC7: with Ruby on, text added later is annotated and scaled once', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const { popup, pick } = await popupFor(page, openPopup);
  await chooseMethod(popup, 'Ruby');
  await pick(200);
  await expect.poll(() => marks(page)).toBeGreaterThan(10);
  await page.evaluate(() => {
    for (const [host, id] of [['#wrapper', 'late'], ['#px', 'late-px']] as const) {
      const span = document.createElement('span');
      span.id = id;
      span.textContent = '後來加入的文字';
      document.querySelector(host)!.append(span);
    }
  });
  for (const [id, expected] of [['#late', 32], ['#late-px', 28]] as const) {
    const ruby = page.locator(`${id} ${RUBY}`).first();
    await expect.poll(() => page.locator(`${id} ${RUBY}`).count()).toBe(7);
    await expect.poll(() => ruby.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(expected);
  }
});

test('#27 AC6: Ruby grows with the text under a page rule that styles every span', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage('/text-size.html');
  const { popup, pick } = await popupFor(page, openPopup);
  await chooseMethod(popup, 'Ruby');
  await pick(200);
  const ruby = page.locator(`#styled ${RUBY}`).first();
  await expect.poll(() => ruby.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(32); // the 16px of its paragraph, twice
});
