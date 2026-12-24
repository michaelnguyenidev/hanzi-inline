import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { chooseMethod, expect, MARKER, test } from './fixtures';

// "Cỡ trang" in the popup: Chrome's zoom of the tab. Test names carry the AC numbers of #23.
// Here the popup is a tab of its own: the test page is brought to the front and the popup reloaded, so that the popup's
// "active tab" is the test page, as it is under the toolbar popup.

const LEVELS = ['100%', '125%', '150%', '200%', '250%'];
const RUBY = `ruby[${MARKER}="ruby"]`;

type Tabs = {
  query(q: object): Promise<{ id: number }[]>;
  getZoom(tabId: number): Promise<number>;
  setZoom(tabId: number, factor: number): Promise<void>;
};
type Local = { get(keys: null): Promise<object>; set(items: object): Promise<void> };
type Chrome = { chrome: { tabs: Tabs; storage: { local: Local } } };

async function popupFor(page: Page, openPopup: () => Promise<Page>) {
  const popup = await openPopup();
  const errors: string[] = [];
  popup.on('pageerror', (error) => errors.push(error.message));
  popup.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const select = popup.getByRole('combobox', { name: 'Cỡ trang' });
  const reopen = async () => {
    await page.bringToFront();
    await popup.reload();
    await expect(select).toBeEnabled();
  };
  await reopen();
  const tabId = await popup.evaluate(async () => {
    const [tab] = await (globalThis as unknown as Chrome).chrome.tabs.query({ active: true, currentWindow: true });
    return tab!.id;
  });
  return {
    popup,
    errors,
    select,
    reopen,
    status: popup.locator('#zoom-status'),
    options: select.locator('option'),
    zoom: () => popup.evaluate(async (id) => Math.round((await (globalThis as unknown as Chrome).chrome.tabs.getZoom(id)) * 100), tabId),
    // As Ctrl + does: a zoom the popup did not set.
    setZoom: (factor: number) =>
      popup.evaluate(([id, factor]) => (globalThis as unknown as Chrome).chrome.tabs.setZoom(id!, factor!), [tabId, factor]),
  };
}

const viewOf = (page: Page) => page.evaluate(() => ({ width: innerWidth, ratio: devicePixelRatio }));

test('#23 AC1: the popup offers the five levels under every method, Tắt too', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const { popup, select, options } = await popupFor(page, openPopup);
  mkdirSync('evidence', { recursive: true });
  for (const method of ['Tắt', 'Đổi font', 'Ruby', 'Tooltip'] as const) {
    await chooseMethod(popup, method);
    await expect(popup.getByRole('group', { name: 'Cỡ trang' })).toBeVisible();
    await expect(options).toHaveText(LEVELS);
    await expect(select).toHaveValue('100');
  }
  await popup.screenshot({ path: 'evidence/popup-zoom.png', fullPage: true });
});

test('#23 AC2 + AC5: a level zooms the whole page at once and stays after a reload; nothing is stored, drawn again or added', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const { popup, select, zoom, reopen } = await popupFor(page, openPopup);
  await chooseMethod(popup, 'Ruby');
  await expect.poll(() => page.locator(RUBY).count()).toBeGreaterThan(40);
  await reopen();
  const full = await viewOf(page);

  // Count the popup's writes to storage, and keep the page's ruby elements: a method run again would draw new ones.
  await popup.evaluate(() => {
    const { local } = (globalThis as unknown as Chrome).chrome.storage;
    const set = local.set.bind(local);
    const seen = window as unknown as { writes: number };
    seen.writes = 0;
    local.set = (items) => ((seen.writes += 1), set(items));
  });
  const writes = () => popup.evaluate(() => (window as unknown as { writes: number }).writes);
  const stored = () => popup.evaluate(() => (globalThis as unknown as Chrome).chrome.storage.local.get(null));
  const before = await stored();
  const drawn = await page.locator(RUBY).elementHandles();
  const html = await page.evaluate(() => document.documentElement.outerHTML);

  for (const percent of [125, 150, 200, 250, 100, 200]) {
    await select.selectOption(String(percent));
    await expect.poll(zoom).toBe(percent);
    // The page's CSS pixel grows by the level: text, pictures and boxes alike, so the window holds that much less.
    await expect.poll(async () => (await viewOf(page)).ratio).toBeCloseTo((full.ratio * percent) / 100, 2);
    expect(Math.abs((await viewOf(page)).width - (full.width * 100) / percent)).toBeLessThanOrEqual(1);
  }
  await page.screenshot({ path: 'evidence/page-zoom-200.png', caret: 'initial' }); // else it leaves style="" on the fields

  expect(await writes()).toBe(0);
  expect(await stored()).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.outerHTML)).toBe(html);
  for (const element of drawn) expect(await element.evaluate((el) => el.isConnected)).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
  // The counter does see a write.
  await chooseMethod(popup, 'Tắt');
  await expect.poll(writes).toBe(1);

  await page.reload();
  expect((await viewOf(page)).ratio).toBeCloseTo(full.ratio * 2, 2);
  await reopen();
  await expect(select).toHaveValue('200');
});

test('#23 AC3: the popup shows the level the page has, an odd one too, and opening it does not change it', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const { select, options, zoom, setZoom, reopen } = await popupFor(page, openPopup);

  await setZoom(1.25);
  await reopen();
  await expect(select).toHaveValue('125');
  await expect(options).toHaveText(LEVELS);

  await setZoom(1.1);
  await reopen();
  await expect(select).toHaveValue('110');
  await expect(options).toHaveText(['100%', '110%', '125%', '150%', '200%', '250%']);
  await page.waitForTimeout(500);
  expect(await zoom()).toBe(110);

  await select.selectOption('150');
  await expect.poll(zoom).toBe(150);
  await expect(options).toHaveText(LEVELS);
  await expect(select).toHaveValue('150');
});

test('#23 AC4: on a page Chrome does not zoom, the choice goes back and the popup says so', async ({ openTestPage, openPopup, baseUrl }) => {
  const page = await openTestPage();
  await page.goto('chrome://version');
  const { popup, errors, select, status, options, zoom } = await popupFor(page, openPopup);
  await expect(select).toHaveValue('100');
  await expect(status).toHaveText('');

  await select.selectOption('150');
  await expect(status).toHaveText('Trang này không đổi cỡ được.');
  await expect(select).toHaveValue('100');
  await expect(options).toHaveText(LEVELS);
  expect(await zoom()).toBe(100);
  await popup.screenshot({ path: 'evidence/popup-zoom-refused.png', fullPage: true });

  // The same tab on a page that can be zoomed: the line goes with the next choice.
  await page.goto(`${baseUrl}/basic.html`);
  await select.selectOption('150');
  await expect.poll(zoom).toBe(150);
  await expect(status).toHaveText('');
  await expect(select).toHaveValue('150');
  expect(errors).toEqual([]);
});

test('#23 AC4: a zoom that cannot be read leaves the choice off, and the rest of the popup works', async ({ context, openPopup }) => {
  await context.addInitScript(() => {
    const { chrome } = globalThis as unknown as Partial<Chrome>;
    if (chrome?.tabs) chrome.tabs.getZoom = () => Promise.reject(new Error('no zoom'));
  });
  const popup = await openPopup();
  const errors: string[] = [];
  popup.on('pageerror', (error) => errors.push(error.message));
  await popup.reload();
  await expect(popup.locator('#zoom-status')).toHaveText('Không đọc được cỡ của trang này.');
  await expect(popup.getByRole('combobox', { name: 'Cỡ trang' })).toBeDisabled();
  await chooseMethod(popup, 'Ruby');
  await expect(popup.getByRole('group', { name: 'Tùy chọn Ruby' })).toBeVisible();
  expect(errors).toEqual([]);
});
