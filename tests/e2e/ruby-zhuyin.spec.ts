import type { CDPSession, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import type { RubySettings } from '../../utils/settings';
import { chooseMethod, chooseRubyFont, COMBINATIONS, expect, lishuFaces, MARKER, nameOf, storeSettings, test, usedFonts } from './fixtures';

// How Ruby looks: zhuyin at the side or on top, clerical script (隸書), and where lines break. Test names carry the AC
// numbers of #13, or of #15 where they say so. What each combination of options draws, and copy and restore, is in ruby.spec.ts.

const RUBY = `ruby[${MARKER}="ruby"]`;
const EVIDENCE_DIR = 'evidence';
const LOOKS: RubySettings[] = COMBINATIONS.filter(({ reading, hanViet }) => reading.startsWith('zhuyin') && !hanViet);
const SIDE: RubySettings = { reading: 'zhuyin-side', hanViet: false, font: 'page' };
const LISHU: RubySettings = { ...SIDE, font: 'lishu' };

// Replaces the page's body with paragraphs of our own, before Ruby is on.
const setParagraphs = (page: Page, paragraphs: string[], css = '') =>
  page.evaluate(
    ({ paragraphs, css }) => {
      document.body.replaceChildren(...paragraphs.map((text) => Object.assign(document.createElement('p'), { textContent: text })));
      document.body.style.cssText = css;
    },
    { paragraphs, css },
  );

async function enableRuby(page: Page, popup: Page, ruby?: RubySettings) {
  if (ruby) await storeSettings(popup, { ruby });
  await chooseMethod(popup, 'Ruby');
  await expect(page.locator(RUBY).first()).toBeAttached();
  await page.bringToFront();
}

interface Box { left: number; right: number; top: number; bottom: number }
interface Drawn { char: Box; rt: Box; symbols: Box; tone: Box }

// The boxes of a character and of what is drawn for it. Only the debugger can see where a ::before or ::after is.
async function boxesOf(page: Page, cdp: CDPSession, char: string): Promise<Drawn> {
  const rt = page.locator(RUBY, { hasText: char }).first().locator('> rt');
  const { char: charBox, rt: rtBox } = await rt.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(document.createTreeWalker(el.parentElement!, NodeFilter.SHOW_TEXT).nextNode()!);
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

for (const look of LOOKS) {
  test(`AC2: 銀, 說, 著, 是 with ${nameOf(look)}`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage();
    const popup = await openPopup();
    // The page's own indent and letter spacing must not move the zhuyin.
    await setParagraphs(page, ['銀行說：我看著他是誰。'], 'font-size: 40px; text-indent: 2em; letter-spacing: 4px');
    await enableRuby(page, popup, look);
    const cdp = await page.context().newCDPSession(page);

    if (look.reading === 'zhuyin-top') {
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

// Everything Ruby can draw, at many widths. 床窗莊狀 and 長說 have the widest Hán Việt.
const LINES = '銀行的行長說：「這件事得好好想想，我們得到的結果還不夠。」他還是很快樂；一直為人民服務！床窗莊狀，長說好嗎？對、好。';
for (const ruby of COMBINATIONS.filter(({ reading, hanViet }) => reading !== 'none' || hanViet)) {
  for (const size of ruby.reading === 'zhuyin-side' ? [14, 20] : [20]) {
    test(`AC2, #15 AC9: [${nameOf(ruby)}] at any width, ${size} px: no overflow, no line starts with punctuation, no character parts from its zhuyin, no Hán Việt touches the next`, async ({ openTestPage, openPopup }) => {
      const page = await openTestPage();
      const popup = await openPopup();
      await setParagraphs(page, [LINES], `font-size: ${size}px; text-indent: 2em`);
      await enableRuby(page, popup, ruby);
      const { bad, seen } = await page.evaluate((selector) => {
        const p = document.querySelector('p')!;
        const bad: string[] = [];
        const seen = { lines: new Set<number>(), sideBySide: 0, zhuyin: 0 };
        const range = document.createRange();
        const annotated = [...p.querySelectorAll(selector)].map((el) => ({
          text: document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!,
          zhuyin: el.querySelector(':scope > rt[data-tone]'),
          hanViet: el.querySelector('rt[data-hv]'),
        }));
        for (let width = 120; width <= 640; width += 8) {
          p.style.width = `${width}px`;
          const box = p.getBoundingClientRect();
          seen.lines.add(box.height);
          if (p.scrollWidth > width) bad.push(`${width}: overflow to ${p.scrollWidth}`);
          let before: { right: number; top: number } | null = null;
          for (const { text, zhuyin, hanViet } of annotated) {
            range.selectNodeContents(text);
            const char = range.getBoundingClientRect();
            if (zhuyin) {
              const rt = zhuyin.getBoundingClientRect();
              seen.zhuyin++;
              if (rt.left < char.right - 0.5 || rt.top >= char.bottom) bad.push(`${width}: ${text.nodeValue} parted`);
            }
            if (!hanViet) continue;
            // The syllable itself: the box without the room kept free on its two sides.
            const rt = hanViet.getBoundingClientRect();
            const { paddingLeft, paddingRight } = getComputedStyle(hanViet);
            const left = rt.left + parseFloat(paddingLeft);
            if (before && Math.abs(before.top - rt.top) < 2) {
              seen.sideBySide++;
              if (left < before.right + 0.5) bad.push(`${width}: Hán Việt of ${text.nodeValue} touches the one before`);
            }
            before = { right: rt.right - parseFloat(paddingRight), top: rt.top };
          }
          const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            for (let i = 0; i < n.nodeValue!.length; i++) {
              if (!'，。：；！？、」'.includes(n.nodeValue![i]!)) continue;
              range.setStart(n, i);
              range.setEnd(n, i + 1);
              if (range.getBoundingClientRect().left <= box.left + 1) bad.push(`${width}: line starts with ${n.nodeValue![i]}`);
            }
          }
        }
        return { bad, seen: { ...seen, lines: seen.lines.size } };
      }, RUBY);
      expect(bad).toEqual([]);
      expect(seen.lines).toBeGreaterThan(4); // the text really wrapped in different ways
      expect(seen.zhuyin > 0).toBe(ruby.reading === 'zhuyin-side');
      expect(seen.sideBySide > 0).toBe(ruby.hanViet);
    });
  }
}

test('AC3: clerical script draws the annotated characters it has; other characters, Latin, zhuyin and the rest of the page keep the page font', async ({ openTestPage, openPopup }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  await setParagraphs(page, ['銀', '这', 'TV ABC', '是 TV'], 'font-family: monospace');
  const cdp = await page.context().newCDPSession(page);
  const pageFont = { han: await usedFonts(cdp, 'p:nth-of-type(1)'), simplified: await usedFonts(cdp, 'p:nth-of-type(2)'), latin: await usedFonts(cdp, 'p:nth-of-type(3)') };

  await enableRuby(page, popup, LISHU);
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
  await storeSettings(popup, { ruby: LISHU });
  await popup.reload(); // the popup reads the stored options when it opens
  await enableRuby(page, popup);
  expect(await lishuFaces(page)).toBe(1);
  await chooseRubyFont(popup, 'page');
  await expect.poll(() => lishuFaces(page)).toBe(0);
  await expect(page.locator(RUBY).first()).toBeAttached();
  expect(await page.locator(`span[${MARKER}][style]`).count()).toBe(0);
});

test('AC6: the font file is read only for clerical script, and only from the package', async ({ openTestPage, openPopup, requests, baseUrl }) => {
  const page = await openTestPage();
  const popup = await openPopup();
  const ttf = () => requests.filter((url) => url.includes('TW-MOE-Li'));
  await enableRuby(page, popup);
  await popup.getByLabel('Zhuyin trên đầu').check();
  await expect.poll(() => page.locator(`${RUBY} > rt[data-tone]`).count()).toBe(0);
  await expect(page.locator(RUBY).first()).toBeAttached();
  const reading = popup.locator('#ruby-reading'); // the names of the fonts have these words too
  await reading.getByLabel('Pinyin').check();
  await popup.getByLabel('Hán Việt (dưới chữ)').check();
  await reading.getByLabel('Không').check();
  await expect.poll(() => page.locator(`${RUBY} > rt[data-hv]`).count()).toBeGreaterThan(40);
  expect(ttf()).toEqual([]);

  await chooseRubyFont(popup, 'lishu');
  await expect.poll(() => lishuFaces(page)).toBe(1);
  expect(ttf().length).toBeGreaterThan(0);
  expect(ttf().every((url) => url.startsWith('chrome-extension://'))).toBe(true);
  expect(requests.filter((url) => !url.startsWith(baseUrl) && !url.startsWith('chrome-extension://') && !url.startsWith('data:'))).toEqual([]);
});

for (const policy of ['font-src', 'default-src']) {
  test(`AC9: strict CSP (${policy}): zhuyin at the side, Hán Việt below and clerical script all work, and Tắt is clean`, async ({ openTestPage, openPopup }) => {
    const page = await openTestPage(`/csp.html?policy=${policy}`);
    const popup = await openPopup();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
    const html = await page.evaluate(() => document.body.innerHTML);
    await enableRuby(page, popup, { ...LISHU, hanViet: true });

    const cdp = await page.context().newCDPSession(page);
    const b = await boxesOf(page, cdp, '銀');
    expect(b.rt.left).toBeGreaterThanOrEqual(b.char.right - 0.5);
    expect(b.tone.left).toBeGreaterThanOrEqual(b.symbols.right - 0.5);
    expect(await page.locator(RUBY, { hasText: '銀' }).first().locator('rt[data-hv]').evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"ngân"');
    expect((await usedFonts(cdp, `ruby[${MARKER}="ruby-hv"]`)).join()).toMatch(/MOE-Li|教育部隸書/);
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
  await enableRuby(page, popup, LISHU);
  const cdp = await page.context().newCDPSession(page);
  expect((await usedFonts(cdp, RUBY)).join()).toMatch(/MOE-Li|教育部隸書/);
  await chooseMethod(popup, 'Tắt');
  await expect.poll(() => lishuFaces(page)).toBe(0);
});

// "Hold Alt" mode (#12) with Ruby's looks: everything it needs is loaded ahead, and nothing of it is on the page between presses.
for (const look of LOOKS) {
  test(`hold Alt, ${nameOf(look)}: each press shows it, each release leaves the page as it was`, async ({ openTestPage, openPopup, requests }) => {
    const page = await openTestPage('/long.html');
    const popup = await openPopup();
    const html = await page.evaluate(() => document.body.innerHTML);
    const ttf = () => requests.filter((url) => url.includes('TW-MOE-Li')).length;
    await storeSettings(popup, { ruby: look });
    await popup.getByLabel('Chỉ hiện khi giữ Alt').check();
    await chooseMethod(popup, 'Ruby');
    if (look.font === 'lishu') await expect.poll(ttf).toBe(1); // before any press
    await page.bringToFront();
    await page.waitForTimeout(600); // the core and the font finish loading
    expect(await lishuFaces(page)).toBe(0);

    for (let press = 0; press < 2; press++) {
      await page.keyboard.down('Alt');
      await expect.poll(() => page.locator(RUBY).count()).toBeGreaterThan(20);
      expect(await lishuFaces(page)).toBe(look.font === 'lishu' ? 1 : 0);
      expect(await page.locator(`${RUBY} > rt[data-tone]`).count() > 0).toBe(look.reading === 'zhuyin-side');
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
  await storeSettings(popup, { ruby: LISHU });
  await popup.getByLabel('Chỉ hiện khi giữ Alt').check();
  await chooseMethod(popup, 'Ruby');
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

test('evidence: screenshots of every combination that draws something', async ({ openTestPage, openPopup }) => {
  test.setTimeout(90_000); // fifteen of them
  const page = await openTestPage();
  const popup = await openPopup();
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  for (const ruby of COMBINATIONS.filter((c) => c.reading !== 'none' || c.hanViet || c.font !== 'page')) {
    await chooseMethod(popup, 'Tắt');
    await expect.poll(() => page.locator(`[${MARKER}]`).count()).toBe(0);
    await storeSettings(popup, { ruby });
    await chooseMethod(popup, 'Ruby');
    await expect.poll(() => page.locator(`body [${MARKER}]`).count()).toBeGreaterThan(3);
    await page.bringToFront();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${EVIDENCE_DIR}/ruby-${ruby.reading}${ruby.hanViet ? '-hanviet' : ''}-${ruby.font}.png`, fullPage: true });
  }
});
