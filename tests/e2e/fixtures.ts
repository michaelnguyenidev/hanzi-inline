import { test as base, chromium, expect, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FONTS, type FontEntry } from '../../fonts/registry';
import type { RubyFont, RubySettings, SettingsPatch } from '../../utils/settings';

export const MARKER = 'data-phien-am';
export const SIZE_MARKER = 'data-phien-am-size'; // "Cỡ chữ" (core/text-size.ts)
export const METHOD_COUNT = 4; // Tắt, Đổi font, Ruby, Tooltip
const EXTENSION_PATH = realpathSync(path.resolve('.output/chrome-mv3'));
const TEST_PAGES = path.resolve('test-pages');
// Pages the local server hands out, by exact name.
const PAGES = ['basic.html', 'long.html', 'framework.html'];

// Policies served by /csp.html. `font-src` is the one named in the spec; `default-src` is the strictest
// common shape (no inline style either), kept to measure what the font method does under it.
export const CSP_POLICIES: Record<string, string> = {
  'font-src': "font-src 'self'",
  'default-src': "default-src 'self'",
};

// An unpacked extension without a manifest `key` gets the id sha256(absolute path)[0..32],
// with hex digits mapped to a-p. Phase 1 has no background script to read the id from,
// and this way the tests load the exact manifest that ships (no test-only `key`).
export function unpackedExtensionId(extensionPath: string): string {
  const hex = createHash('sha256').update(extensionPath).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode('a'.charCodeAt(0) + parseInt(c, 16))).join('');
}

/**
 * A browser with the extension, on a profile folder of its own. `language` is Chrome's: Vietnamese unless a test says
 * otherwise, since the tests find things in the popup by their Vietnamese words. On Linux it takes two settings: the
 * `LANGUAGE` variable picks `_locales`, and `locale` picks `i18n.getUILanguage()` (left out, the test runner makes it
 * `en-US`).
 */
export function launch(userDataDir: string, language = 'vi'): Promise<BrowserContext> {
  // `channel: 'chromium'` is the full Chromium in new headless mode, which supports extensions.
  return chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
    env: { ...(process.env as Record<string, string>), LANGUAGE: language },
    locale: language,
  });
}

interface Fixtures {
  /** Chrome's language: `test.use({ language: 'en' })`. */
  language: string;
  context: BrowserContext;
  extensionId: string;
  baseUrl: string;
  requests: string[];
  openTestPage: (path?: string) => Promise<Page>;
  openPopup: () => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  baseUrl: async ({}, use) => {
    const server: Server = createServer((req, res) => {
      const page = req.url === '/' ? 'basic.html' : req.url?.slice(1);
      if (page && PAGES.includes(page)) {
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(readFileSync(path.join(TEST_PAGES, page)));
      } else if (req.url?.startsWith('/csp.html')) {
        // The same page behind a strict CSP; `?policy=` picks one of CSP_POLICIES.
        const name = new URL(req.url, 'http://x').searchParams.get('policy') ?? 'font-src';
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.setHeader('content-security-policy', CSP_POLICIES[name] ?? CSP_POLICIES['font-src']!);
        res.end(readFileSync(path.join(TEST_PAGES, 'basic.html')));
      } else if (/^\/[a-z-]+\.html$/.test(req.url ?? '') && existsSync(path.join(TEST_PAGES, req.url!.slice(1)))) {
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(readFileSync(path.join(TEST_PAGES, req.url!.slice(1))));
      } else {
        res.statusCode = 404;
        res.end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    await use(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  },

  language: ['vi', { option: true }],

  context: async ({ language }, use) => {
    const userDataDir = mkdtempSync(path.join(tmpdir(), 'hanzi-inline-e2e-'));
    const context = await launch(userDataDir, language);
    await use(context);
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  },

  extensionId: async ({}, use) => {
    await use(unpackedExtensionId(EXTENSION_PATH));
  },

  // Every request the browser makes, as a URL string (AC11: nothing leaves the machine).
  requests: async ({ context }, use) => {
    const urls: string[] = [];
    context.on('request', (request) => urls.push(request.url()));
    await use(urls);
  },

  openTestPage: async ({ context, baseUrl, requests }, use) => {
    void requests;
    await use(async (pagePath = '/basic.html') => {
      const page = await context.newPage();
      // Record every node/attribute the page gains that is not inside a marked subtree (AC11).
      await page.addInitScript(([marker, size]) => {
        const violations: string[] = [];
        (window as unknown as { __violations: string[] }).__violations = violations;
        const marked = (node: Node | null): boolean => {
          for (let n: Node | null = node; n; n = n.parentNode) {
            // "Cỡ chữ" marks page elements with its own attribute: only its <style> is the extension's as a whole.
            if (n instanceof Element && (n.hasAttribute(marker!) || (n.nodeName === 'STYLE' && n.hasAttribute(size!)))) return true;
          }
          return false;
        };
        // A page node taken out and later put back under the same parent (Ruby restoring the original Text) is not damage.
        const removedFrom = new WeakMap<Node, Node>();
        // Start after the page's own load: its HTML and scripts are not the extension's doing.
        const observe = () => new MutationObserver((records) => {
          for (const r of records) {
            r.removedNodes.forEach((n) => removedFrom.set(n, r.target));
            if (r.type === 'attributes') {
              // The marker itself coming or going is the extension's own bookkeeping, not page damage.
              if (r.attributeName !== marker && r.attributeName !== size && !marked(r.target)) violations.push(`attribute ${r.attributeName} on <${(r.target as Element).tagName}>`);
            } else if (r.type === 'childList' && !marked(r.target)) {
              r.addedNodes.forEach((n) => {
                if (!marked(n) && removedFrom.get(n) !== r.target) violations.push(`added ${n.nodeName} to <${(r.target as Element).tagName}>`);
              });
            }
          }
        }).observe(document, { childList: true, subtree: true, attributes: true });
        if (document.readyState === 'complete') observe();
        else window.addEventListener('load', observe, { once: true });
      }, [MARKER, SIZE_MARKER]);
      await page.goto(`${baseUrl}${pagePath}`);
      return page;
    });
  },

  openPopup: async ({ context, extensionId }, use) => {
    await use(async () => {
      const popup = await context.newPage();
      await popup.goto(`chrome-extension://${extensionId}/popup.html`);
      await expect(popup.locator('input[name="method"]')).toHaveCount(METHOD_COUNT);
      return popup;
    });
  },
});

export { expect };

/** Pick a method in the popup by its whole label. */
export async function chooseMethod(popup: Page, label: 'Tắt' | 'Đổi font' | 'Ruby' | 'Tooltip') {
  await popup.getByRole('group', { name: 'Phương pháp hiển thị' }).getByLabel(label, { exact: true }).check({ noWaitAfter: true });
}

export async function markerIds(page: Page): Promise<string[]> {
  return page.evaluate((m) => [...document.querySelectorAll(`[${m}]`)].map((el) => el.getAttribute(m) ?? ''), MARKER);
}

/** Every choice of Ruby's options: 4 readings × Hán Việt off/on × 2 fonts. */
export const COMBINATIONS: RubySettings[] = (['zhuyin-side', 'zhuyin-top', 'pinyin', 'none'] as const).flatMap((reading) =>
  [false, true].flatMap((hanViet) => (['page', 'lishu'] as const).map((font) => ({ reading, hanViet, font }))),
);

/** A short name for a test title, e.g. `zhuyin-side + Hán Việt, lishu`. */
export const nameOf = ({ reading, hanViet, font }: RubySettings) => `${reading}${hanViet ? ' + Hán Việt' : ''}, ${font}`;

// Store settings the way the popup does, without the popup's controls: the page then gets them in one pass. The popup shows
// them after a reload. Options left out of a group are the defaults, not what was stored.
export async function storeSettings(popup: Page, patch: SettingsPatch) {
  await popup.evaluate(async (patch) => {
    type Area = { get(key: string): Promise<{ settings?: object }>; set(items: object): Promise<void> };
    const { local } = (globalThis as unknown as { chrome: { storage: { local: Area } } }).chrome.storage;
    const { settings } = await local.get('settings');
    await local.set({ settings: { ruby: {}, ...settings, ...patch } });
  }, patch);
}

/** Pick a font for Ruby in the popup. */
export async function chooseRubyFont(popup: Page, font: RubyFont) {
  await popup.locator('select[name="rubyFont"]').selectOption(font);
}

export type Font = FontEntry & { files: number };

/** The fonts of a method (fonts/registry.ts), with the number of files each has in the package. */
export const fontsOf = (use: FontEntry['use']): Font[] =>
  FONTS.filter((f) => f.use === use).map((f) => ({
    ...f,
    files: (JSON.parse(readFileSync(path.join(EXTENSION_PATH, 'fonts', f.id, 'chunks.json'), 'utf8')) as unknown[]).length,
  }));

/** The `font-family` the extension gives a font. */
export const familyOf = (id: string) => `Phien Am ${id}`;

/** The faces of the extension's own fonts that the page has registered, by family. */
export async function ownFaces(page: Page): Promise<string[]> {
  return page.evaluate(() => [...document.fonts].map((f) => f.family.replace(/"/g, '')).filter((family) => family.startsWith('Phien Am ')));
}

/** How many clerical-script faces the page has registered. */
export const lishuFaces = async (page: Page) => (await ownFaces(page)).filter((family) => family === familyOf('lishu')).length;

/** The fonts Chromium really used to draw the first text node of an element, by family name. */
export const usedFonts = async (cdp: CDPSession, selector: string) => (await platformFonts(cdp, selector)).map((f) => f.familyName);

export async function platformFonts(cdp: CDPSession, selector: string) {
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  await cdp.send('DOM.getDocument', { depth: 0 });
  const expression = `[...document.querySelector(${JSON.stringify(selector)}).childNodes].find((n) => n.nodeType === 3)`;
  const { result } = await cdp.send('Runtime.evaluate', { expression });
  const { nodeId } = await cdp.send('DOM.requestNode', { objectId: result.objectId! });
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  return fonts;
}
