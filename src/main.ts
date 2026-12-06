import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";
import { MESSAGE_LOCALE, t } from "./i18n";
import { isLoggingEnabled, logger } from "./platform/log";

document.documentElement.lang = MESSAGE_LOCALE;
document.title = t("pageTitle");

// The log is off until settings load; keep a startup failure visible on the console too.
function report(scope: string, message: string, detail: unknown): void {
  if (!isLoggingEnabled()) console.error(`[jambo:${scope}] ${message}`, detail);
  logger.error(scope, message, detail);
}

window.addEventListener("error", (event) => report("window", "uncaught error", event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => report("window", "unhandled rejection", event.reason));

const target = document.getElementById("app");
if (!target) throw new Error("missing #app");

mount(App, { target });
