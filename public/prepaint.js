// Runs synchronously in the head, so the first paint never flashes the default colour.
try {
  const stored = localStorage.getItem("jambo.theme.background");
  const fallback = getComputedStyle(document.documentElement).getPropertyValue("--default-ui-colour").trim();
  const background = stored || fallback;
  document.documentElement.style.backgroundColor = background;
  document.documentElement.style.setProperty("--first-paint-background", background);
} catch {
  // Storage can be unavailable; the inline default colour still paints.
}
