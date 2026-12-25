import type { BrowserContext, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { TEXT } from '../../entrypoints/popup/text';
import { fontsOf, expect, MARKER, storeSettings, test } from './fixtures';

// Vietnamese and English: the extension's name by Chrome's language, the popup's words by the reader's choice.
// Test names carry the AC numbers of #26. The Vietnamese popup itself is what every other spec drives.

const RUBY = `ruby[${MARKER}="ruby"]`;
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

type Local = { get(keys: string | null): Promise<Record<string, unknown>>; set(items: object): Promise<void> };
type Chrome = {
  chrome: {
    storage: { local: Local };
    action: { getTitle(details: object): Promise<string> };
    runtime: { getManifest(): { name: string; description: string } };
  };
};

const language = (popup: Page) => popup.locator('select[name="language"]');
const method = (popup: Page, id: string) => popup.locator(`input[name="method"][value="${id}"]`);
const htmlLang = (popup: Page) => popup.evaluate(() => document.documentElement.lang);
const stored = (popup: Page) => popup.evaluate(() => (globalThis as unknown as Chrome).chrome.storage.local.get(null));

// Every word the popup holds, shown or not: texts, the options of the lists, their group headings and the spoken labels.
const words = (popup: Page) =>
  popup.evaluate(() => {
    const found: string[] = [document.title];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement!.closest('script')) found.push(node.textContent!.trim());
    }
    for (const el of document.querySelectorAll('[aria-label], optgroup')) found.push(el.getAttribute('aria-label') ?? el.getAttribute('label')!);
    return found.filter(Boolean);
  });

// The English of #25, as a reader meets it, top to bottom. Status lines and the zoom levels are tested apart.
const fonts = (use: 'ruby' | 'font') => fontsOf(use).map(({ id, label }) => `${label} – ${TEXT.en.fontKind[id]}`);
const ENGLISH = {
  legend: ['Display method', 'Font swap options', 'Ruby text options', 'Reading', 'Tooltip options', 'When to show', 'Page zoom', 'Language'],
  '#methods label': ['Off', 'Font swap', 'Ruby text', 'Tooltip'],
  '#ruby-reading label': ['Zhuyin on the right', 'Zhuyin above', 'Pinyin', 'None'],
  '#tooltip-rows label': ['Zhuyin', 'Pinyin', 'Hán Việt (Sino-Vietnamese)'],
  'label:has([name="rubyHanViet"])': ['Hán Việt (Sino-Vietnamese)'],
  'label:has([name="holdAlt"])': ['Only while holding Alt/Option'],
  'label > span[data-text="font"]': ['Font', 'Font'],
  'span[data-text="holdScopeLabel"]': ['Area shown while holding'],
  'select[name="holdScope"] option': ['Everything on screen', 'Paragraph under the pointer'],
  'select[name="rubyFont"] option': ['Page font', ...fonts('ruby')],
  'select[name="fontFamily"] option': fonts('font'),
  'select[name="language"] option': ['Follow Chrome', 'Tiếng Việt', 'English'],
};

async function expectEnglish(popup: Page) {
  for (const [selector, texts] of Object.entries(ENGLISH)) await expect(popup.locator(selector), selector).toHaveText(texts);
  await expect(popup.getByRole('heading', { level: 1 })).toHaveText('Hanzi Inline');
  await expect(popup).toHaveTitle('Hanzi Inline');
  expect(await htmlLang(popup)).toBe('en');
  await expect(popup.locator('select[name="pageZoom"]')).toHaveAttribute('aria-label', 'Page zoom');
  await expect(language(popup)).toHaveAttribute('aria-label', 'Language');
  // Nothing was left behind: the only Vietnamese is the two names that stay.
  expect((await words(popup)).filter((w) => VIETNAMESE.test(w.replace(/Hán Việt|Tiếng Việt/g, '')))).toEqual([]);
}

async function expectVietnamese(popup: Page) {
  await expect(popup.getByRole('group', { name: 'Phương pháp hiển thị' })).toBeVisible();
  await expect(popup.getByRole('heading', { level: 1 })).toHaveText('Phiên âm Hán tự');
  await expect(popup).toHaveTitle('Phiên âm Hán tự');
  expect(await htmlLang(popup)).toBe('vi');
}

const NAMES = {
  vi: { name: 'Phiên âm Hán tự', description: 'Hiển thị pinyin, zhuyin và Hán Việt trực tiếp trên trang web.' },
  en: { name: 'Hanzi Inline', description: 'Add pinyin, zhuyin (bopomofo) and Sino-Vietnamese (Hán Việt) readings to Chinese text, right on the web page.' },
};

// Chrome in Vietnamese, in English, and in a language the extension does not have.
for (const [chrome, lang] of [['vi', 'vi'], ['en', 'en'], ['ja', 'en']] as const) {
  test.describe(`Chrome in "${chrome}"`, () => {
    test.use({ language: chrome });

    test(`AC1: the extension, its description and its toolbar button are in "${lang}"`, async ({ openPopup }) => {
      const popup = await openPopup();
      const shown = await popup.evaluate(async () => {
        const { action, runtime } = (globalThis as unknown as Chrome).chrome;
        const { name, description } = runtime.getManifest();
        return { name, description, title: await action.getTitle({}) };
      });
      expect(shown).toEqual({ ...NAMES[lang], title: NAMES[lang].name });
    });

    test(`AC2 + AC6: with "Follow Chrome", the default, the popup is in "${lang}"`, async ({ openPopup }) => {
      const popup = await openPopup();
      await expect(language(popup)).toHaveValue('auto');
      if (lang === 'en') await expectEnglish(popup);
      else await expectVietnamese(popup);
      mkdirSync('evidence', { recursive: true });
      await method(popup, 'ruby').check();
      await popup.screenshot({ path: `evidence/popup-language-chrome-${chrome}.png`, fullPage: true });
    });
  });
}

test('AC3 + AC6: a chosen language rewrites the whole popup at once, and the popup keeps it when opened again', async ({ openPopup }) => {
  const popup = await openPopup();
  const vietnamese = await words(popup);

  await language(popup).selectOption('en');
  await expectEnglish(popup);
  await popup.reload();
  await expect(language(popup)).toHaveValue('en');
  await expectEnglish(popup);

  await language(popup).selectOption('vi');
  await expectVietnamese(popup);
  expect(await words(popup)).toEqual(vietnamese);
  await popup.reload();
  await expect(language(popup)).toHaveValue('vi');
  await expectVietnamese(popup);
});

test.describe('Chrome in English', () => {
  test.use({ language: 'en' });

  test('AC3: Tiếng Việt holds over Chrome, and "Follow Chrome" goes back to it', async ({ openPopup }) => {
    const popup = await openPopup();
    await language(popup).selectOption('vi');
    await expectVietnamese(popup);
    await popup.reload();
    await expectVietnamese(popup);
    await language(popup).selectOption('auto');
    await expectEnglish(popup);
    await popup.reload();
    await expectEnglish(popup);
  });
});

test('AC3: the status lines change language too', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  await page.goto('chrome://version'); // Chrome does not zoom this page
  const popup = await openPopup();
  await page.bringToFront(); // as under the toolbar popup: the "active tab" is the page
  await popup.reload();
  const zoom = popup.locator('select[name="pageZoom"]');
  await expect(zoom).toBeEnabled();
  await zoom.selectOption('150');
  await method(popup, 'ruby').check();
  await popup.locator('input[name="rubyReading"][value="none"]').check();
  const ruby = popup.locator('#ruby-status');
  const refused = popup.locator('#zoom-status');
  await expect(ruby).toHaveText('Chưa chọn gì để hiện: hãy chọn phiên âm, Hán Việt hoặc một font.');
  await expect(refused).toHaveText('Trang này không đổi cỡ được.');

  await language(popup).selectOption('en');
  await expect(ruby).toHaveText('Nothing to show yet. Choose a reading, Hán Việt or a font.');
  await expect(refused).toHaveText("This page can't be zoomed.");
});

test('AC3: a zoom that cannot be read is said in the chosen language', async ({ context, openPopup }) => {
  await context.addInitScript(() => {
    const { chrome } = globalThis as unknown as { chrome?: { tabs?: { getZoom(): Promise<number> } } };
    if (chrome?.tabs) chrome.tabs.getZoom = () => Promise.reject(new Error('no zoom'));
  });
  const popup = await openPopup();
  const status = popup.locator('#zoom-status');
  await expect(status).toHaveText('Không đọc được cỡ của trang này.');
  await language(popup).selectOption('en');
  await expect(status).toHaveText("Can't read this page's zoom level.");
});

test('AC4: changing the language runs no method again and changes no other choice', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await storeSettings(popup, {
    method: 'ruby',
    ruby: { reading: 'pinyin', hanViet: true, font: 'lishu' },
    fontMethod: { family: fontsOf('font')[1]!.id as never },
    tooltip: { pinyin: true, zhuyin: false, hanViet: true },
    holdScope: 'paragraph',
  });
  await popup.reload();
  await expect.poll(() => page.locator(`${RUBY} rt[data-hv]`).count()).toBeGreaterThan(40);

  // Note what the popup writes to storage, and keep the page's ruby elements: a method run again would draw new ones.
  await popup.evaluate(() => {
    const { local } = (globalThis as unknown as Chrome).chrome.storage;
    const set = local.set.bind(local);
    const seen = window as unknown as { written: string[] };
    seen.written = [];
    local.set = (items) => (seen.written.push(...Object.keys(items)), set(items));
  });
  const written = () => popup.evaluate(() => (window as unknown as { written: string[] }).written);
  const controls = () => popup.locator('input, select:not([name="language"])').evaluateAll((all) =>
    all.map((el) => [(el as HTMLInputElement).name, (el as HTMLInputElement).value, (el as HTMLInputElement).checked, (el as HTMLInputElement).disabled]));
  const before = { settings: (await stored(popup)).settings, controls: await controls(), html: await page.evaluate(() => document.documentElement.outerHTML) };
  const drawn = await page.locator(RUBY).elementHandles();

  for (const choice of ['en', 'vi', 'auto', 'en']) await language(popup).selectOption(choice);
  await expect.poll(async () => (await stored(popup)).language).toBe('en');
  await page.waitForTimeout(500); // a method run again would have started by now

  expect(await written()).toEqual(['language', 'language', 'language', 'language']);
  expect({ settings: (await stored(popup)).settings, controls: await controls(), html: await page.evaluate(() => document.documentElement.outerHTML) }).toEqual(before);
  for (const element of drawn) expect(await element.evaluate((el) => el.isConnected)).toBe(true);
  // The next change of a setting keeps the language.
  await method(popup, 'off').check();
  await expect.poll(() => page.locator(RUBY).count()).toBe(0);
  expect((await stored(popup)).language).toBe('en');
});

type Seen = { lang: string; title: string; text: string };

// Records every state the popup goes through, and holds back storage so that the wait before the language is known lasts.
async function watch(context: BrowserContext) {
  await context.addInitScript(() => {
    const { chrome } = globalThis as unknown as Partial<Chrome>;
    if (location.protocol !== 'chrome-extension:' || !chrome) return;
    const { local } = chrome.storage;
    const get = local.get.bind(local);
    local.get = async (keys) => (await new Promise((resolve) => setTimeout(resolve, 1500)), get(keys));
    const seen = ((window as unknown as { seen: Seen[] }).seen = [] as Seen[]);
    new MutationObserver(() => seen.push({ lang: document.documentElement?.lang ?? '', title: document.title, text: document.body?.textContent ?? '' }))
      .observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
  });
}

test('AC6: a popup whose language is not Chrome\'s never shows Chrome\'s first: nothing until the choice is read', async ({ context, openPopup }) => {
  const first = await openPopup();
  await language(first).selectOption('en');
  await expect.poll(async () => (await stored(first)).language).toBe('en');
  await watch(context);

  const popup = await context.newPage();
  await popup.goto(first.url());
  // Loaded, and storage has not answered yet.
  await expect(popup.locator('body')).toBeHidden();
  expect((await words(popup)).filter((w) => VIETNAMESE.test(w))).toEqual([]);
  await expect(popup.getByRole('heading', { level: 1, includeHidden: true })).toHaveText('');

  await expect(popup.locator('body')).toBeVisible();
  await expectEnglish(popup);
  const seen = await popup.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
  expect(seen.length).toBeGreaterThan(0);
  expect(new Set(seen.map((s) => s.lang).filter(Boolean))).toEqual(new Set(['en']));
  expect(new Set(seen.map((s) => s.title).filter(Boolean))).toEqual(new Set(['Hanzi Inline']));
  expect(seen.filter((s) => VIETNAMESE.test(s.text.replace(/Hán Việt|Tiếng Việt/g, '')))).toEqual([]);
});
