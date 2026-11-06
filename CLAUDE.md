# biomovies — notes for Claude Code

Electron + Vue 3 desktop editor of molecular movies, rendered with Mol* (molstar 5.6), built with electron-vite.

## Start of a session
- Read `docs/plans/NEXT.md`: where things are, the roadmap items left and the open issues. Then read only the roadmap
  section of the item at hand (`docs/plans/enhancements-roadmap.md`: grep its `## N.` heading and read that section).
- Do not read the log (`docs/plans/melodic-frolicking-naur.md`, ~790 KB) or the roadmap whole: they are history. Grep
  them for what is needed (a feature, a file, a date).

## How we work
- The user tests by hand (`npm run electron:serve` and the packaged app) and reports symptoms, screenshots or project
  files. Diagnose from the real code and the Mol* source in `node_modules/molstar/lib`, then fix.
- After every change: `npm run lint` (ESLint and stylelint) → `npm test` (Vitest, tests/unit, seconds) →
  `npm run electron:build:mac` → `codesign --sign - --force --deep dist_electron/mac-arm64/biomovies.app` →
  `codesign --verify --deep --strict dist_electron/mac-arm64/biomovies.app`. Report only failures of lint and tests.
- Tests on the running app (the smoke test, `npm run test:smoke` after a build; Playwright, `npm run test:app`, slow):
  GitHub Actions (building.yaml: Linux and Windows); locally only before a release or when the user asks. A bug fixed gets a test in tests/unit when its logic can be checked in node (a new check
  there rather than a one-off script).
- Checks without the app: pure modules in node (bundled with esbuild, alias `@` → `src`); canvas and UI code on a static
  copy in headless Chrome (`--headless=new --use-mock-keychain`; macOS has no `timeout`: `perl -e 'alarm shift; exec
  @ARGV' 60 <command>`).
- Log: append a dated section at the END of the log for every change (what, why, the implied version bump, checks, a
  "To test" list), and update `docs/plans/NEXT.md` when an item is done or the plan changes.
- Commit only when the user says "commit"; then a second commit "Log: commit of ..." that writes the hash in the log.
  No apostrophes in commit messages passed through a heredoc (macOS bash 3.2).
- Branches: `feature/<version>-<topic>` from `master`. A release: fast-forward `master`, `npm version X.Y.Z
  --no-git-tag-version`, a CHANGELOG entry, `docs/releases/vX.Y.Z.md` (style in `docs/releases/README.md`; also give the
  text in the reply), commit "Release X.Y.Z", annotated tag `vX.Y.Z` ("biomovies X.Y.Z"). Push only when asked.
- Versioning policy (roadmap, "Versioning policy"): every change states its implied bump; a change to what
  `generateStructure` writes needs a default or a migration (`src/modules/structure/projectMigrations.js`).
- Changes to the tools strip, the timeline toolbar or the layout are mirrored in
  `src/components/common/EditorBackdrop.vue` (the start screen's still copy of the editor).
- A Mol* selection that matches no atoms gets a clear error naming what was asked.
- Ask before big design choices; when the user asks for a proposal, propose before doing anything.
