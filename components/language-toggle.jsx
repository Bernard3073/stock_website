"use client";

import { useI18n } from "../lib/i18n";

/** Named in the language it switches to, so its reader can recognise it. */
export function LanguageToggle() {
  const { lang, setLang } = useI18n();
  const next = lang === "zh-TW" ? "en" : "zh-TW";
  const label = next === "en" ? "Switch to English" : "切換為繁體中文";
  return (
    <button
      type="button"
      className="language-toggle"
      lang={next}
      aria-label={label}
      title={label}
      onClick={() => setLang(next)}
    >
      {next === "en" ? "EN" : "中文"}
    </button>
  );
}
