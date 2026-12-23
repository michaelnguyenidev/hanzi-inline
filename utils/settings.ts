import { browser } from 'wxt/browser';

// Thêm id mới vào đây mỗi khi có phương pháp mới.
export const METHOD_OPTIONS = [
  { id: 'off', label: 'Tắt' },
  { id: 'font', label: 'Đổi font' },
  { id: 'ruby', label: 'Ruby' },
  { id: 'tooltip', label: 'Tooltip' },
] as const;

export type MethodId = (typeof METHOD_OPTIONS)[number]['id'];

// What Ruby draws: a reading, Hán Việt below the character (a switch of its own), and the font of the characters.
export const RUBY_READING_OPTIONS = [
  { id: 'zhuyin-side', label: 'Zhuyin bên phải' },
  { id: 'zhuyin-top', label: 'Zhuyin trên đầu' },
  { id: 'pinyin', label: 'Pinyin' },
  { id: 'none', label: 'Không' },
] as const;

export const RUBY_FONT_OPTIONS = [
  { id: 'page', label: 'Font của trang' },
  { id: 'lishu', label: 'Lệ thư' },
] as const;

export type RubyReading = (typeof RUBY_READING_OPTIONS)[number]['id'];
export type RubyFont = (typeof RUBY_FONT_OPTIONS)[number]['id'];

export interface RubySettings {
  reading: RubyReading;
  hanViet: boolean;
  font: RubyFont;
}

/** False when Ruby has nothing to show: no reading, no Hán Việt, and the page's own font. */
export const rubyShowsSomething = ({ reading, hanViet, font }: RubySettings) => reading !== 'none' || hanViet || font !== 'page';

// The rows of the Tooltip box. At least one is always on.
export const TOOLTIP_ROW_OPTIONS = [
  { id: 'zhuyin', label: 'Zhuyin' },
  { id: 'pinyin', label: 'Pinyin' },
  { id: 'hanViet', label: 'Hán Việt' },
] as const;

export type TooltipRow = (typeof TOOLTIP_ROW_OPTIONS)[number]['id'];
export type TooltipSettings = Record<TooltipRow, boolean>;

// "Hold Alt" mode: how much of the page shows readings while Alt is held (Tooltip ignores it).
export const HOLD_SCOPE_OPTIONS = [
  { id: 'screen', label: 'Cả phần đang thấy trên màn hình' },
  { id: 'paragraph', label: 'Chỉ đoạn văn dưới con trỏ chuột' },
] as const;

export type HoldScope = (typeof HOLD_SCOPE_OPTIONS)[number]['id'];

export interface Settings {
  method: MethodId;
  // Each method keeps its own options while another one is chosen.
  ruby: RubySettings;
  tooltip: TooltipSettings;
  /** The method shows only while Alt is held. */
  holdAlt: boolean;
  holdScope: HoldScope;
}

export const DEFAULT_SETTINGS: Settings = {
  method: 'off',
  ruby: { reading: 'zhuyin-side', hanViet: false, font: 'page' },
  tooltip: { pinyin: true, zhuyin: true, hanViet: true },
  holdAlt: false,
  holdScope: 'screen',
};

export const STORAGE_KEY = 'settings';

type Stored = Record<string, unknown>;
const asObject = (value: unknown): Stored => (typeof value === 'object' && value !== null ? (value as Stored) : {});

// The stored value when it is one of the options, else the default.
function pick<T extends string>(options: readonly { id: T }[], value: unknown, fallback: T): T {
  return options.find((o) => o.id === value)?.id ?? fallback;
}

// Settings stored before #15 had three ruby methods and no `ruby` group: `ruby-zhuyin` with its own position and font,
// `ruby-pinyin` and `ruby-hanviet` with neither. Those two become Ruby in the page's font, so the page looks the same.
function migrate(old: Stored): Stored {
  const zhuyin = { reading: old.zhuyinPosition === 'top' ? 'zhuyin-top' : 'zhuyin-side', hanViet: false, font: old.zhuyinFont };
  const kept = { holdAlt: old.holdAlt, holdScope: old.holdScope };
  switch (old.method) {
    case 'ruby-zhuyin':
      return { ...kept, method: 'ruby', ruby: zhuyin };
    case 'ruby-pinyin':
      return { ...kept, method: 'ruby', ruby: { reading: 'pinyin', hanViet: false, font: 'page' } };
    case 'ruby-hanviet':
      return { ...kept, method: 'ruby', ruby: { reading: 'none', hanViet: true, font: 'page' } };
    default: // another method, or one that is gone (read as off): the zhuyin choices are kept for when Ruby is chosen
      return { ...kept, method: old.method, ruby: zhuyin };
  }
}

// Whatever is stored, as complete settings: old data is converted, and anything missing or unknown is the default.
export function normalize(raw: unknown): Settings {
  const found = asObject(raw);
  const stored = 'ruby' in found ? found : migrate(found);
  const ruby = asObject(stored.ruby);
  const rows = asObject(stored.tooltip);
  const tooltip: TooltipSettings = { pinyin: rows.pinyin !== false, zhuyin: rows.zhuyin !== false, hanViet: rows.hanViet !== false };
  const anyRow = TOOLTIP_ROW_OPTIONS.some(({ id }) => tooltip[id]);
  return {
    method: pick(METHOD_OPTIONS, stored.method, DEFAULT_SETTINGS.method),
    ruby: {
      reading: pick(RUBY_READING_OPTIONS, ruby.reading, DEFAULT_SETTINGS.ruby.reading),
      hanViet: ruby.hanViet === true,
      font: pick(RUBY_FONT_OPTIONS, ruby.font, DEFAULT_SETTINGS.ruby.font),
    },
    tooltip: anyRow ? tooltip : { ...DEFAULT_SETTINGS.tooltip }, // a box with no row would show nothing
    holdAlt: stored.holdAlt === true,
    holdScope: pick(HOLD_SCOPE_OPTIONS, stored.holdScope, DEFAULT_SETTINGS.holdScope),
  };
}

export async function loadSettings(): Promise<Settings> {
  const result = await browser.storage.local.get(STORAGE_KEY);
  return normalize(result[STORAGE_KEY]);
}

/** Some settings to change; inside a method's group, only the options named are changed. */
export type SettingsPatch = Partial<Omit<Settings, 'ruby' | 'tooltip'>> & { ruby?: Partial<RubySettings>; tooltip?: Partial<TooltipSettings> };

export function mergeSettings(current: Settings, patch: SettingsPatch): Settings {
  return { ...current, ...patch, ruby: { ...current.ruby, ...patch.ruby }, tooltip: { ...current.tooltip, ...patch.tooltip } };
}

// Known limit: read-then-write, so two writers in the same instant can lose one change.
// The first save after an update is also what writes converted old data back.
export async function saveSettings(patch: SettingsPatch): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEY]: mergeSettings(await loadSettings(), patch) });
}

export function onSettingsChanged(callback: (settings: Settings) => void): void {
  browser.storage.onChanged.addListener((changes, area) => {
    const change = changes[STORAGE_KEY];
    if (area === 'local' && change) {
      callback(normalize(change.newValue));
    }
  });
}
