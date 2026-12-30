export const LANG_COOKIE = "market-current-lang";

export function normalizeLang(value) {
  return value === "zh-TW" ? "zh-TW" : "en";
}
