import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { chooseMethod, expect, familyOf, fontsOf, markerIds, storeSettings, test } from './fixtures';

// Method Đổi font (id `font`, #5) with its default font. Test names carry the issue's AC numbers. The other fonts: fonts.spec.ts.

const LABEL = 'Đổi font';
const DEFAULT = fontsOf('font')[0]!;
const FAMILY = familyOf(DEFAULT.id);
const SAMPLES = ['h1', 'h2', 'p', 'input', 'textarea', '[contenteditable]', 'pre', 'code', '#dynamic'];
const EVIDENCE_DIR = 'evidence';

const families = (page: Page): Promise<Record<string, string>> =>
  page.evaluate((selectors) => {
    const out: Record<string, string> = {};
    for (const s of selectors) out[s] = getComputedStyle(document.querySelector(s)!).fontFamily;
    return out;
  }, SAMPLES);

// FontFace entries of the family currently registered on the page, by status.
const fontFaces = (page: Page): Promise<string[]> =>
  page.evaluate((family) => [...document.fonts].filter((f) => f.family.replace(/"/g, '') === family).map((f) => f.status), FAMILY);

const loaded = async (page: Page) => (await fontFaces(page)).filter((s) => s === 'loaded').length;

// The family is applied to the page's own text and the chunks it needs are really loaded and used.
async function expectFontApplied(page: Page) {
  await expect.poll(() => loaded(page)).toBeGreaterThan(0);
  const now = await families(page);
  for (const s of ['h1', 'h2', 'p', '#dynamic']) expect(now[s]).toBe(`"${FAMILY}"`);
  expect(await page.evaluate((family) => document.fonts.check(`16px "${family}"`, '測試頁面'), FAMILY)).toBe(true);
}

async function pageText(page: Page) {
  return page.evaluate(() => document.body.textContent);
}

test('AC1: the popup offers Đổi font, with value font', async ({ openPopup }) => {
  const popup = await openPopup();
  await expect(popup.getByRole('radio', { name: LABEL })).toHaveAttribute('value', 'font');
});

test(`AC2: Đổi font draws the page in ${DEFAULT.label} (evidence screenshot saved)`, async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  expect(await fontFaces(page)).toEqual([]);
  await chooseMethod(popup, LABEL);
  await expectFontApplied(page);

  mkdirSync(EVIDENCE_DIR, { recursive: true });
  await page.bringToFront();
  await page.screenshot({ path: `${EVIDENCE_DIR}/font-basic.png`, fullPage: true });
});

test('AC3: the options of Ruby and Tooltip change nothing', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await storeSettings(popup, { ruby: { reading: 'none', hanViet: true, font: 'lishu' }, tooltip: { pinyin: true, zhuyin: false, hanViet: false } });
  await chooseMethod(popup, LABEL);
  await expectFontApplied(page);
  expect((await markerIds(page)).filter((id) => !id.startsWith('font'))).toEqual([]);
});

test('AC4 + AC10: input, textarea, contenteditable, pre and code keep their font; the text is not changed', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const before = await families(page);
  const textBefore = await pageText(page);
  await chooseMethod(popup, LABEL);
  await expectFontApplied(page);

  const after = await families(page);
  for (const s of ['input', 'textarea', '[contenteditable]', 'pre', 'code']) expect(after[s], s).toBe(before[s]);
  expect(await pageText(page)).toBe(textBefore);
});

test('AC5: from Đổi font to Tắt or Tooltip, the page is back as it was', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const before = await families(page);
  const warnings: string[] = [];
  page.on('console', (msg) => msg.text().includes('Tắt chưa sạch') && warnings.push(msg.text()));

  for (const [label, left] of [['Tắt', []], ['Tooltip', ['tooltip']]] as const) {
    await chooseMethod(popup, LABEL);
    await expectFontApplied(page);
    await chooseMethod(popup, label);
    await expect.poll(() => fontFaces(page)).toEqual([]);
    await expect.poll(() => markerIds(page)).toEqual(left);
    expect(await families(page)).toEqual(before);
  }
  expect(warnings).toEqual([]);
});

for (const last of ['Đổi font', 'Tắt', 'Tooltip'] as const) {
  test(`AC6: 10 quick switches ending on ${last} leave exactly that state, with no dirty-off warning`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    const before = await families(page);
    const warnings: string[] = [];
    page.on('console', (msg) => msg.text().includes('[phien-am]') && msg.type() === 'warning' && warnings.push(msg.text()));

    const labels = [LABEL, 'Tắt', LABEL, 'Tooltip', LABEL, 'Tắt', LABEL, 'Tooltip', last === 'Tắt' ? LABEL : 'Tắt', last] as const;
    for (const label of labels) await chooseMethod(popup, label);

    if (last === LABEL) {
      await expectFontApplied(page);
      expect(await markerIds(page)).toContain('font');
    } else {
      await expect.poll(() => fontFaces(page)).toEqual([]);
      await expect.poll(() => markerIds(page)).toEqual(last === 'Tắt' ? [] : ['tooltip']);
      expect(await families(page)).toEqual(before);
    }
    expect(warnings).toEqual([]);
  });
}

// AC7: behind a strict CSP, try the extension URL; if the page blocks it, load the same bytes from the content
// script. Which of the two happened is reported (console + test annotation) and must not break anything.
for (const policy of ['font-src', 'default-src']) {
  test(`AC7: strict CSP (${policy}): font still works or fails quietly, and Tắt is clean`, async ({ openTestPage, openPopup }, testInfo) => {
    const page = await openTestPage(`/csp.html?policy=${policy}`);
    const popup = await openPopup();
    const errors: string[] = [];
    const logs: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => msg.text().startsWith('[phien-am] font:') && logs.push(msg.text()));
    const before = await families(page);

    await chooseMethod(popup, LABEL);
    await expect.poll(() => logs.length, { message: 'the font renderer reports how it loaded' }).toBeGreaterThan(0);
    const measured = `CSP ${policy}: ${logs.join(' | ')}; page FontFaces loaded: ${await loaded(page)}`;
    console.log(`AC7 measured — ${measured}`);
    testInfo.annotations.push({ type: 'csp-measurement', description: measured });
    await page.screenshot({ path: `${EVIDENCE_DIR}/font-csp-${policy}.png` });
    expect(errors).toEqual([]);

    await chooseMethod(popup, 'Tắt');
    await expect.poll(() => fontFaces(page)).toEqual([]);
    await expect.poll(() => markerIds(page)).toEqual([]);
    expect(await families(page)).toEqual(before);
  });
}

// The content script's second way in: the page (or its CSP) refuses the font by URL, so the bytes are read
// in the content script. The test forces the refusal by aborting the browser's own font fetches.
test('AC7: when the font URL is refused, the bytes are read in the content script and Đổi font still works', async ({ context, openTestPage, openPopup }) => {
  await context.route(new RegExp(`/fonts/${DEFAULT.id}/.*\\.(woff2|ttf)$`), (route) =>
    route.request().resourceType() === 'font' ? route.abort() : route.continue(),
  );
  const page = await openTestPage();
  const popup = await openPopup();
  const logs: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => msg.text().startsWith('[phien-am] font:') && logs.push(msg.text()));
  const before = await families(page);

  await chooseMethod(popup, LABEL);
  await expectFontApplied(page);
  expect(logs.join('\n')).toMatch(/0 by url, [1-9]\d* by bytes/);
  expect(errors).toEqual([]);

  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => fontFaces(page)).toEqual([]);
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(await families(page)).toEqual(before);
});

test('AC8: Đổi font makes no request outside the extension and the page origin', async ({ openTestPage, openPopup, baseUrl, requests }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await chooseMethod(popup, LABEL);
  await expectFontApplied(page);

  const stray = requests.filter((url) => !url.startsWith(baseUrl) && !url.startsWith('chrome-extension://') && !url.startsWith('data:'));
  expect(stray).toEqual([]);
  const fontRequests = requests.filter((url) => /\.(woff2|ttf)$/.test(url));
  expect(fontRequests.length).toBeGreaterThan(0);
  expect(fontRequests.every((url) => url.startsWith('chrome-extension://') && url.includes(`/fonts/${DEFAULT.id}/`))).toBe(true);
  // Only the chunks the page's characters live in are fetched, not the whole 100+ files.
  expect(fontRequests.length).toBeLessThan(20);
});

test('AC10: while Tắt, the page has no marker, no FontFace and the same fonts', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  await openPopup();
  expect(await markerIds(page)).toEqual([]);
  expect(await fontFaces(page)).toEqual([]);
  expect((await families(page))['p']).not.toContain(FAMILY);
});

test('AC10: the page gains only marked nodes while Đổi font is on and off again', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await chooseMethod(popup, LABEL);
  await expectFontApplied(page);
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => markerIds(page)).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
});
