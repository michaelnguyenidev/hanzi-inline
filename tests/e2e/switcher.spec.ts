import { badgeText, chooseMethod, expect, markerIds, MARKER, METHOD_COUNT, outline, test } from './fixtures';

const BLUE = 'rgb(37, 99, 235)';
const RED = 'rgb(220, 38, 38)';

test('AC2: popup shows one radio per method and 3 toggles, with the defaults (off, only Pinyin)', async ({ openPopup }) => {
  const popup = await openPopup();
  await expect(popup.getByRole('radio')).toHaveCount(METHOD_COUNT);
  await expect(popup.getByRole('checkbox')).toHaveCount(3);
  await expect(popup.getByLabel('Tắt')).toBeChecked();
  await expect(popup.getByLabel('Dummy A')).not.toBeChecked();
  await expect(popup.getByLabel('Dummy B')).not.toBeChecked();
  await expect(popup.getByRole('checkbox', { name: 'Pinyin' })).toBeChecked();
  await expect(popup.getByRole('checkbox', { name: 'Zhuyin' })).not.toBeChecked();
  await expect(popup.getByLabel('Hán Việt', { exact: true })).not.toBeChecked();
});

test('AC2: popup reflects saved settings when reopened', async ({ openPopup }) => {
  const popup = await openPopup();
  await chooseMethod(popup, 'Dummy B');
  await popup.getByRole('checkbox', { name: 'Zhuyin' }).check();
  await popup.getByRole('checkbox', { name: 'Pinyin' }).uncheck();
  await popup.reload();
  await expect(popup.getByLabel('Dummy B')).toBeChecked();
  await expect(popup.getByRole('checkbox', { name: 'Zhuyin' })).toBeChecked();
  await expect(popup.getByRole('checkbox', { name: 'Pinyin' })).not.toBeChecked();
});

test('AC3 + AC4: Dummy A blue, Dummy B red with no Dummy A left, off leaves nothing', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await expect.poll(() => markerIds(page)).toEqual([]);

  await chooseMethod(popup, 'Dummy A');
  await expect.poll(() => outline(page)).toBe(BLUE);
  expect(await markerIds(page)).toEqual(['dummy-a', 'dummy-a']);
  await expect(page.locator(`div[${MARKER}]`)).toBeVisible();

  await chooseMethod(popup, 'Dummy B');
  await expect.poll(() => outline(page)).toBe(RED);
  expect(await markerIds(page)).toEqual(['dummy-b', 'dummy-b']);

  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => page.evaluate((m) => document.querySelectorAll(`[${m}]`).length, MARKER)).toBe(0);
  expect(await outline(page)).not.toBe(BLUE);
  expect(await outline(page)).not.toBe(RED);
});

test('AC5: 10 rapid switches end on the last choice, clean, with no "Tắt chưa sạch" warning', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const warnings: string[] = [];
  page.on('console', (msg) => {
    if (msg.text().includes('[phien-am]')) warnings.push(msg.text());
  });

  const labels = ['Dummy A', 'Dummy B', 'Tắt', 'Dummy A', 'Dummy B', 'Dummy A', 'Tắt', 'Dummy B', 'Dummy A', 'Dummy B'];
  for (const label of labels) await popup.getByLabel(label).check({ noWaitAfter: true });

  await expect.poll(() => outline(page)).toBe(RED);
  await expect.poll(() => markerIds(page)).toEqual(['dummy-b', 'dummy-b']);
  expect(warnings).toEqual([]);
});

test('AC6: reload keeps the choice', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await chooseMethod(popup, 'Dummy A');
  await expect.poll(() => outline(page)).toBe(BLUE);

  await page.reload();
  await expect.poll(() => outline(page)).toBe(BLUE);
  expect(await markerIds(page)).toEqual(['dummy-a', 'dummy-a']);
});

test('AC7: two tabs both follow a change made in the popup', async ({ openTestPage, openPopup }) => {
  const tab1 = await openTestPage();
  const tab2 = await openTestPage();
  const popup = await openPopup();

  await chooseMethod(popup, 'Dummy B');
  await expect.poll(() => outline(tab1)).toBe(RED);
  await expect.poll(() => outline(tab2)).toBe(RED);

  await chooseMethod(popup, 'Dummy A');
  await expect.poll(() => outline(tab1)).toBe(BLUE);
  await expect.poll(() => outline(tab2)).toBe(BLUE);
});

test('AC8: toggling the reading types updates the corner label', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await chooseMethod(popup, 'Dummy A');
  await expect.poll(() => badgeText(page)).toBe('dummy-a: pinyin');

  await popup.getByRole('checkbox', { name: 'Zhuyin' }).check();
  await expect.poll(() => badgeText(page)).toBe('dummy-a: pinyin, zhuyin');

  await popup.getByLabel('Hán Việt', { exact: true }).check();
  await expect.poll(() => badgeText(page)).toBe('dummy-a: pinyin, zhuyin, Hán Việt');

  await popup.getByRole('checkbox', { name: 'Pinyin' }).uncheck();
  await popup.getByRole('checkbox', { name: 'Zhuyin' }).uncheck();
  await popup.getByLabel('Hán Việt', { exact: true }).uncheck();
  await expect.poll(() => badgeText(page)).toBe('dummy-a: không có phiên âm');
});

test('AC11: the page only gains marked nodes, and nothing goes over the network', async ({ openTestPage, openPopup, baseUrl, requests }) => {
  const page = await openTestPage();
  const popup = await openPopup();

  for (const label of ['Dummy A', 'Dummy B', 'Tắt', 'Dummy A']) {
    await chooseMethod(popup, label);
  }
  await popup.getByLabel('Hán Việt', { exact: true }).check();
  await expect.poll(() => badgeText(page)).toBe('dummy-a: pinyin, Hán Việt');
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => markerIds(page)).toEqual([]);

  expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);

  const stray = requests.filter((url) => !url.startsWith(baseUrl) && !url.startsWith('chrome-extension://') && !url.startsWith('data:'));
  expect(stray).toEqual([]);
});

test('#11: the reading core is loaded only when a method needs it (not for Tắt or A), and only once', async ({ openTestPage, openPopup, extensionId, requests }) => {
  const readingUrl = `chrome-extension://${extensionId}/reading.js`;
  const readingLoads = () => requests.filter((url) => url === readingUrl).length;
  const page = await openTestPage();
  const popup = await openPopup();

  // Tắt, then A: neither needs the core.
  await chooseMethod(popup, 'A — Đổi font (chỉ zhuyin)');
  await expect.poll(() => markerIds(page)).toContain('font');
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(readingLoads()).toBe(0);

  // B1 needs it: it is loaded, and the ruby is drawn from it.
  await chooseMethod(popup, 'B1 — Ruby pinyin (chỉ pinyin)');
  await expect.poll(() => page.locator(`ruby[${MARKER}="ruby-pinyin"] > rt`).first().getAttribute('data-rt')).toBe('cè'); // 測 in the <h1>
  expect(readingLoads()).toBe(1);

  // D after B1 reuses the loaded core: no second request.
  await chooseMethod(popup, 'D — Tooltip khi rê chuột');
  await expect.poll(() => markerIds(page)).toEqual(['tooltip']);
  expect(readingLoads()).toBe(1);
});
