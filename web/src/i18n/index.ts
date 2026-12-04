// UI translation layer.
//
// The English source text is the key: t("System logs") looks the string up in the active
// locale's dictionary and falls back to the key itself, so a missing entry shows English
// instead of breaking. Placeholders use {name}: t("{count} lines", { count: 3 }).
//
// The locale is read once when this module loads and never changes while a page is open;
// setLocale() stores the choice and reloads. That keeps t() usable anywhere (components,
// module constants, toasts, non-React helpers) without hooks or re-render plumbing.
//
// English is always the default; only a saved, explicit choice selects Arabic.

import ar from "./locales/ar.json";

export type Locale = "en" | "ar";

// Static prerendering and browsers without a valid saved choice use English.
export const DEFAULT_LOCALE: Locale = "en";

export const LOCALES: { code: Locale; label: string }[] = [
  { code: "en", label: "English" },
  { code: "ar", label: "العربية" },
];

const STORAGE_KEY = "humus.locale";

const DICTIONARIES: Record<Locale, Record<string, string>> = {
  en: {},
  ar: ar as Record<string, string>,
};

const INTL_LOCALES: Record<Locale, string> = {
  en: "en-US",
  ar: "ar",
};

function detectLocale(): Locale {
  // Prerendering (static export) has no window: it renders the default locale.
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "ar") return saved;
  } catch {
    /* Storage blocked: use the English default. */
  }
  return DEFAULT_LOCALE;
}

export const locale: Locale = detectLocale();
export const direction = locale === "ar" ? "rtl" : "ltr";

if (typeof document !== "undefined") {
  document.documentElement.lang = locale;
  document.documentElement.dir = direction;
}

/** BCP 47 tag for Intl / toLocaleString calls, e.g. date.toLocaleString(intlLocale). */
export const intlLocale = INTL_LOCALES[locale];

const dict = DICTIONARIES[locale];

export type TVars = Record<string, string | number>;

export function t(key: string, vars?: TVars): string {
  const s = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m,
  );
}

export function setLocale(next: Locale) {
  if ((next !== "en" && next !== "ar") || next === locale || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* Storage blocked: reloading safely returns to the English default. */
  }
  window.location.reload();
}
