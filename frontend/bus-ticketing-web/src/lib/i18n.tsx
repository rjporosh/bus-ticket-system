"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { bn, en, type Messages } from "./messages";

export type Lang = "en" | "bn";
const dictionaries: Record<Lang, Messages> = { en, bn };

type Leaf<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaf<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaf<Messages>;

function lookup(dict: Messages, key: string): string | undefined {
  return key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict) as string | undefined;
}

interface I18n { lang: Lang; setLang: (l: Lang) => void; t: (key: MessageKey, vars?: Record<string, string | number>) => string; num: (n: number) => string; money: (n: number) => string }
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("bt.lang") as Lang | null;
      const wanted = saved ?? (navigator.language.toLowerCase().startsWith("bn") ? "bn" : "en");
      setLangState(wanted === "bn" ? "bn" : "en");
    } catch { /* default to English */ }
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setLang = useCallback((l: Lang) => { setLangState(l); try { localStorage.setItem("bt.lang", l); } catch { /* ignore */ } }, []);

  const value = useMemo<I18n>(() => {
    const locale = lang === "bn" ? "bn-BD" : "en-BD";
    return {
      lang, setLang,
      // Falls back to English so a missing translation never shows a raw key.
      t: (key, vars) => {
        const raw = lookup(dictionaries[lang], key) ?? lookup(en, key) ?? key;
        return raw.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? `{${k}}`));
      },
      num: (n) => new Intl.NumberFormat(locale).format(n),
      money: (n) => `৳${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n)}`,
    };
  }, [lang, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n must be used inside <I18nProvider>");
  return v;
}
