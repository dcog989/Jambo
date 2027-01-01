import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";
import { rgbCss } from "./contrast/apca";
import { uiTheme } from "./contrast/theme";
import { isRtl, t, uiLocale } from "./i18n";
import { DEFAULT_UI_COLOR } from "./model/types";
import { isLoggingEnabled, logger } from "./platform/log";
import { cachedTheme } from "./platform/theme-cache";

document.documentElement.lang = uiLocale();
document.documentElement.dir = isRtl() ? "rtl" : "ltr";
document.title = t("pageTitle");

// The stored theme paints the frame before settings load, so the first paint is not the default.
const theme = cachedTheme();
const derived = uiTheme(theme?.uiColor ?? DEFAULT_UI_COLOR);
const background = theme?.background ?? rgbCss(derived.background);
document.documentElement.style.colorScheme = derived.scheme;
document.documentElement.style.backgroundColor = background;
document.body.style.backgroundColor = background;

// The log is off until settings load; keep a startup failure visible on the console too.
function report(scope: string, message: string, detail: unknown): void {
  if (!isLoggingEnabled()) console.error(`[jambo:${scope}] ${message}`, detail);
  logger.error(scope, message, detail);
}

window.addEventListener("error", (event) => report("window", "uncaught error", event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => report("window", "unhandled rejection", event.reason));

const target = document.getElementById("app");
if (!target) throw new Error("missing #app");

performance.mark("jambo:mount");
mount(App, { target });
