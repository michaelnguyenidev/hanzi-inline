import { MARKER_ATTR, type Renderer } from '../core/renderer';
import { loadReading, warmReading, type Lookup, type ReadingApi } from '../core/reading-loader';
import { caretAt } from '../core/scope';
import { throttle } from '../core/throttle';
import { wordAround } from '../core/word';
import { DEFAULT_SETTINGS, type TooltipRow, type TooltipSettings } from '../utils/settings';

// Method Tooltip: hover a Han character and a small box shows its word with pinyin, zhuyin and Hán Việt.
// The page's text is never touched. The only thing added is ONE host element (marked) whose content lives in a
// Shadow DOM, so page CSS cannot break the box and the box CSS cannot leak. The box has a row for each reading chosen in
// `settings.tooltip`.

const DWELL_MS = 150; // pointer must rest on a character this long before the box appears
const THROTTLE_MS = 50; // mousemove is looked at most once per this
// Same families the font method keeps out of its forced font: no tooltip where the user types or reads code.
const SKIP_ROOTS = 'input, textarea, [contenteditable], pre, code';
const HAN = /\p{Script=Han}/u;

const CSS = `
.box { position: absolute; display: none; box-sizing: border-box; width: max-content; max-width: 320px; padding: 8px 12px;
  background: #1f2937; color: #f9fafb; border-radius: 6px; box-shadow: 0 4px 14px rgba(0,0,0,.35);
  font: 13px/1.45 system-ui, "Noto Sans", "Noto Sans CJK TC", "PingFang TC", sans-serif; text-align: left; white-space: normal; }
.box.on { display: block; }
.word { font-size: 20px; line-height: 1.3; margin-bottom: 2px; }
.row { display: flex; gap: 8px; }
.label { flex: none; width: 62px; white-space: nowrap; color: #9ca3af; }
.value { min-width: 0; overflow-wrap: anywhere; }
`;

// The rows of the box, from top to bottom.
const ROWS: readonly { id: TooltipRow; label: string }[] = [
  { id: 'pinyin', label: 'Pinyin' },
  { id: 'zhuyin', label: 'Zhuyin' },
  { id: 'hanViet', label: 'Hán Việt' },
];

interface Target {
  node: Text;
  index: number; // UTF-16 offset of the character in node.data
}

const sameTarget = (a: Target | null, b: Target | null) => a !== null && b !== null && a.node === b.node && a.index === b.index;

// The caret sits BETWEEN characters, so the one under the pointer is the one after it or the one before it:
// the one whose box really contains the point wins (so empty space at the end of a line is not a hit).
function targetAt(x: number, y: number): Target | null {
  const caret = caretAt(x, y);
  if (!caret || caret.node.nodeType !== Node.TEXT_NODE) return null;
  const node = caret.node as Text;
  const el = node.parentElement;
  if (!el || el.closest(SKIP_ROOTS) || el.isContentEditable) return null;

  const range = document.createRange();
  for (const at of [caret.offset, caret.offset - 1]) {
    if (at < 0 || at >= node.data.length) continue;
    let start = at;
    const code = node.data.charCodeAt(start);
    if (code >= 0xdc00 && code <= 0xdfff && start > 0) start--; // pointing at the second half of a surrogate pair
    const ch = String.fromCodePoint(node.data.codePointAt(start)!);
    if (!HAN.test(ch)) continue;
    range.setStart(node, start);
    range.setEnd(node, start + ch.length);
    for (const r of range.getClientRects()) {
      if (x >= r.left - 0.5 && x <= r.right + 0.5 && y >= r.top - 0.5 && y <= r.bottom + 0.5) return { node, index: start };
    }
  }
  return null;
}

function describeWord(target: Target, lookup: Lookup): { word: string } & Record<TooltipRow, string> {
  const w = wordAround(target.node.data, target.index);
  const word = w.window.slice(w.start, w.end);
  // Read the whole window, not the word alone, so a polyphone still sees its neighbours.
  const readings = lookup(w.window);
  const from = Array.from(w.window.slice(0, w.start)).length;
  const han = readings.slice(from, from + Array.from(word).length).filter((r) => r.isHan);
  return {
    word,
    pinyin: han.map((r) => r.pinyin ?? '?').join(' '),
    zhuyin: han.map((r) => r.zhuyin ?? '?').join(' '),
    hanViet: han.map((r) => (r.hanViet.length ? r.hanViet.join('/') : '?')).join(' '),
  };
}

function row(label: string, value: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'row';
  const l = document.createElement('span');
  l.className = 'label';
  l.textContent = label;
  const v = document.createElement('span');
  v.className = 'value';
  v.textContent = value;
  el.append(l, v);
  return el;
}

export function createTooltip(load: () => Promise<ReadingApi> = loadReading): Renderer {
  let lookup: Lookup | null = null; // set by enable() once the reading core is loaded
  let shown: TooltipSettings = DEFAULT_SETTINGS.tooltip; // the rows to show, set by enable()
  let host: HTMLElement | null = null;
  let box: HTMLElement | null = null;
  let removeListeners: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let current: Target | null = null; // the character the pointer rests on (box shown or about to be)
  let dismissed: Target | null = null; // Esc was pressed on this one: stay hidden until the pointer leaves it
  let point = { x: 0, y: 0 };

  function hide() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    box?.classList.remove('on');
  }

  function show(target: Target) {
    if (!box || !target.node.isConnected || target.index >= target.node.data.length) return;
    if (!lookup) return;
    const info = describeWord(target, lookup);
    const content = document.createElement('div');
    const word = document.createElement('div');
    word.className = 'word';
    word.textContent = info.word;
    content.append(word, ...ROWS.filter(({ id }) => shown[id]).map(({ id, label }) => row(label, info[id])));
    box.replaceChildren(...content.childNodes);

    // Measure while shown, then place near the pointer, flipped above it or pulled left when it would leave the viewport.
    box.classList.add('on');
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const left = Math.max(4, Math.min(point.x + 12, vw - w - 4));
    const below = point.y + 18;
    const top = below + h > vh - 4 ? Math.max(4, point.y - h - 12) : below;
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  }

  function probe() {
    const target = targetAt(point.x, point.y);
    if (!target) {
      current = null;
      dismissed = null;
      hide();
      return;
    }
    if (sameTarget(target, current)) return;
    current = target;
    hide();
    if (sameTarget(target, dismissed)) return;
    dismissed = null;
    timer = setTimeout(() => {
      timer = null;
      if (sameTarget(current, target)) show(target);
    }, DWELL_MS);
  }

  const probeLimited = throttle(probe, THROTTLE_MS);

  return {
    id: 'tooltip',
    prepare: () => warmReading(load),
    async enable(settings, hold) {
      shown = settings.tooltip;
      // Load the core before touching the page: a failed load leaves nothing behind.
      lookup = (await load()).lookup;
      if (hold?.signal.aborted) return; // Alt was released during the load
      host = document.createElement('div');
      host.setAttribute(MARKER_ATTR, 'tooltip');
      // CSSOM calls, not a style attribute string: a page CSP without 'unsafe-inline' does not block them.
      // `all: initial !important` inline beats any page rule, even an !important one.
      const s = host.style;
      s.setProperty('all', 'initial', 'important');
      for (const [k, v] of Object.entries({ position: 'fixed', left: '0', top: '0', width: '0', height: '0', 'z-index': '2147483647', 'pointer-events': 'none', display: 'block' })) {
        s.setProperty(k, v, 'important');
      }
      const shadow = host.attachShadow({ mode: 'open' });
      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS);
        shadow.adoptedStyleSheets = [sheet];
      } catch {
        const style = document.createElement('style');
        style.textContent = CSS;
        shadow.append(style);
      }
      box = document.createElement('div');
      box.className = 'box';
      shadow.append(box);
      // On <html>, not <body>: the page's body stays exactly as it was.
      document.documentElement.append(host);

      const onMove = (e: MouseEvent) => {
        point = { x: e.clientX, y: e.clientY };
        probeLimited();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        dismissed = current;
        hide();
      };
      const onScroll = () => {
        current = null; // the text moved under the pointer: look again at the next move
        hide();
      };
      const onLeave = (e: MouseEvent) => {
        if (e.relatedTarget !== null) return; // moving between elements, not leaving the window
        probeLimited.cancel();
        current = null;
        hide();
      };
      const opts = { capture: true, passive: true } as const;
      document.addEventListener('mousemove', onMove, opts);
      document.addEventListener('mouseout', onLeave, opts);
      document.addEventListener('keydown', onKey, opts);
      window.addEventListener('scroll', onScroll, opts);
      removeListeners = () => {
        document.removeEventListener('mousemove', onMove, opts);
        document.removeEventListener('mouseout', onLeave, opts);
        document.removeEventListener('keydown', onKey, opts);
        window.removeEventListener('scroll', onScroll, opts);
      };

      // Alt is held: that was the wait. Show the word already under the pointer without another one.
      const at = hold?.pointer();
      const target = at ? targetAt(at.x, at.y) : null;
      if (at && target) {
        point = at;
        current = target;
        show(target);
      }
    },
    disable() {
      removeListeners?.();
      removeListeners = null;
      probeLimited.cancel();
      hide();
      current = null;
      dismissed = null;
      host?.remove();
      host = null;
      box = null;
    },
  };
}

export const tooltip = createTooltip();
