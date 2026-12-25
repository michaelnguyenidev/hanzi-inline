import type { CDPSession, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { TEXT } from '../../entrypoints/popup/text';
import type { SettingsPatch } from '../../utils/settings';
import { chooseMethod, expect, familyOf, fontsOf, MARKER, markerIds, ownFaces, platformFonts, storeSettings, test, type Font } from './fixtures';

// The fonts of Ruby and of Đổi font (#16; test names carry its AC numbers). No test names a font: they all go by the list
// (fonts/registry.ts), so dropping one from it breaks nothing here.

const METHODS = {
  ruby: { label: 'Ruby', select: 'rubyFont', fonts: fontsOf('ruby') },
  font: { label: 'Đổi font', select: 'fontFamily', fonts: fontsOf('font') },
} as const;
type Use = keyof typeof METHODS;
const USES = ['ruby', 'font'] as const;
const EVIDENCE_DIR = 'evidence';

const bodyHtml = (page: Page) => page.evaluate(() => document.body.innerHTML);
const fontRequests = (urls: string[]) => urls.filter((url) => url.includes('/fonts/'));

// #han is what every font must draw. A font may lack one of PROBES: common in simplified text, rare, and in hardly any font.
const PROBES = ['这', '𠮷', '𰻞'];
async function setText(page: Page) {
  await page.evaluate((probes) => {
    const p = (id: string, text: string) => Object.assign(document.createElement('p'), { id, textContent: text });
    document.body.replaceChildren(p('han', '銀'), p('text', '銀行的行長說：「這件事得好好想想，床窗東國永書。」'), p('latin', 'TV Tiếng Việt 123'), ...probes.map((c, i) => p(`probe-${i}`, c)));
    document.body.style.cssText = 'font: 32px monospace';
  }, PROBES);
}

// Ruby puts the character in an element of its own.
const drawnIn = (use: Use, id: string) => (use === 'ruby' ? `#${id} [${MARKER}="ruby-font"]` : `#${id}`);
const names = async (cdp: CDPSession, selector: string) => (await platformFonts(cdp, selector)).map((f) => f.familyName);

test('AC1 + AC2: the popup offers every font of the list with a few words on its look, those of Đổi font in two groups', async ({ openPopup }) => {
  const popup = await openPopup();
  const text = ({ id, label }: Font) => `${label} – ${TEXT.vi.fontKind[id]}`;
  await chooseMethod(popup, 'Ruby');
  await expect(popup.locator('select[name="rubyFont"] option')).toHaveText(['Font của trang', ...METHODS.ruby.fonts.map(text)]);
  await chooseMethod(popup, 'Đổi font');
  const select = popup.locator('select[name="fontFamily"]');
  await expect(select).toBeVisible();
  await expect(select).toHaveValue(METHODS.font.fonts[0]!.id);
  for (const [group, label] of [['zhuyin', 'Zhuyin'], ['pinyin', 'Pinyin']] as const) {
    await expect(select.locator(`optgroup[label="${label}"] > option`)).toHaveText(METHODS.font.fonts.filter((f) => f.group === group).map(text));
  }
  await expect(select.locator('option')).toHaveCount(METHODS.font.fonts.length);
});

for (const use of USES) {
  const { label, select, fonts } = METHODS[use];
  test(`AC1-AC4, ${label}: each font of the list, chosen in the popup, draws the characters it has, and only its own files are read`, async ({ openTestPage, openPopup, requests, baseUrl }) => {
    test.setTimeout(120_000);
    mkdirSync(EVIDENCE_DIR, { recursive: true });
    const page = await openTestPage();
    await setText(page);
    const popup = await openPopup();
    const cdp = await page.context().newCDPSession(page);
    const probes = PROBES.map((_, i) => `probe-${i}`);
    const pageFont: Record<string, string[]> = {};
    for (const id of ['latin', ...probes]) pageFont[id] = await names(cdp, `#${id}`);
    await page.bringToFront();

    let lacking = 0;
    await storeSettings(popup, { ruby: { reading: 'none', hanViet: false, font: 'page' } });
    if (use === 'ruby') await chooseMethod(popup, label);
    expect(fontRequests(requests)).toEqual([]);
    for (const [i, font] of fonts.entries()) {
      requests.length = 0;
      await popup.locator(`select[name="${select}"]`).selectOption(font.id, { force: true }); // hidden until its method is on
      if (use === 'font' && i === 0) await chooseMethod(popup, label);
      await expect.poll(async () => new Set(await ownFaces(page)), font.label).toEqual(new Set([familyOf(font.id)]));
      await expect(page.locator(drawnIn(use, 'han'))).toBeVisible();
      // Chromium's own word for it: a font that came from a file, by the name inside that file.
      await expect.poll(async () => (await platformFonts(cdp, drawnIn(use, 'han'))).map((f) => [f.familyName, f.isCustomFont]), font.label).toEqual([[font.drawnAs, true]]);

      if (use === 'ruby') {
        for (const id of probes) {
          const used = await names(cdp, drawnIn(use, id));
          if (used.join() !== font.drawnAs) {
            expect(used, `${font.label}: a character it lacks`).toEqual(pageFont[id]);
            lacking++;
          }
        }
        expect(await names(cdp, '#latin'), font.label).toEqual(pageFont.latin);
        expect(await page.evaluate(() => getComputedStyle(document.querySelector('#latin')!).fontFamily)).toBe('monospace');
      }
      const read = fontRequests(requests);
      expect(read.length, font.label).toBeGreaterThan(0);
      expect(read.filter((url) => !new URL(url).pathname.startsWith(`/fonts/${font.id}/`)), font.label).toEqual([]);
      expect(read.length, `${font.label}: only the files with characters of the page`).toBeLessThan(40);
      await page.screenshot({ path: `${EVIDENCE_DIR}/font-${use}-${font.id}.png` });
      expect(requests.filter((url) => !url.startsWith(baseUrl) && !url.startsWith('chrome-extension://') && !url.startsWith('data:'))).toEqual([]);
    }
    if (use === 'ruby') expect(lacking).toBeGreaterThan(0); // the fallback really was looked at
  });
}

test('AC4: no file of a font is read for Tooltip, or for Ruby in the page font, with hold Alt or without', async ({ openTestPage, openPopup, requests }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  for (const hold of [false, true]) {
    await popup.getByLabel('Chỉ hiện khi giữ Alt').setChecked(hold);
    await chooseMethod(popup, 'Ruby');
    await page.waitForTimeout(400);
    await chooseMethod(popup, 'Tooltip');
    await page.waitForTimeout(400);
  }
  expect(requests.some((url) => url.endsWith('/reading.js'))).toBe(true);
  expect(fontRequests(requests)).toEqual([]);
});

// A font in one file and one in many, for each method. The hold-Alt and strict CSP tests of the other specs use one font.
const CASES = USES.flatMap((use) =>
  [METHODS[use].fonts.find((f) => f.files === 1), METHODS[use].fonts.find((f) => f.files > 1)].flatMap((font) => (font ? [{ use, font }] : [])),
);
const chosen = ({ use, font }: (typeof CASES)[number]) =>
  (use === 'ruby' ? { ruby: { reading: 'zhuyin-side', hanViet: true, font: font.id } } : { fontMethod: { family: font.id } }) as SettingsPatch;
const drawnBy = (use: Use) => (use === 'ruby' ? `ruby[${MARKER}="ruby-hv"]` : 'h1');

for (const c of CASES) {
  const { use, font } = c;
  const { label } = METHODS[use];
  const name = `${label}, ${font.label} (${font.files === 1 ? 'one file' : 'many files'})`;

  test(`AC8, ${name}: loaded ahead, on the page only while Alt is held, and not read again for the next press`, async ({ openTestPage, openPopup, requests }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    const cdp = await page.context().newCDPSession(page);
    const html = await bodyHtml(page);
    await storeSettings(popup, chosen(c));
    await popup.getByLabel('Chỉ hiện khi giữ Alt').check();
    await chooseMethod(popup, label);
    await page.bringToFront();
    await expect.poll(() => fontRequests(requests).filter((url) => !url.endsWith('.json')).length).toBeGreaterThan(0);
    await page.waitForTimeout(1500); // several MB
    const ahead = fontRequests(requests).length;
    expect(await markerIds(page)).toEqual([]);
    expect(await ownFaces(page)).toEqual([]);

    for (let press = 0; press < 2; press++) {
      await page.keyboard.down('Alt');
      await expect.poll(async () => (await markerIds(page)).length).toBeGreaterThan(1);
      await expect.poll(async () => (await platformFonts(cdp, drawnBy(use))).some((f) => f.familyName === font.drawnAs && f.isCustomFont)).toBe(true);
      expect(new Set(await ownFaces(page))).toEqual(new Set([familyOf(font.id)]));
      await page.keyboard.up('Alt');
      await expect.poll(() => markerIds(page)).toEqual([]);
      expect(await bodyHtml(page)).toBe(html);
      expect(await ownFaces(page)).toEqual([]);
    }
    expect(fontRequests(requests).length).toBe(ahead);
    expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
  });

  test(`AC1 + AC2, ${name}: text the page adds later is drawn in the font too`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    await page.evaluate(() => (document.body.innerHTML = '<p>銀</p>')); // needs one file; 龜 is in another, if there are many
    const popup = await openPopup();
    const cdp = await page.context().newCDPSession(page);
    await storeSettings(popup, chosen(c));
    await chooseMethod(popup, label);
    await expect.poll(() => ownFaces(page).then((all) => all.length)).toBe(font.files);
    await page.bringToFront();
    await page.evaluate(() => document.body.append(Object.assign(document.createElement('h1'), { textContent: '龜' })));
    const added = use === 'ruby' ? `h1 ${drawnBy(use)}` : 'h1';
    await expect(page.locator(added)).toBeVisible();
    await expect.poll(async () => (await platformFonts(cdp, added)).map((f) => f.familyName)).toEqual([font.drawnAs]);
  });

  test(`AC8, ${name}: works behind a strict CSP, and Tắt leaves the page as it was`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage('/csp.html?policy=default-src');
    const popup = await openPopup();
    const cdp = await page.context().newCDPSession(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => ['error', 'warning'].includes(msg.type()) && errors.push(msg.text()));
    const html = await bodyHtml(page);
    await storeSettings(popup, chosen(c));
    await chooseMethod(popup, label);
    await expect.poll(async () => (await markerIds(page)).length).toBeGreaterThan(1);
    await expect.poll(async () => (await platformFonts(cdp, drawnBy(use))).some((f) => f.familyName === font.drawnAs && f.isCustomFont)).toBe(true);

    await chooseMethod(popup, 'Tắt');
    await expect.poll(() => markerIds(page)).toEqual([]);
    expect(await bodyHtml(page)).toBe(html);
    expect(await ownFaces(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}
