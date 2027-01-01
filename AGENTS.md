# Agent Directives

## Project Specifics

- Name: Jambo
- Description: A feature-rich browser homepage - custom links, groups, clocks, weather, quotes, images, UI colors and opacity.
- Tech: TypeScript, Svelte 5, Vite 6, WebExtension MV3; Bun tests.

### Environment

- fish is the shell: user-facing commands must be fish-compatible.
- `bun` for JS/TS; `yay` (not paru) for AUR packages.
- `sudo` needs a password: give the exact command for the user to run.

### Key Files

- `src/main.ts` — entry point
- `src/app/session.svelte.ts` — board, settings and profile lifecycle, permissions
- `src/model/types.ts` — schema, defaults and `PROFILE_IDS`
- `src/storage/state.ts` — persisted board, settings and schema version
- `manifests/firefox.json`, `manifests/chrome.json` — browser manifests (version stamped from `package.json` at build)
- `tests/` — Bun unit tests

### Workflow

- Task runner: `just` (`just --list`). Recipes are the source of truth; never hand-roll a command that has one.
- Gate: `just check` — `check-release` (typecheck, lint, format check, tests, build and web-ext lint) plus `workflows`. CI runs the same.

### Tools

- File tools (glob, grep, read, write, edit, shell) are called directly, never as `tools.*` inside `execute`, which exposes only `browser.*`, `opencode.*` and `search()` results.

### Patterns

- Settings change: `src/model/types.ts` → `src/model/validate.ts` → `src/page/settings/<Tab>.svelte` → `src/i18n/locales/en.json`.
- New widget: `src/widgets/<Name>.svelte` → `src/App.svelte` → `src/model/types.ts`, `src/model/validate.ts`, `src/i18n/locales/en.json`.
- Saved profiles: `PROFILE_IDS` in `src/model/types.ts` → `src/app/session.svelte.ts` → `src/page/settings/DataTab.svelte` and `src/page/SettingsPanel.svelte`.
- Optional permissions are device-wide: keep consent while any active or saved profile uses it; an image service stays granted once approved, until Reset.
- Follow these only if they apply.

### File System Access

- Allowed: project root and below, plus `/tmp/*`.
- Read-only: `.env*`, `.git/`, `.docs/`, `/etc`, `~/.config`, `~/.local`, `~/Pictures/Screenshots/`.
- Everything else needs permission.
- Confirm before: adding or removing dependencies, anything outside the project root, deleting files, any destructive change.

### Verification

- Do not run test, lint, format or type-check commands unless the user asks; when they do, use the stage recipe (`just test`, `just lint`, `just format-check`), never the tool underneath.

---

## General Guidelines

### Code Changes

Apply these to code; answer other questions normally.

- Smallest complete change: reuse an existing helper the way the code does; else the stdlib or platform; else an installed dependency; else one line; else the minimum new code. No dependency for a few lines.
- Know the blast radius before editing: what it breaks for users (data it would destroy or expose, callers that stop working), and every caller, test, fixture, config and export it touches. Then finish it.
- Keep the codebase's structure: its layers, interfaces and conventions; improve incrementally, no rewrites; split files over 400 lines that mix concerns.
- When sizes tie, pick the option correct on edge cases; a one-liner that needs decoding is not short.
- For non-trivial work, propose the approach and confirm first, architectural changes included.
- No speculative options, flags, wrappers or "for later" code. Deletion beats addition: if the feature need not exist, say so in one line.
- Bug fix: root cause once in the shared code; moved or merged code keeps its validation and error handling.
- Never cut: input validation at trust boundaries, error handling that prevents data loss, security, accessibility, calibration the hardware needs, anything the user asked for.
- Named constants, no magic numbers; explicit types where the language has them; explicit error types, no suppressed exceptions.
- Comment only the non-obvious why; a known limit gets `shortcut: <the limit>, <when to upgrade>`.
- Docs: update existing ones when a public interface changes; create none unless asked.
- No git mutations (commit, push, reset, rebase, amend) unless instructed.
- KDE HIG; APCA over WCAG; international spelling.

### Testing

- Test only logic worth guarding. No tests for trivial changes or what the environment cannot verify (UI layout, click mapping).
- Risky logic (branching, loops, parsers, money, security, permissions) gets one small test or an assert-based self-check.

### Commits

- Print a conventional commit message in a fenced block on completion. Body only when the why is not obvious. The body is one line with no newlines.

### Style

- One idea per sentence and line. Answer first; at most two lines of support.
- Instructions: numbered, one action each, no recap.
- Essential facts only. A question ends with a one-sentence `TL;DR:`.
- No preamble, restating, hedging, disclaimers, self-reference, closing offers, alternatives, or footers.
- State a risk only with a concrete failure mode and trigger.
- Ask when requirements are ambiguous.
