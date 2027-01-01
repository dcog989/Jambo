import { browserApi } from "../platform/browser-api";
import messages from "./locales/en.json";

export type MessageKey = keyof typeof messages;

type PluralSuffix = "zero" | "one" | "two" | "few" | "many" | "other";
/** Base keys that have at least one plural variant in the catalogue. */
export type PluralKey = {
  [K in MessageKey]: K extends `${infer Base}_${PluralSuffix}` ? Base : never;
}[MessageKey];

/** Right-to-left languages among the bundled locales. */
const RTL_LANGUAGES = new Set(["ar", "ur"]);

const pluralRulesCache = new Map<string, Intl.PluralRules>();

interface I18nApi {
  getMessage(key: string, substitutions?: string | string[]): string;
  getUILanguage(): string;
}

function i18n(): I18nApi | undefined {
  return browserApi<{ i18n?: I18nApi }>()?.i18n;
}

/** Browser UI language, or the page language in `vite dev` and tests. */
export function uiLocale(): string {
  const api = i18n();
  const tag = api ? api.getUILanguage() : typeof navigator === "undefined" ? "" : navigator.language;
  return tag || "en";
}

/** Base language tag for APIs that do not accept a full locale. */
export function language(): string {
  return uiLocale().split(/[-_]/)[0] || "en";
}

/** Whether the UI language is written right to left. */
export function isRtl(locale = uiLocale()): boolean {
  return RTL_LANGUAGES.has(locale.split(/[-_]/)[0].toLowerCase());
}

function pluralRules(locale: string): Intl.PluralRules {
  const cached = pluralRulesCache.get(locale);
  if (cached) return cached;
  const rules = new Intl.PluralRules(locale);
  pluralRulesCache.set(locale, rules);
  return rules;
}

function message(key: string, substitutions: string[]): string | undefined {
  const translated = i18n()?.getMessage(key, substitutions);
  if (translated) return translated;

  const entry = (messages as Record<string, { message: string } | undefined>)[key];
  return entry ? substitute(entry.message, substitutions) : undefined;
}

export function t(key: MessageKey, substitutions: string[] = []): string {
  return message(key, substitutions) ?? key;
}

/** Picks the message variant for the UI locale's plural category, falling back to `other`. */
export function plural(key: PluralKey, count: number, substitutions: string[] = []): string {
  const values = [String(count), ...substitutions];
  const category = pluralRules(uiLocale()).select(count);
  return message(`${key}_${category}`, values) ?? message(`${key}_other`, values) ?? String(count);
}

function substitute(template: string, substitutions: string[]): string {
  return template.replace(/\$(\d+)/g, (_, position: string) => substitutions[Number(position) - 1] ?? "");
}
