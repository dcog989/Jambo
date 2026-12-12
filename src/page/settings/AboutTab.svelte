<script lang="ts">
import { t } from "../../i18n";
import manifest from "../../manifest.json";

const REPOSITORY = "https://github.com/dcog989/jambo";
const ISSUES = `${REPOSITORY}/issues/new`;
const year = new Date().getFullYear();
</script>

<div class="about">
  <img src="./icons/icon.svg" alt="" width="144" height="144">
  <h3>{t("extensionName")}</h3>
  <p class="tagline">{t("aboutTagline")}</p>
  <p class="version">{t("aboutVersion", [manifest.version])}</p>
  <div class="links">
    <a href={REPOSITORY} target="_blank" rel="noreferrer">{t("github")}</a>
    <a href={ISSUES} target="_blank" rel="noreferrer">{t("reportIssue")}</a>
  </div>
  <p class="copyright">© {year} dcog989 . GNU GPL v3</p>
</div>

<style>
.about {
  display: grid;
  justify-items: center;
  gap: 0.35rem;
  padding: 2rem 1rem 1.5rem;
  text-align: center;
}

.about img {
  width: 9rem;
  height: 9rem;
}

h3 {
  margin: 0.5rem 0 0;
  font-size: 1.5rem;
  font-weight: 600;
}

.tagline,
.version,
.copyright {
  margin: 0;
  color: var(--text-muted);
}

.tagline {
  font-size: 0.95rem;
}

.version,
.copyright {
  font-size: 0.8rem;
}

.links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.links a {
  padding: 0.35rem 0.75rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-small);
  background: var(--control-surface);
  text-decoration: none;
  transition:
    background-color var(--hover-duration) ease,
    border-color var(--hover-duration) ease;
}

.links a:hover {
  border-color: var(--control-border-hover);
  background: var(--surface-active);
}

.copyright {
  margin-top: 0.75rem;
}

@media (prefers-reduced-motion: reduce) {
  .links a {
    transition: none;
  }
}
</style>
