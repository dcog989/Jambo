# --- just conventions ---------------------------------------------------------------
# - One runner per repo: no Makefile; scripts stay in package.json/Cargo.toml; CI calls `just`, never the tool underneath.
# - Same recipe names everywhere; add a recipe instead of typing the raw tool.
# - Stages exist where the project has them; a missing stage is exempt, lint and format never.
# - `install` is the only `sudo` recipe. Optional: dev, run, package, clean, update, release.
# - check mirrors CI, lockfiles included (`cargo test --locked`, `bun install --frozen-lockfile`); jobs may narrow it to `just lint` / `just test`.
# - Forwarding recipes are one body line, never the script body; cross-directory work lives here, not in a `package.json` script that `cd`s away.
# - Recipes hold only unguessable knowledge: flags, ordering, env vars, install prefixes, tool versions; not a `cargo build` alias.
# - POSIX `sh` unless fish is needed; no secrets, no network in `check`, no system mutation outside `install`.
# - No recipe installs or downloads tools: call them from PATH; CI pins and installs them.
# - CI jobs that lack a tool narrow `check`, never add an install step to a recipe.
# - Hooks pass file lists to `*-staged` and argument recipes.
# - Edit this header in `~/Projects/.scaffold/template/justfile.jinja` first, then the repos.
# --- end just conventions -----------------------------------------------------------

import? 'format.just'

#----------------------------------------------------------------------
# Verify the project: lint, format check, tests, build and workflows.
default: check

#----------------------------------------------------------------------
# Bundle both browser builds and archives into dist/.
build:
    bun run build

#----------------------------------------------------------------------
# Bundle the Chrome build and archive into dist/.
build-chrome:
    bun run build:chrome

#----------------------------------------------------------------------
# Bundle the Firefox build and archive into dist/.
build-firefox:
    bun run build:firefox

#----------------------------------------------------------------------
# Print the changelog for a tag (`just changelog v1.2.3`).
changelog at:
    cog changelog --at {{ at }}

#----------------------------------------------------------------------
# Everything a release publishes, plus workflow lint.
check:
    #!/bin/sh
    [ -d node_modules ] || { echo "dependencies are not installed: run 'just init'" >&2; exit 1; }
    just check-release workflows

#----------------------------------------------------------------------
# Type check, lint, format check, tests and build.
check-release: typecheck lint format-check test lint-web-ext

#----------------------------------------------------------------------
# Remove build output, packages and dependencies.
clean:
    rm -rf dist node_modules

#----------------------------------------------------------------------
# Verify commit messages in a range (`just commits origin/main..HEAD`).
commits range="origin/main..HEAD":
    cog check {{ range }}

#----------------------------------------------------------------------
# Run with reload.
dev:
    bun run dev

#----------------------------------------------------------------------
# Report which tools the recipes need are missing.
doctor:
    #!/bin/sh
    set -u
    missing=0
    for tool in git cog actionlint zizmor bun typos shfmt taplo yamlfmt rsvg-convert; do
        if command -v "$tool" >/dev/null 2>&1; then
            printf 'ok      %s\n' "$tool"
        else
            printf 'MISSING %s\n' "$tool"
            missing=1
        fi
    done
    exit "$missing"

#----------------------------------------------------------------------
# Rewrite formatting and lint fixes.
format: format-config
    bunx biome check --write .

#----------------------------------------------------------------------
# Fail if anything needs formatting.
format-check: format-config-check
    bunx biome format .

#----------------------------------------------------------------------
# Regenerate PNG icons from assets/logo.svg.
icons:
    ./scripts/icons.sh

#----------------------------------------------------------------------
# Install dependencies from bun.lock.
init:
    bun install

#----------------------------------------------------------------------
# Biome lint.
lint:
    typos .
    bunx biome lint .

#----------------------------------------------------------------------
# typos over a file list, as the pre-commit hook passes it (--force-exclude keeps the _typos.toml exclusions).
lint-typos-staged *files:
    typos --force-exclude {{ files }}

#----------------------------------------------------------------------
# Lint the built Firefox extension with addons-linter.
lint-web-ext: build
    bunx web-ext lint --source-dir dist/firefox

#----------------------------------------------------------------------
# Build the unsigned AMO zip and source archive into dist/.
package: build
    bunx web-ext build --source-dir dist/firefox --artifacts-dir dist --overwrite-dest
    bun scripts/source-zip.mjs

#----------------------------------------------------------------------
# Preview the production build in a browser.
preview:
    bun run preview

#----------------------------------------------------------------------
# Bump, commit, tag, push and package the version from conventional commits.
release:
    cog bump --auto
    just package

#----------------------------------------------------------------------
# Run the built Firefox extension in a temporary profile, rebuilding on change.
run: build
    #!/bin/sh
    # web-ext needs a complete manifest, so wait for the watch build's first pass.
    rm -f dist/firefox/manifest.json
    JAMBO_BROWSER=firefox bunx vite build --watch &
    builder=$!
    trap 'kill "$builder" 2>/dev/null' EXIT
    while [ ! -f dist/firefox/manifest.json ]; do
        if ! kill -0 "$builder" 2>/dev/null; then
            echo "watch build exited before writing dist/firefox" >&2
            exit 1
        fi
        sleep 0.2
    done
    bunx web-ext run --source-dir dist/firefox

#----------------------------------------------------------------------
# Install git hooks and report missing tools.
setup:
    ./scripts/setup.sh

#----------------------------------------------------------------------
# Submit the packaged extension to AMO (needs WEB_EXT_API_KEY and WEB_EXT_API_SECRET).
sign: package
    bunx web-ext sign --source-dir dist/firefox --channel=listed --artifacts-dir dist

#----------------------------------------------------------------------
# Test suite.
test:
    bun run test

#----------------------------------------------------------------------
# Type-check TypeScript and Svelte components.
typecheck:
    bunx svelte-check --tsconfig ./tsconfig.json

#----------------------------------------------------------------------
# Refresh dependencies to the latest allowed versions.
update:
    bun update

#----------------------------------------------------------------------
# Lint workflows with actionlint and zizmor (auditor persona).
workflows:
    actionlint
    zizmor --offline --persona=auditor .github/workflows
