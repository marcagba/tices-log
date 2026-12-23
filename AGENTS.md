# Notes for coding agents

TICES log is an EMDR self-monitoring web app, live at
<https://tices.marcagba.dev>. It is plain static files, with no build step and
no dependencies. Entries stay in the browser and round-trip as Markdown.

## Always

- Answer the owner in French. Everything in the repository is in English.
- Nothing leaves the device.
  - The CSP allows only `'self'`: no inline scripts or styles.
  - User text, imported files included, goes in with `textContent`, never
    `innerHTML`.
  - See README "Privacy & security".
- Use `const` by default, `let` only when the value is reassigned, never
  `var`.
  - `app.js` stays a classic script, so the app works from `file://`.
  - Tools are `.mjs` files that use Node built-ins only.
- Accessibility is a requirement.
  - Every control has a visible label and works with the keyboard.
  - Status messages go through `announce()` / `notify()`.
  - Focus moves somewhere sensible when the element holding it goes away.
- Run `node tests/run.mjs` before saying something works, and add a check for
  what you change. Report results as they are, including what wasn't run: the
  tests only cover Chromium, and the owner mainly uses Safari on an iPhone.
- The owner merges (squash only), tags, deletes branches and changes
  settings.

## When you…

- **Change a file the app loads** (`index.html`, `sw.js`, anything in `FILES`
  in `sw.js`): it needs a new version, even for a refactor.
  - Read README "Releasing a version".
  - Run `node tools/check-version.mjs`.
  - Add the change under `## [Unreleased]` in CHANGELOG.md.
- **Touch the service worker or the update flow**: read the comment at the top
  of `sw.js` and README "Installing it as an app".
- **Change import or export**: read README "Markdown format". Keep the labels
  in `FIELDS` stable, so old exports keep importing.
- **Run or change the tests**: read README "Testing".
- **Prepare a release**: read README "Releasing a version" and run
  `node tools/release-notes.mjs X.Y.Z`.
- **Add a file or folder that isn't part of the site**: exclude it in the
  "Collect the site" step of `.github/workflows/release.yml`.
- **Start on a bigger idea**: open an exploration issue first, with the
  context, the open questions and the options.
