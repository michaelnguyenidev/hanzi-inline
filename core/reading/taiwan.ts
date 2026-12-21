/**
 * The place for Taiwan-standard pronunciation fixes (a separate lookup step, merged after
 * the Mainland table so it wins). Empty for now: the standard is Mainland (issue #6).
 * Same shape as `MAINLAND_OVERRIDES`: simplified phrase -> pinyin with tone marks.
 */
export const TAIWAN_OVERRIDES: Record<string, string> = {};
