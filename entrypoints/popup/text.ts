// Every word of the popup, in Vietnamese and English. A string missing from one language, or an option or a font with
// no words, fails `pnpm compile`. Chrome's `i18n.getMessage` is not used here: it always follows Chrome's language, and
// the reader can choose the other. Chrome itself reads the name and the description from `public/_locales/`.
// The content script must never import this file, and `scripts/check-manifest.mjs` runs it with Node: type imports only.
import type { FontId } from '../../fonts/registry';
import type { HoldScope, MethodId, RubyReading, TooltipRow } from '../../utils/settings';

export type Lang = 'vi' | 'en';

export interface PopupText {
  name: string;
  methods: string;
  method: Record<MethodId, string>;
  fontOptions: string;
  rubyOptions: string;
  tooltipOptions: string;
  reading: string;
  rubyReading: Record<RubyReading, string>;
  rubyHanViet: string;
  tooltipRow: Record<TooltipRow, string>;
  font: string;
  pageFont: string;
  /**
   * A few words on what the letters of a font look like. A font's name is its own, in every language. Every font of the
   * list must have them; words left behind by a dropped font are allowed, so dropping one stays one change (#16 AC6).
   */
  fontKind: Record<FontId, string> & Record<string, string>;
  rubyNothing: string;
  when: string;
  holdAlt: string;
  holdScopeLabel: string;
  holdScope: Record<HoldScope, string>;
  zoom: string;
  zoomRefused: string;
  zoomUnreadable: string;
  language: string;
  followChrome: string;
}

/** Each language by its own name, whichever the popup is in. */
export const LANGUAGE_NAMES: Record<Lang, string> = { vi: 'Tiếng Việt', en: 'English' };

export const TEXT: Record<Lang, PopupText> = {
  vi: {
    name: 'Phiên âm Hán tự',
    methods: 'Phương pháp hiển thị',
    method: { off: 'Tắt', font: 'Đổi font', ruby: 'Ruby', tooltip: 'Tooltip' },
    fontOptions: 'Tùy chọn Đổi font',
    rubyOptions: 'Tùy chọn Ruby',
    tooltipOptions: 'Tùy chọn Tooltip',
    reading: 'Phiên âm',
    rubyReading: { 'zhuyin-side': 'Zhuyin bên phải', 'zhuyin-top': 'Zhuyin trên đầu', pinyin: 'Pinyin', none: 'Không' },
    rubyHanViet: 'Hán Việt (dưới chữ)',
    tooltipRow: { zhuyin: 'Zhuyin', pinyin: 'Pinyin', hanViet: 'Hán Việt' },
    font: 'Font',
    pageFont: 'Font của trang',
    fontKind: {
      lishu: 'lệ thư',
      'lxgw-wenkai-tc': 'khải thư, nét thanh',
      huninn: 'nét tròn, mềm',
      'noto-serif-tc': 'minh thể, có chân',
      'noto-sans-tc': 'hắc thể, không chân',
      'bpmf-huninn': 'nét tròn, mềm',
      'bpmf-zihi-kai': 'khải thư, như sách giáo khoa',
      'taiwan-pinyin-kai': 'khải thư, nét thanh',
    },
    rubyNothing: 'Chưa chọn gì để hiện: hãy chọn phiên âm, Hán Việt hoặc một font.',
    when: 'Khi nào hiện',
    holdAlt: 'Chỉ hiện khi giữ Alt',
    holdScopeLabel: 'Phạm vi khi giữ Alt',
    holdScope: { screen: 'Cả phần đang thấy trên màn hình', paragraph: 'Chỉ đoạn văn dưới con trỏ chuột' },
    zoom: 'Cỡ trang',
    zoomRefused: 'Trang này không đổi cỡ được.',
    zoomUnreadable: 'Không đọc được cỡ của trang này.',
    language: 'Ngôn ngữ',
    followChrome: 'Theo Chrome',
  },
  // The English approved in #25: change it only with a new approval.
  en: {
    name: 'Hanzi Inline',
    methods: 'Display method',
    method: { off: 'Off', font: 'Font swap', ruby: 'Ruby text', tooltip: 'Tooltip' },
    fontOptions: 'Font swap options',
    rubyOptions: 'Ruby text options',
    tooltipOptions: 'Tooltip options',
    reading: 'Reading',
    rubyReading: { 'zhuyin-side': 'Zhuyin on the right', 'zhuyin-top': 'Zhuyin above', pinyin: 'Pinyin', none: 'None' },
    rubyHanViet: 'Hán Việt (Sino-Vietnamese)',
    tooltipRow: { zhuyin: 'Zhuyin', pinyin: 'Pinyin', hanViet: 'Hán Việt (Sino-Vietnamese)' },
    font: 'Font',
    pageFont: 'Page font',
    fontKind: {
      lishu: 'clerical script',
      'lxgw-wenkai-tc': 'kai, fine strokes',
      huninn: 'soft, rounded',
      'noto-serif-tc': 'Ming, serif',
      'noto-sans-tc': 'Hei, sans serif',
      'bpmf-huninn': 'soft, rounded',
      'bpmf-zihi-kai': 'kai, textbook style',
      'taiwan-pinyin-kai': 'kai, fine strokes',
    },
    rubyNothing: 'Nothing to show yet. Choose a reading, Hán Việt or a font.',
    when: 'When to show',
    holdAlt: 'Only while holding Alt/Option',
    holdScopeLabel: 'Area shown while holding',
    holdScope: { screen: 'Everything on screen', paragraph: 'Paragraph under the pointer' },
    zoom: 'Page zoom',
    zoomRefused: "This page can't be zoomed.",
    zoomUnreadable: "Can't read this page's zoom level.",
    language: 'Language',
    followChrome: 'Follow Chrome',
  },
};
