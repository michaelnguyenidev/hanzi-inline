import { test as base, chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const MARKER = 'data-phien-am';
export const METHOD_COUNT = 8; // Tắt, A (font), B1/B2/B3 (ruby-pinyin, ruby-zhuyin, ruby-hanviet), D (tooltip), Dummy A, Dummy B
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

interface Fixtures {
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

  context: async ({}, use) => {
    const userDataDir = mkdtempSync(path.join(tmpdir(), 'hanzi-inline-e2e-'));
    // `channel: 'chromium'` is the full Chromium in new headless mode, which supports extensions.
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
    });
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
      await page.addInitScript((marker) => {
        const violations: string[] = [];
        (window as unknown as { __violations: string[] }).__violations = violations;
        const marked = (node: Node | null): boolean => {
          for (let n: Node | null = node; n; n = n.parentNode) {
            if (n instanceof Element && n.hasAttribute(marker)) return true;
          }
          return false;
        };
        // A page node taken out and later put back under the same parent (B1 restoring the original Text) is not damage.
        const removedFrom = new WeakMap<Node, Node>();
        // Start after the page's own load: its HTML and scripts are not the extension's doing.
        const observe = () => new MutationObserver((records) => {
          for (const r of records) {
            r.removedNodes.forEach((n) => removedFrom.set(n, r.target));
            if (r.type === 'attributes') {
              // The marker itself coming or going is the extension's own bookkeeping, not page damage.
              if (r.attributeName !== marker && !marked(r.target)) violations.push(`attribute ${r.attributeName} on <${(r.target as Element).tagName}>`);
            } else if (r.type === 'childList' && !marked(r.target)) {
              r.addedNodes.forEach((n) => {
                if (!marked(n) && removedFrom.get(n) !== r.target) violations.push(`added ${n.nodeName} to <${(r.target as Element).tagName}>`);
              });
            }
          }
        }).observe(document, { childList: true, subtree: true, attributes: true });
        if (document.readyState === 'complete') observe();
        else window.addEventListener('load', observe, { once: true });
      }, MARKER);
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

export async function chooseMethod(popup: Page, label: string) {
  await popup.getByLabel(label).check();
}

export async function markerIds(page: Page): Promise<string[]> {
  return page.evaluate((m) => [...document.querySelectorAll(`[${m}]`)].map((el) => el.getAttribute(m) ?? ''), MARKER);
}

export async function outline(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.documentElement).outlineColor);
}

export async function badgeText(page: Page): Promise<string> {
  return page.locator(`div[${MARKER}]`).innerText();
}

// The four looks of B2 (#13): where the zhuyin goes, and the font of the characters.
export interface ZhuyinLook {
  position: 'side' | 'top';
  font: 'page' | 'lishu';
}
export const ZHUYIN_LOOKS: ZhuyinLook[] = (['side', 'top'] as const).flatMap((position) =>
  (['page', 'lishu'] as const).map((font) => ({ position, font })),
);

// Store the look the way the popup does, without choosing B2 first: the page then gets it in one pass.
export async function storeZhuyinLook(popup: Page, look: ZhuyinLook) {
  await popup.evaluate(async ({ position, font }) => {
    type Area = { get(key: string): Promise<{ settings?: object }>; set(items: object): Promise<void> };
    const { local } = (globalThis as unknown as { chrome: { storage: { local: Area } } }).chrome.storage;
    const { settings } = await local.get('settings');
    await local.set({ settings: { ...settings, zhuyinPosition: position, zhuyinFont: font } });
  }, look);
}

/** How many clerical-script faces the page has registered. */
export async function lishuFaces(page: Page): Promise<number> {
  return page.evaluate(() => [...document.fonts].filter((f) => f.family.includes('Phien Am Lishu')).length);
}
