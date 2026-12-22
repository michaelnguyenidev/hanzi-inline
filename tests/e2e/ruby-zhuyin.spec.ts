import type { CDPSession, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { chooseMethod, expect, lishuFaces, MARKER, storeZhuyinLook, test, ZHUYIN_LOOKS } from './fixtures';

// B2's own options (#13): zhuyin at the side or on top, page font or clerical script (隸書). Test names carry the AC
// numbers of #13. What B2 shares with B1 and B3 (copy, restore, long pages) runs for all four looks in ruby.spec.ts.

const LABEL = 'B2 — Ruby zhuyin';
const RUBY = `ruby[${MARKER}="ruby-zhuyin"]`;
const EVIDENCE_DIR = 'evidence';
const LISHU = { position: 'side', font: 'lishu' } as const;

// Replaces the page's body with paragraphs of our own, before B2 is on.
const setParagraphs = (page: Page, paragraphs: string[], css = '') =>
  page.evaluate(
    ({ paragraphs, css }) => {
      document.body.replaceChildren(...paragraphs.map((text) => Object.assign(document.createElement('p'), { textContent: text })));
      document.body.style.cssText = css;
    },
    { paragraphs, css },
  );

async function enableB2(page: Page, popup: Page) {
  await chooseMethod(popup, LABEL);
  await expect(page.locator(RUBY).first()).toBeAttached();
  await page.bringToFront();
}

interface Box { left: number; right: number; top: number; bottom: number }
interface Drawn { char: Box; rt: Box; symbols: Box; tone: Box }

// The boxes of a character and of what is drawn for it. Only the debugger can see where a ::before or ::after is.
async function boxesOf(page: Page, cdp: CDPSession, char: string): Promise<Drawn> {
  const rt = page.locator(RUBY, { hasText: char }).first().locator('rt');
  const { char: charBox, rt: rtBox } = await rt.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.previousSibling!);
    const box = ({ left, right, top, bottom }: DOMRect) => ({ left, right, top, bottom });
    el.setAttribute('data-probe', '');
    return { char: box(range.getBoundingClientRect()), rt: box(el.getBoundingClientRect()) };
  });
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-probe]' });
  const { node } = await cdp.send('DOM.describeNode', { nodeId });
  await rt.evaluate((el) => el.removeAttribute('data-probe'));
  const pseudo = async (type: string): Promise<Box> => {
    const { backendNodeId } = node.pseudoElements!.find((p) => p.pseudoType === type)!;
    const q = (await cdp.send('DOM.getBoxModel', { backendNodeId })).model.content;
    return { left: q[0]!, top: q[1]!, right: q[4]!, bottom: q[5]! };
  };
  return { char: charBox, rt: rtBox, symbols: await pseudo('before'), tone: await pseudo('after') };
}

// The fonts Chromium really used to draw the first text node of an element, by family name.
async function usedFonts(cdp: CDPSession, selector: string): Promise<string[]> {
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  await cdp.send('DOM.getDocument', { depth: 0 });
  const expression = `[...document.querySelector(${JSON.stringify(selector)}).childNodes].find((n) => n.nodeType === 3)`;
  const { result } = await cdp.send('Runtime.evaluate', { expression });
  const { nodeId } = await cdp.send('DOM.requestNode', { objectId: result.objectId! });
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  return fonts.map((f) => f.familyName);
}

test('AC1: position and font show in the popup only with B2, start at side and page font, and are kept after a reload', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const position = popup.getByRole('group', { name: 'Vị trí zhuyin' });
  const font = popup.getByRole('group', { name: 'Kiểu chữ' });
  await expect(position).toBeHidden();
  await expect(font).toBeHidden();

  await enableB2(page, popup);
  await expect(position.getByRole('radio')).toHaveCount(2);
  await expect(font.getByRole('radio')).toHaveCount(2);
  await expect(position.getByLabel('Bên phải')).toBeChecked();
  await expect(font.getByLabel('Giữ font của trang')).toBeChecked();

  await position.getByLabel('Trên đầu').check();
  await font.getByLabel('Lệ thư').check();
  await expect.poll(() => lishuFaces(page)).toBe(1); // the open page follows the popup
  await expect.poll(() => page.locator(`${RUBY} > rt[data-tone]`).count()).toBe(0);
  await popup.reload();
  await expect(position.getByLabel('Trên đầu')).toBeChecked();
  await expect(font.getByLabel('Lệ thư')).toBeChecked();

  await chooseMethod(popup, 'B1 — Ruby pinyin');
  await expect(position).toBeHidden();
  await expect(font).toBeHidden();
});

for (const look of ZHUYIN_LOOKS) {
  test(`AC2: 銀, 說, 著, 是 with zhuyin ${look.position}, ${look.font} font`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    // The page's own indent and letter spacing must not move the zhuyin.
    await setParagraphs(page, ['銀行說：我看著他是誰。'], 'font-size: 40px; text-indent: 2em; letter-spacing: 4px');
    await storeZhuyinLook(popup, look);
    await enableB2(page, popup);
    const cdp = await page.context().newCDPSession(page);

    if (look.position === 'top') {
      const { left, right, bottom } = await page.locator(`${RUBY} > rt`).first().evaluate((el) => el.getBoundingClientRect().toJSON());
      const char = await page.locator(RUBY).first().evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el.firstChild!);
        return range.getBoundingClientRect().toJSON();
      });
      expect(bottom).toBeLessThanOrEqual((char.top + char.bottom) / 2);
      expect(left).toBeLessThan(char.right);
      expect(right).toBeGreaterThan(char.left);
      return;
    }

    for (const [char, symbols, tone] of [['銀', 2, true], ['說', 3, false], ['著', 3, false], ['是', 1, true]] as const) {
      const b = await boxesOf(page, cdp, char);
      expect(b.rt.left, `${char}: right of the character`).toBeGreaterThanOrEqual(b.char.right - 0.5);
      expect(b.rt.top, `${char}: beside it, not under`).toBeLessThan(b.char.bottom);
      expect(b.rt.bottom, `${char}: beside it, not over`).toBeGreaterThan(b.char.top);
      // 40 px text: symbols of 12 px, one per line of 12.24 px.
      expect(b.symbols.bottom - b.symbols.top, `${char}: ${symbols} symbols in a column`).toBeCloseTo(symbols * 12.24, 0);
      expect(b.symbols.right - b.symbols.left, `${char}: one symbol wide`).toBeLessThan(16);
      expect(b.symbols.left, `${char}: inside its box`).toBeGreaterThanOrEqual(b.rt.left - 0.5);
      if (tone) {
        expect(b.tone.left, `${char}: tone right of the symbols`).toBeGreaterThanOrEqual(b.symbols.right - 0.5);
        expect(b.tone.right, `${char}: tone has a width`).toBeGreaterThan(b.tone.left);
      } else {
        expect(b.tone.right - b.tone.left, `${char}: no tone mark`).toBe(0);
      }
    }
    expect(await page.locator(RUBY, { hasText: '著' }).locator('rt').getAttribute('data-rt')).toBe('˙\nㄓ\nㄜ'); // the dot on top
  });
}

test('AC2: at any width, a character stays with its zhuyin and no line starts with punctuation', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await setParagraphs(page, ['銀行的行長說：「這件事得好好想想，我們得到的結果還不夠。」他還是很快樂；一直為人民服務！好嗎？對、好。'], 'font-size: 20px');
  await enableB2(page, popup);
  for (let width = 120; width <= 420; width += 12) {
    const bad = await page.evaluate(
      ({ width, ruby }) => {
        const p = document.querySelector('p')!;
        p.style.width = `${width}px`;
        const left = p.getBoundingClientRect().left;
        const out: string[] = [];
        for (const el of p.querySelectorAll(ruby)) {
          const range = document.createRange();
          range.selectNodeContents(el.firstChild!);
          const char = range.getBoundingClientRect();
          const rt = el.querySelector('rt')!.getBoundingClientRect();
          if (rt.left < char.right - 0.5 || rt.top >= char.bottom) out.push(`${el.textContent} parted`);
        }
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          for (let i = 0; i < n.nodeValue!.length; i++) {
            if (!'，。：；！？、」'.includes(n.nodeValue![i]!)) continue;
            const range = document.createRange();
            range.setStart(n, i);
            range.setEnd(n, i + 1);
            if (range.getBoundingClientRect().left <= left + 1) out.push(`line starts with ${n.nodeValue![i]}`);
          }
        }
        return out;
      },
      { width, ruby: RUBY },
    );
    expect(bad, `paragraph ${width}px wide`).toEqual([]);
  }
});

test('AC3: clerical script draws the annotated characters it has; other characters, Latin, zhuyin and the rest of the page keep the page font', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await setParagraphs(page, ['銀', '这', 'TV ABC', '是 TV'], 'font-family: monospace');
  const cdp = await page.context().newCDPSession(page);
  const pageFont = { han: await usedFonts(cdp, 'p:nth-of-type(1)'), simplified: await usedFonts(cdp, 'p:nth-of-type(2)'), latin: await usedFonts(cdp, 'p:nth-of-type(3)') };

  await storeZhuyinLook(popup, LISHU);
  await enableB2(page, popup);
  await expect(page.locator(RUBY)).toHaveCount(3);
  expect(pageFont.han.join()).not.toContain('MOE');
  expect((await usedFonts(cdp, `p:nth-of-type(1) ${RUBY}`)).join()).toMatch(/MOE-Li|教育部隸書/);
  expect(await usedFonts(cdp, `p:nth-of-type(2) ${RUBY}`)).toEqual(pageFont.simplified); // 这 is not in the font
  expect(await usedFonts(cdp, 'p:nth-of-type(3)')).toEqual(pageFont.latin);
  expect(await usedFonts(cdp, `p:nth-of-type(4) > span[${MARKER}]`)).toEqual(pageFont.latin); // " TV" next to an annotated character
  const families = await page.evaluate((ruby) => ['p', `${ruby} > rt`, `span[data-phien-am]`].map((s) => getComputedStyle(document.querySelector(s)!).fontFamily), RUBY);
  expect(families).toEqual(['monospace', 'monospace', 'monospace']);
});

test('AC5: going back to the page font removes the clerical face and leaves no trace of it', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await storeZhuyinLook(popup, LISHU);
  await popup.reload(); // the popup reads the stored look when it opens
  await enableB2(page, popup);
  expect(await lishuFaces(page)).toBe(1);
  await popup.getByLabel('Giữ font của trang').check();
  await expect.poll(() => lishuFaces(page)).toBe(0);
  await expect(page.locator(RUBY).first()).toBeAttached();
  expect(await page.locator(`span[${MARKER}][style]`).count()).toBe(0);
});

test('AC6: the font file is read only for clerical script, and only from the package', async ({ openTestPage, openPopup, requests, baseUrl }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const ttf = () => requests.filter((url) => url.includes('TW-MOE-Li'));
  await enableB2(page, popup);
  await popup.getByLabel('Trên đầu').check();
  await expect.poll(() => page.locator(`${RUBY} > rt[data-tone]`).count()).toBe(0);
  await expect(page.locator(RUBY).first()).toBeAttached();
  for (const label of ['B1 — Ruby pinyin', 'B3 — Ruby Hán Việt']) await chooseMethod(popup, label);
  await expect(page.locator(`ruby[${MARKER}="ruby-hanviet"]`).first()).toBeAttached();
  expect(ttf()).toEqual([]);

  await chooseMethod(popup, LABEL);
  await popup.getByLabel('Lệ thư').check();
  await expect.poll(() => lishuFaces(page)).toBe(1);
  expect(ttf().length).toBeGreaterThan(0);
  expect(ttf().every((url) => url.startsWith('chrome-extension://'))).toBe(true);
  expect(requests.filter((url) => !url.startsWith(baseUrl) && !url.startsWith('chrome-extension://') && !url.startsWith('data:'))).toEqual([]);
});

for (const policy of ['font-src', 'default-src']) {
  test(`AC9: strict CSP (${policy}): zhuyin at the side and clerical script both work, and Tắt is clean`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage(`/csp.html?policy=${policy}`);
    const popup = await openPopup();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
    const html = await page.evaluate(() => document.body.innerHTML);
    await storeZhuyinLook(popup, LISHU);
    await enableB2(page, popup);

    const cdp = await page.context().newCDPSession(page);
    const b = await boxesOf(page, cdp, '銀');
    expect(b.rt.left).toBeGreaterThanOrEqual(b.char.right - 0.5);
    expect(b.tone.left).toBeGreaterThanOrEqual(b.symbols.right - 0.5);
    expect((await usedFonts(cdp, RUBY)).join()).toMatch(/MOE-Li|教育部隸書/);
    expect(await page.locator(`span[${MARKER}]`).first().evaluate((el) => (el as HTMLElement).style.getPropertyValue('--phien-am-font'))).not.toBe('');
    expect(errors).toEqual([]);

    await chooseMethod(popup, 'Tắt');
    await expect.poll(() => lishuFaces(page)).toBe(0);
    await expect.poll(() => page.evaluate(() => document.body.innerHTML)).toBe(html);
  });
}

test('AC9: when the font URL is refused, the bytes are read in the content script', async ({ context, openTestPage, openPopup }) => {
  await context.route(/TW-MOE-Li\.ttf$/, (route) => (route.request().resourceType() === 'font' ? route.abort() : route.continue()));
  const page = await openTestPage();
  const popup = await openPopup();
  await storeZhuyinLook(popup, LISHU);
  await enableB2(page, popup);
  const cdp = await page.context().newCDPSession(page);
  expect((await usedFonts(cdp, RUBY)).join()).toMatch(/MOE-Li|教育部隸書/);
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => lishuFaces(page)).toBe(0);
});

// "Hold Alt" mode (#12) with B2's looks: everything it needs is loaded ahead, and nothing of it is on the page between presses.
for (const look of ZHUYIN_LOOKS) {
  test(`hold Alt, zhuyin ${look.position}, ${look.font} font: each press shows it, each release leaves the page as it was`, async ({ openTestPage, openPopup, requests }) => {
    const page = await openTestPage('/long.html');
    const popup = await openPopup();
    const html = await page.evaluate(() => document.body.innerHTML);
    const ttf = () => requests.filter((url) => url.includes('TW-MOE-Li')).length;
    await storeZhuyinLook(popup, look);
    await popup.getByLabel('Chỉ hiện khi giữ Alt').check();
    await chooseMethod(popup, LABEL);
    if (look.font === 'lishu') await expect.poll(ttf).toBe(1); // before any press
    await page.bringToFront();
    await page.waitForTimeout(600); // the core and the font finish loading
    expect(await lishuFaces(page)).toBe(0);

    for (let press = 0; press < 2; press++) {
      await page.keyboard.down('Alt');
      await expect.poll(() => page.locator(RUBY).count()).toBeGreaterThan(20);
      expect(await lishuFaces(page)).toBe(look.font === 'lishu' ? 1 : 0);
      expect(await page.locator(`${RUBY} > rt[data-tone]`).count() > 0).toBe(look.position === 'side');
      await page.keyboard.up('Alt');
      await expect.poll(() => page.evaluate(() => document.body.innerHTML)).toBe(html);
      await expect.poll(() => lishuFaces(page)).toBe(0);
    }
    expect(ttf()).toBe(look.font === 'lishu' ? 1 : 0); // the second press did not read the file again
  });
}

test('hold Alt: released while the clerical font is still loading, nothing is put on the page', async ({ context, openTestPage, openPopup }) => {
  let letGo = () => {};
  const gate = new Promise<void>((resolve) => (letGo = resolve));
  await context.route(/TW-MOE-Li\.ttf$/, async (route) => {
    await gate;
    await route.continue();
  });
  const page = await openTestPage();
  const popup = await openPopup();
  await storeZhuyinLook(popup, LISHU);
  await popup.getByLabel('Chỉ hiện khi giữ Alt').check();
  await chooseMethod(popup, LABEL);
  await page.bringToFront();
  await page.waitForTimeout(600);
  await page.keyboard.down('Alt');
  await page.waitForTimeout(400);
  await page.keyboard.up('Alt');
  letGo();
  await page.waitForTimeout(600);
  expect(await page.evaluate((marker) => document.querySelectorAll(`[${marker}]`).length, MARKER)).toBe(0);
  expect(await lishuFaces(page)).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);

  await page.keyboard.down('Alt'); // and the next press works
  await expect.poll(() => page.locator(RUBY).count()).toBeGreaterThan(20);
  await page.keyboard.up('Alt');
});

test('evidence: screenshots of the four looks and of the popup', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  for (const look of ZHUYIN_LOOKS) {
    await chooseMethod(popup, 'Tắt');
    await expect.poll(() => page.locator(RUBY).count()).toBe(0);
    await storeZhuyinLook(popup, look);
    await enableB2(page, popup);
    await page.screenshot({ path: `${EVIDENCE_DIR}/zhuyin-${look.position}-${look.font}.png`, fullPage: true });
  }
  await popup.reload();
  await popup.screenshot({ path: `${EVIDENCE_DIR}/popup-b2.png`, fullPage: true });
});
