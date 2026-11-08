/* Language (Arabic / English) for the whole app.
   Arabic is right-to-left: we set <html dir="rtl">, and the CSS uses logical
   properties (margin-inline-start, ...) so the layout flips by itself. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { ar } from "./ar";
import { en } from "./en";
import type { TKey } from "./en";
import { storage } from "../lib/storage";

export type Lang = "ar" | "en";
type Vars = Record<string, string | number | undefined>;

const DICTS = { ar, en };
const KEY = "sp.lang";

type I18n = {
  lang: Lang;
  dir: "rtl" | "ltr";
  setLang: (lang: Lang) => void;
  t: (key: TKey, vars?: Vars) => string;
  has: (key: string) => key is TKey;
};

const I18nContext = createContext<I18n | null>(null);

function initialLang(): Lang {
  const saved = storage.get(KEY);
  if (saved === "ar" || saved === "en") return saved;
  return "ar"; // SudaPay is made for Sudan: Arabic first
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const dir = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = useCallback((l: Lang) => {
    storage.set(KEY, l);
    setLangState(l);
  }, []);

  const t = useCallback(
    (key: TKey, vars?: Vars) => {
      let text: string = DICTS[lang][key] ?? en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v ?? ""));
      }
      return text;
    },
    [lang],
  );

  const has = useCallback((key: string): key is TKey => key in en, []);

  const value = useMemo(() => ({ lang, dir, setLang, t, has }), [lang, dir, setLang, t, has]) as I18n;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}
