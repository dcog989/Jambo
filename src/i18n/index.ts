import { browserApi } from "../platform/browser-api";
import messages from "./locales/en.json";

export type MessageKey = keyof typeof messages;

type PluralSuffix = "zero" | "one" | "two" | "few" | "many" | "other";
/** Base keys that have at least one plural variant in the catalogue. */
export type PluralKey = {
  [K in MessageKey]: K extends `${infer Base}_${PluralSuffix}` ? Base : never;
}[MessageKey];

/** Language of the bundled catalogue; add locale detection here when `src/i18n/locales` gains a language. */
export const MESSAGE_LOCALE = "en";

const PLURAL_RULES = new Intl.PluralRules(MESSAGE_LOCALE);

interface I18nApi {
  getMessage(key: string, substitutions?: string | string[]): string;
  getUILanguage(): string;
}

function i18n(): I18nApi | undefined {
  return browserApi<{ i18n?: I18nApi }>()?.i18n;
}

/** Firefox UI language, or the page language in `vite dev` and tests. */
export function uiLocale(): string {
  const api = i18n();
  const tag = api ? api.getUILanguage() : typeof navigator === "undefined" ? "" : navigator.language;
  return tag || "en";
}

/** Base language tag for APIs that do not accept a full locale. */
export function language(): string {
  return uiLocale().split(/[-_]/)[0] || "en";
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

/** Picks the message variant for the catalogue's plural category, falling back to `other`. */
export function plural(key: PluralKey, count: number, substitutions: string[] = []): string {
  const values = [String(count), ...substitutions];
  const category = PLURAL_RULES.select(count);
  return message(`${key}_${category}`, values) ?? message(`${key}_other`, values) ?? String(count);
}

function substitute(template: string, substitutions: string[]): string {
  return template.replace(/\$(\d+)/g, (_, position: string) => substitutions[Number(position) - 1] ?? "");
}
