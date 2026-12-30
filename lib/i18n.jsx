import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ZH_TW } from "./zh-tw";
import { LANG_COOKIE, normalizeLang } from "./lang";

const fill = (text, vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? String(vars[name]) : whole)) : text;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "Revenue grew {v} from a year ago." as a pattern that finds v in a finished sentence.
const PATTERNS = Object.entries(ZH_TW)
  .filter(([key]) => /\{\w+\}/.test(key))
  .map(([key, value]) => {
    const names = [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const source = key.split(/\{\w+\}/).map(escapeRegex).join("(.+?)");
    return { names, regex: new RegExp(`^${source}$`), value };
  });

/** Translate UI text. Text without a translation comes back unchanged. */
export function translate(lang, text, vars) {
  if (lang !== "zh-TW" || typeof text !== "string") return fill(String(text ?? ""), vars);
  if (Object.hasOwn(ZH_TW, text)) return fill(ZH_TW[text], vars);
  if (vars) return fill(text, vars);
  for (const { names, regex, value } of PATTERNS) {
    const match = text.match(regex);
    if (match) {
      return fill(value, Object.fromEntries(names.map((name, i) => [name, translate(lang, match[i + 1])])));
    }
  }
  // "15.2x" on its own or captured from a sentence.
  return text.replace(/^(\d[\d,.]*)x$/, "$1 倍");
}

const LanguageContext = createContext(null);

export function LanguageProvider({ initialLang, children }) {
  const [lang, setLangState] = useState(normalizeLang(initialLang));

  // A page without server data (404) starts in English; follow the next page that has it.
  useEffect(() => {
    if (initialLang) setLangState(normalizeLang(initialLang));
  }, [initialLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next) => {
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setLangState(next);
  }, []);

  const value = useMemo(
    () => ({
      lang,
      locale: lang === "zh-TW" ? "zh-TW" : "en-US",
      setLang,
      t: (text, vars) => translate(lang, text, vars)
    }),
    [lang, setLang]
  );
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n() {
  return useContext(LanguageContext);
}
