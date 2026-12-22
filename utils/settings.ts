import { browser } from 'wxt/browser';

// Thêm id mới vào đây mỗi khi có phương pháp mới.
export const METHOD_OPTIONS = [
  { id: 'off', label: 'Tắt' },
  { id: 'font', label: 'A — Đổi font (chỉ zhuyin)' },
  { id: 'ruby-pinyin', label: 'B1 — Ruby pinyin (chỉ pinyin)' },
  { id: 'ruby-zhuyin', label: 'B2 — Ruby zhuyin (chỉ zhuyin)' },
  { id: 'ruby-hanviet', label: 'B3 — Ruby Hán Việt (chỉ Hán Việt)' },
  { id: 'tooltip', label: 'D — Tooltip khi rê chuột' },
  { id: 'dummy-a', label: 'Dummy A (viền xanh)' },
  { id: 'dummy-b', label: 'Dummy B (viền đỏ)' },
] as const;

export type MethodId = (typeof METHOD_OPTIONS)[number]['id'];

// How B2 (`ruby-zhuyin`) draws: where the zhuyin goes, and the font of the characters it annotates.
export const ZHUYIN_POSITION_OPTIONS = [
  { id: 'side', label: 'Bên phải' },
  { id: 'top', label: 'Trên đầu' },
] as const;

export const ZHUYIN_FONT_OPTIONS = [
  { id: 'page', label: 'Giữ font của trang' },
  { id: 'lishu', label: 'Lệ thư' },
] as const;

export type ZhuyinPosition = (typeof ZHUYIN_POSITION_OPTIONS)[number]['id'];
export type ZhuyinFont = (typeof ZHUYIN_FONT_OPTIONS)[number]['id'];

export interface Settings {
  method: MethodId;
  showPinyin: boolean;
  showZhuyin: boolean;
  showHanViet: boolean;
  zhuyinPosition: ZhuyinPosition;
  zhuyinFont: ZhuyinFont;
}

export const DEFAULT_SETTINGS: Settings = {
  method: 'off',
  showPinyin: true,
  showZhuyin: false,
  showHanViet: false,
  zhuyinPosition: 'side',
  zhuyinFont: 'page',
};

export const STORAGE_KEY = 'settings';

// Merge stored data with the defaults; drop method ids that no longer exist and unknown B2 options.
export function normalize(raw: unknown): Settings {
  const stored = typeof raw === 'object' && raw !== null ? (raw as Partial<Settings>) : {};
  const merged: Settings = { ...DEFAULT_SETTINGS, ...stored };
  if (!METHOD_OPTIONS.some((m) => m.id === merged.method)) merged.method = 'off';
  if (!ZHUYIN_POSITION_OPTIONS.some((o) => o.id === merged.zhuyinPosition)) merged.zhuyinPosition = DEFAULT_SETTINGS.zhuyinPosition;
  if (!ZHUYIN_FONT_OPTIONS.some((o) => o.id === merged.zhuyinFont)) merged.zhuyinFont = DEFAULT_SETTINGS.zhuyinFont;
  return merged;
}

export async function loadSettings(): Promise<Settings> {
  const result = await browser.storage.local.get(STORAGE_KEY);
  return normalize(result[STORAGE_KEY]);
}

// Known limit: read-then-write, so two writers in the same instant can lose one change.
export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const current = await loadSettings();
  await browser.storage.local.set({ [STORAGE_KEY]: { ...current, ...patch } });
}

export function onSettingsChanged(callback: (settings: Settings) => void): void {
  browser.storage.onChanged.addListener((changes, area) => {
    const change = changes[STORAGE_KEY];
    if (area === 'local' && change) {
      callback(normalize(change.newValue));
    }
  });
}
