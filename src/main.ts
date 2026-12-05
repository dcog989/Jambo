import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";
import { t, uiLocale } from "./i18n";
import { logger } from "./platform/log";

document.documentElement.lang = uiLocale();
document.title = t("pageTitle");

window.addEventListener("error", (event) => logger.error("window", "uncaught error", event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => logger.error("window", "unhandled rejection", event.reason));

const target = document.getElementById("app");
if (!target) throw new Error("missing #app");

mount(App, { target });
