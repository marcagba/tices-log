# TICES log — notes for agents

An EMDR self-monitoring web app (Trigger, Image, Cognition, Emotion,
Sensation), live at <https://tices.marcagba.dev>. Plain static files, no build
step, no dependencies. Entries live only in the browser (`localStorage`) and
round-trip as Markdown. README.md is the user-facing documentation; read its
"Privacy & security" and "Releasing a version" sections before changing either.

## Language

- The owner writes in French: answer in French.
- Everything in the repository is in English: code, comments, commits, pull
  requests, issues, the README and the changelog.

## Files

- `index.html`, `styles.css`, `app.js`: the app. `app.js` is a classic script
  in one IIFE, not a module, so the app also works when opened from `file://`.
- `sw.js`: the service worker. It caches each release as a whole under
  `tices-log-<VERSION>`, and a new release waits until the person chooses
  Reload or relaunches the app.
- `manifest.webmanifest`, `icons/`, `fonts/` (bundled, SIL OFL; licences in
  `fonts/OFL-*.txt`).
- `tools/*.mjs`: release checks, Node built-ins only.
- `.github/workflows/release.yml`: publishes a version (see Releases).

## Code conventions

- `const` by default, `let` only when the variable is reassigned, never `var`.
- Arrow functions for callbacks. Named helpers stay `function` declarations.
- Prefer `includes`, `startsWith`, `Array.from` and spread over their older
  equivalents.
- Tools are ES modules (`.mjs`; there is no `package.json`) with no
  dependencies.
- Keep the Markdown labels in `FIELDS` stable: old exports must keep importing.

## Security and privacy

These are promises made in the README; don't break them.

- Nothing leaves the device: no external requests, CDNs, analytics or font
  services.
- The CSP in `index.html` allows only `'self'`. No inline scripts, inline
  styles or `style=` attributes; don't loosen it.
- User text, including imported files, goes into the page with `textContent`,
  never `innerHTML`.

## Accessibility

Treat it as a requirement, not a nice-to-have.

- Every control needs a visible label and must work with the keyboard.
- Status messages go through `announce()` / `notify()`.
- When an element with focus is hidden or removed, move focus somewhere
  sensible.
- Check changes with axe in light and dark mode, in forced colours, and at
  phone width.

## Versions and releases

- **A change to any file the app loads needs a new version**: `index.html`,
  `sw.js`, and everything in `FILES` in `sw.js`. That covers even a refactor.
  An installed app downloads its files again only when `VERSION` in `sw.js`
  changes. The README, the changelog and the tools don't need one.
- **The version appears in several places.** These are `VERSION` in `sw.js`,
  plus `data-version`, the two `?v=` and the footer in `index.html`, plus the
  latest dated heading in `CHANGELOG.md`.
  - Check them with `node tools/check-version.mjs [X.Y.Z]`.
  - The script also checks that every file the app loads is in `FILES` in
    `sw.js`.
- **A changed file listed without `?v=`** (fonts, icons, the manifest) needs a
  new file name.
- **Changelog**: add changes under `## [Unreleased]` in CHANGELOG.md (Keep a
  Changelog style, entries wrapped at 80 columns, linking the issue).
- **Release flow**:
  1. A "Release X.Y.Z" pull request bumps the version and turns `Unreleased`
     into `## [X.Y.Z] - date`.
  2. `node tools/release-notes.mjs X.Y.Z` must pass.
  3. After the merge, the owner runs *Actions → Release*. It tags, deploys to
     Pages and creates the GitHub Release.
  4. Merging into `main` alone publishes nothing.
- **What the workflow deploys**: the repository without `.github/`, `tools/`
  and this file. Exclude any new non-site directory there too.

## Working on the repository

- One idea per issue. Bigger ideas start as an exploration issue: context,
  open questions and options, with no decision yet.
- Pull requests close their issues. Dependent pull requests can be stacked.
  The owner merges with **squash**: no merge commits.
- Before merging, the owner may ask for a review by an independent agent that
  gets no context beyond the diff and the stated goal.
- Test in a real browser before claiming something works:
  - Playwright and Chromium are available in cloud sessions;
  - serve the folder over http for the service worker;
  - also open it from `file://`.
- Report test results as they are, including what was not run.
- Tags, branch deletions and repository settings are done by the owner.
