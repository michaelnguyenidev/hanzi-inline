import type { Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chooseMethod, chooseRubyFont, expect, launch, lishuFaces, markerIds, MARKER, METHOD_COUNT, storeSettings, test } from './fixtures';

// The popup, and switching between methods. Test names carry the AC numbers of #15, or of #2 for the switching itself.

const RUBY = `ruby[${MARKER}="ruby"]`;
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);
const rubyOn = (page: Page) => expect.poll(() => page.locator(RUBY).count()).toBeGreaterThan(40);
const tooltipOn = (page: Page) => expect.poll(() => markerIds(page)).toEqual(['tooltip']);

const parts = (popup: Page) => ({
  methods: popup.getByRole('group', { name: 'Phương pháp hiển thị' }),
  ruby: popup.getByRole('group', { name: 'Tùy chọn Ruby' }),
  reading: popup.getByRole('group', { name: 'Phiên âm' }),
  hanViet: popup.getByRole('checkbox', { name: 'Hán Việt (dưới chữ)' }),
  fontMethod: popup.getByRole('group', { name: 'Tùy chọn Đổi font' }),
  font: popup.locator('select[name="rubyFont"]'),
  tooltip: popup.getByRole('group', { name: 'Tùy chọn Tooltip' }),
  hold: popup.getByLabel('Chỉ hiện khi giữ Alt'),
  scope: popup.getByLabel('Phạm vi khi giữ Alt'),
  status: popup.locator('#ruby-status'),
});

test('#24 AC4: the extension, its toolbar button, the popup title and heading carry the name', async ({ openPopup }) => {
  const popup = await openPopup();
  const manifest = await popup.evaluate(() => (globalThis as unknown as { chrome: { runtime: { getManifest(): { name: string; action: { default_title: string } } } } }).chrome.runtime.getManifest());
  expect(manifest.name).toBe('Phiên âm Hán tự');
  expect(manifest.action.default_title).toBe('Phiên âm Hán tự');
  await expect(popup).toHaveTitle('Phiên âm Hán tự');
  await expect(popup.getByRole('heading', { level: 1 })).toHaveText('Phiên âm Hán tự');
});

test('#15 AC1: the popup offers Tắt, Đổi font, Ruby and Tooltip, and shows only the options of the chosen one', async ({ openPopup }) => {
  const popup = await openPopup();
  const p = parts(popup);
  mkdirSync('evidence', { recursive: true });
  await expect(p.methods.locator('label')).toHaveText(['Tắt', 'Đổi font', 'Ruby', 'Tooltip']);
  await expect(p.methods.getByRole('radio')).toHaveCount(METHOD_COUNT);
  await expect(p.methods.getByLabel('Tắt')).toBeChecked();

  for (const [label, shown] of [['Ruby', 'ruby'], ['Tooltip', 'tooltip'], ['Đổi font', 'font'], ['Tắt', null], ['Ruby', 'ruby']] as const) {
    await chooseMethod(popup, label);
    await expect(p.ruby).toBeVisible({ visible: shown === 'ruby' });
    await expect(p.tooltip).toBeVisible({ visible: shown === 'tooltip' });
    await expect(p.fontMethod).toBeVisible({ visible: shown === 'font' });
    await popup.screenshot({ path: `evidence/popup-${{ Ruby: 'ruby', Tooltip: 'tooltip', 'Đổi font': 'font', Tắt: 'off' }[label]}.png`, fullPage: true });
    // Nothing of the old popup is left: every control on screen is one of these.
    const names = await popup.locator('input:visible, select:visible').evaluateAll((all) => [...new Set(all.map((el) => (el as HTMLInputElement).name))]);
    const own = { ruby: ['rubyReading', 'rubyHanViet', 'rubyFont'], tooltip: ['tooltipRow'], font: ['fontFamily'] };
    expect(names).toEqual(['method', ...(shown ? own[shown] : []), 'holdAlt', 'textSize', 'language']);
  }
});

test('#15 AC2 + AC6: Ruby starts with zhuyin at the side, no Hán Việt, the page font; the open page follows, and a reload keeps the choice', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const p = parts(popup);
  await chooseMethod(popup, 'Ruby');
  await expect(p.reading.locator('label')).toHaveText(['Zhuyin bên phải', 'Zhuyin trên đầu', 'Pinyin', 'Không']);
  await expect(p.reading.getByLabel('Zhuyin bên phải')).toBeChecked();
  await expect(p.hanViet).not.toBeChecked();
  await expect(p.font).toHaveValue('page');
  await rubyOn(page);

  await p.reading.getByLabel('Pinyin').check();
  await p.hanViet.check();
  await chooseRubyFont(popup, 'lishu');
  await expect.poll(() => lishuFaces(page)).toBe(1);
  await rubyOn(page);
  expect(await page.locator(`${RUBY} rt[data-tone]`).count()).toBe(0);
  expect(await page.locator(`${RUBY} rt[data-hv]`).count()).toBeGreaterThan(40);
  await popup.reload();
  await expect(p.methods.getByLabel('Ruby')).toBeChecked();
  await expect(p.reading.getByLabel('Pinyin')).toBeChecked();
  await expect(p.hanViet).toBeChecked();
  await expect(p.font).toHaveValue('lishu');
});

test('#15 AC4: with no reading and no Hán Việt only the font changes; with the page font too, the page is untouched and the popup says so', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const p = parts(popup);
  const html = await page.evaluate(() => document.body.innerHTML);
  await chooseMethod(popup, 'Ruby');
  await rubyOn(page);
  await expect(p.status).toHaveText('');
  await p.reading.getByLabel('Không').check();
  await expect(p.status).toContainText('Chưa chọn gì để hiện');
  await popup.screenshot({ path: 'evidence/popup-ruby-nothing.png', fullPage: true });
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(await page.evaluate(() => document.body.innerHTML)).toBe(html);

  await chooseRubyFont(popup, 'lishu');
  await expect(p.status).toHaveText('');
  await expect.poll(() => page.locator(`span[${MARKER}="ruby-font"]`).count()).toBeGreaterThan(3);
  expect(await page.locator('body ruby').count()).toBe(0);
  await chooseRubyFont(popup, 'page');
  await expect(p.status).toContainText('Chưa chọn gì để hiện');
  await expect.poll(() => page.evaluate(() => document.body.innerHTML)).toBe(html);

  await p.hanViet.check();
  await expect(p.status).toHaveText('');
  await rubyOn(page);
});

test('#15 AC5: Tooltip starts with all three rows ticked, and the last ticked one cannot be unticked', async ({ openPopup }) => {
  const popup = await openPopup();
  const { tooltip } = parts(popup);
  await chooseMethod(popup, 'Tooltip');
  const row = (name: string) => tooltip.getByRole('checkbox', { name });
  for (const name of ['Zhuyin', 'Pinyin', 'Hán Việt']) await expect(row(name)).toBeChecked();
  await expect(tooltip.getByRole('checkbox')).toHaveCount(3);

  await row('Pinyin').uncheck();
  await expect(row('Zhuyin')).toBeEnabled();
  await row('Zhuyin').uncheck();
  await expect(row('Hán Việt')).toBeDisabled();
  await expect(row('Hán Việt')).toBeChecked();
  await popup.reload(); // still so when the popup is opened again
  await expect(row('Hán Việt')).toBeDisabled();
  await expect(row('Pinyin')).not.toBeChecked();
  await row('Pinyin').check();
  await expect(row('Hán Việt')).toBeEnabled();
});

test('#15 AC6: the hold-Alt scope shows only while the switch is on and the method is not Tooltip', async ({ openPopup }) => {
  const popup = await openPopup();
  const { hold, scope } = parts(popup);
  for (const label of ['Tắt', 'Đổi font', 'Ruby', 'Tooltip'] as const) {
    await chooseMethod(popup, label);
    await hold.uncheck();
    await expect(scope).toBeHidden();
    await hold.check();
    await expect(scope).toBeVisible({ visible: label !== 'Tooltip' });
  }
  await chooseMethod(popup, 'Ruby'); // back from Tooltip, with the switch still on
  await expect(scope).toBeVisible();
});

test('#15 AC6: each method keeps its own options, and hold Alt with its scope, after the browser is closed and opened again', async ({ baseUrl, extensionId }) => {
  const profile = mkdtempSync(path.join(tmpdir(), 'hanzi-inline-restart-'));
  const popupUrl = `chrome-extension://${extensionId}/popup.html`;
  // Its inputs are in the page before it has read the settings; a click before that is lost.
  const ready = (popup: Page) => expect(popup.locator('input[name="method"]')).toHaveCount(METHOD_COUNT);
  try {
    let context = await launch(profile);
    let popup = await context.newPage();
    await popup.goto(popupUrl);
    await ready(popup);
    let p = parts(popup);
    await p.hold.check();
    await p.scope.selectOption('paragraph');
    await chooseMethod(popup, 'Tooltip');
    await p.tooltip.getByLabel('Zhuyin').uncheck();
    await chooseMethod(popup, 'Ruby');
    await p.reading.getByLabel('Pinyin').check();
    await p.hanViet.check();
    await expect.poll(() => popup.evaluate(async () => {
      const { local } = (globalThis as unknown as { chrome: { storage: { local: { get(key: string): Promise<{ settings: { ruby: { hanViet: boolean } } }> } } } }).chrome.storage;
      return (await local.get('settings')).settings.ruby.hanViet;
    })).toBe(true); // saved
    await context.close();

    context = await launch(profile);
    popup = await context.newPage();
    await popup.goto(popupUrl);
    await ready(popup);
    p = parts(popup);
    await expect(p.methods.getByLabel('Ruby')).toBeChecked();
    await expect(p.reading.getByLabel('Pinyin')).toBeChecked();
    await expect(p.hanViet).toBeChecked();
    await expect(p.font).toHaveValue('page');
    await expect(p.hold).toBeChecked();
    await expect(p.scope).toHaveValue('paragraph');

    // And a page: nothing until the switch is off, then both annotations.
    const page = await context.newPage();
    await page.goto(`${baseUrl}/basic.html`);
    await page.waitForTimeout(500);
    expect(await markerIds(page)).toEqual([]);
    await p.hold.uncheck();
    await expect.poll(() => page.locator(`${RUBY}:has(> rt[data-rt="yín"]) rt[data-hv="ngân"]`).count()).toBe(1);

    await chooseMethod(popup, 'Tooltip');
    await expect(p.tooltip.getByLabel('Zhuyin')).not.toBeChecked();
    await expect(p.tooltip.getByLabel('Pinyin')).toBeChecked();
    await expect(p.tooltip.getByLabel('Hán Việt')).toBeChecked();
    await context.close();
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
});

test('#15 AC7: settings stored before the update show in the popup and on the page as they did, and the next change keeps them', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await popup.evaluate(async () => {
    const { local } = (globalThis as unknown as { chrome: { storage: { local: { set(items: object): Promise<void> } } } }).chrome.storage;
    await local.set({ settings: { method: 'ruby-zhuyin', showPinyin: true, showZhuyin: false, showHanViet: false, zhuyinPosition: 'top', zhuyinFont: 'lishu', holdAlt: false, holdScope: 'paragraph' } });
  });
  await rubyOn(page);
  expect(await lishuFaces(page)).toBe(1);
  expect(await page.locator(`${RUBY} rt[data-tone]`).count()).toBe(0);
  await popup.reload();
  const p = parts(popup);
  await expect(p.methods.getByLabel('Ruby')).toBeChecked();
  await expect(p.reading.getByLabel('Zhuyin trên đầu')).toBeChecked();
  await expect(p.font).toHaveValue('lishu');
  await p.hanViet.check();
  await expect.poll(() => page.locator(`${RUBY} rt[data-hv]`).count()).toBeGreaterThan(40);
  await popup.reload();
  await expect(p.reading.getByLabel('Zhuyin trên đầu')).toBeChecked();
  await expect(p.font).toHaveValue('lishu');
  await expect(p.hanViet).toBeChecked();
  await p.hold.check();
  await expect(p.scope).toHaveValue('paragraph');
});

test('AC3 + AC4: Ruby, then Tooltip with nothing of Ruby left, then off leaves nothing', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await expect.poll(() => markerIds(page)).toEqual([]);
  await chooseMethod(popup, 'Ruby');
  await rubyOn(page);
  expect(new Set(await markerIds(page))).toEqual(new Set(['ruby']));
  await chooseMethod(popup, 'Tooltip');
  await tooltipOn(page);
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => markerIds(page)).toEqual([]);
});

test('AC5: 10 rapid switches end on the last choice, clean, with no "Tắt chưa sạch" warning', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const warnings: string[] = [];
  page.on('console', (msg) => {
    if (msg.text().includes('[phien-am]') && msg.type() !== 'info') warnings.push(msg.text());
  });
  for (const label of ['Ruby', 'Tooltip', 'Tắt', 'Ruby', 'Tooltip', 'Ruby', 'Tắt', 'Tooltip', 'Ruby', 'Tooltip'] as const) await chooseMethod(popup, label);
  await tooltipOn(page);
  await page.waitForTimeout(500); // let any switch still queued run
  expect(await markerIds(page)).toEqual(['tooltip']);
  expect(warnings).toEqual([]);
});

test('AC6: reload keeps the choice', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await chooseMethod(popup, 'Ruby');
  await rubyOn(page);
  await page.reload();
  await rubyOn(page);
  expect(new Set(await markerIds(page))).toEqual(new Set(['ruby']));
});

test('AC7: two tabs both follow a change made in the popup', async ({ openTestPage, openPopup }) => {
  const tabs = [await openTestPage(), await openTestPage()];
  const popup = await openPopup();
  await chooseMethod(popup, 'Tooltip');
  for (const tab of tabs) await tooltipOn(tab);
  await chooseMethod(popup, 'Ruby');
  for (const tab of tabs) await rubyOn(tab);
  await parts(popup).hanViet.check(); // an option, not only the method
  for (const tab of tabs) await expect.poll(() => tab.locator(`${RUBY} rt[data-hv]`).count()).toBeGreaterThan(40);
});

test('AC11: the page only gains marked nodes, and nothing goes over the network', async ({ openTestPage, openPopup, baseUrl, requests }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  for (const label of ['Ruby', 'Tooltip', 'Đổi font', 'Tắt', 'Ruby'] as const) await chooseMethod(popup, label);
  await parts(popup).hanViet.check();
  await expect.poll(() => page.locator(`${RUBY} rt[data-hv]`).count()).toBeGreaterThan(40);
  await storeSettings(popup, { ruby: { reading: 'none', hanViet: false, font: 'lishu' } });
  await expect.poll(() => page.locator(`span[${MARKER}="ruby-font"]`).count()).toBeGreaterThan(3);
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => markerIds(page)).toEqual([]);

  expect(await violations(page)).toEqual([]);
  const stray = requests.filter((url) => !url.startsWith(baseUrl) && !url.startsWith('chrome-extension://') && !url.startsWith('data:'));
  expect(stray).toEqual([]);
});

test('#11: the reading core is loaded only when a method needs it (not for Tắt or Đổi font), and only once', async ({ openTestPage, openPopup, extensionId, requests }) => {
  const readingUrl = `chrome-extension://${extensionId}/reading.js`;
  const readingLoads = () => requests.filter((url) => url === readingUrl).length;
  const page = await openTestPage();
  const popup = await openPopup();

  // Tắt, then Đổi font: neither needs the core.
  await chooseMethod(popup, 'Đổi font');
  await expect.poll(() => markerIds(page)).toContain('font');
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(readingLoads()).toBe(0);

  // Ruby needs it: it is loaded, and the ruby is drawn from it.
  await storeSettings(popup, { ruby: { reading: 'pinyin', hanViet: false, font: 'page' } });
  await chooseMethod(popup, 'Ruby');
  await expect.poll(() => page.locator(`${RUBY} > rt`).first().getAttribute('data-rt')).toBe('cè'); // 測 in the <h1>
  expect(readingLoads()).toBe(1);

  // Tooltip after Ruby reuses the loaded core: no second request.
  await chooseMethod(popup, 'Tooltip');
  await tooltipOn(page);
  expect(readingLoads()).toBe(1);
});
