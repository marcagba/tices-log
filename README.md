# 🧩 TICES Log

A minimalist, web-based **TICES log** for tracking Triggers, Images,
Cognitions, Emotions and Sensations — a standard EMDR self-monitoring tool.
Everything stays in your browser, and logs import/export as plain Markdown.

**Use it at [tices.marcagba.dev](https://tices.marcagba.dev)**, or install it on your phone from there.

> A TICES log helps you build awareness of triggers and bring back your
> reflective stance. It’s not about analysing or judging — it’s about
> observing and tracking. Keep entries brief: just enough to capture what
> you noticed.

## What is TICES?

| | Field | Prompt |
|---|---|---|
| **T** | Trigger | What happened? What set things off? (An event, thought, or internal feeling.) |
| **I** | Image | What image, memory, or snapshot flashed through your mind? |
| **C** | Cognition | What did you tell yourself? (e.g. “I can’t handle this.”) |
| **E** | Emotion | What feelings came up? (Sadness, fear, anger, guilt…) |
| **S** | Sensation | What did you notice in your body? (Tight chest, frozen, buzzing…) |

Each entry also has an optional reflection: where you were relative to your
**Window of Tolerance**, and what helped you return to it.

## Features

- **Calm, legible design** in light and dark: the five TICES steps run down
  one line, and your own words are set apart from the app's in a reading
  typeface. The log is grouped by day.
- **Local-first:** entries are saved in your browser’s `localStorage`. Nothing
  is sent anywhere.
- **Add, edit, delete** entries, with a quick **search** across all fields.
- **Export to Markdown** — a clean, readable `.md` file for backup or sharing.
- **Import from Markdown** — restore a backup or merge logs; duplicates are
  skipped automatically.
- **Never lose a half-written entry:** what you type is kept as a draft and
  restored if the app is closed before you save.
- **Installable & offline (PWA):** add it to your phone’s home screen or your
  desktop, and it opens instantly, even with no connection.

## Running it

No build step and no dependencies. Either:

- **Open directly:** double-click `index.html`, or
- **Serve locally** (recommended, so the browser treats it as a real origin):

  ```sh
  python3 -m http.server 8000
  # then visit http://localhost:8000
  ```

Offline mode and installing as an app need `http://localhost` or HTTPS; they
are skipped when the file is opened directly.

## Installing it as an app

Once it’s hosted over HTTPS:

- **iPhone / iPad (Safari):** Share → *Add to Home Screen*.
- **Android (Chrome):** menu ⋮ → *Install app* (or *Add to Home screen*).
- **Desktop (Chrome / Edge):** the install icon at the right of the address bar.

The installed app works offline and updates itself. A new version is downloaded
in the background, all at once, and used from the next launch. If the app is
open when it arrives, a line at the top offers to reload now; it never reloads
on its own, and an unsaved entry is kept as a draft. After an update, a line
says which version you're on, with a link to what's new. Installing also protects your
entries from Safari’s rule of clearing storage for sites unused for 7 days. Still,
export now and then — the browser’s storage is the only copy.

## Deploying (GitHub Pages)

It’s plain static files, deployed as-is by the Release workflow (see
[Releasing a version](#releasing-a-version)): the site is the repository
without `.github/`, `tools/`, `tests/` and the notes for coding agents
(`AGENTS.md`).

1. **Settings → Pages → Build and deployment → Source:** *GitHub Actions*.
   Merging into `main` then publishes nothing; the site changes only when the
   Release workflow runs. (With *Deploy from a branch*, every merge into
   `main` would go live.)
2. **Custom domain:** `tices.marcagba.dev`, set in the same settings page (the
   `CNAME` file records it too). Only *after* Pages is enabled, add a DNS
   `CNAME` record pointing that subdomain to `<user>.github.io` (doing it
   before lets another GitHub account claim the subdomain). Then tick
   *Enforce HTTPS* (required for the offline app).

## Markdown format

Exports look like this, and the same shape imports cleanly:

```markdown
# 🧩 TICES Log

## 2026-06-23 14:30

- **Trigger:** An email from my manager marked “urgent”
- **Image:** Seeing their name in my inbox
- **Cognition:** “I must have done something wrong”
- **Emotion:** Anxious, tense
- **Sensation:** Shoulders tight, heart racing
- **Window of Tolerance:** Outside
- **Reflection:** Took five slow breaths and stepped outside
```

Each entry is a `## ` heading with the date/time, followed by `- **Field:**`
items. A value that spans several lines continues on lines indented by two
spaces. Try importing [`sample-log.md`](./sample-log.md) to see it in action.

## Privacy & security

- Nothing leaves your device: the only requests are for the app’s own files
  (fonts included, which are bundled rather than loaded from a font service),
  and a Content-Security-Policy blocks any other script or connection.
- Everything you type, including imported files, is shown as plain text, never
  run as HTML, so a malicious `.md` file can’t execute code.
- Entries, and the draft of an entry you haven’t saved yet, are stored
  **unencrypted** in the browser’s storage. Anyone who can use
  your browser profile (or a browser extension with access to the page) could
  read them. The same goes for exported `.md` files, so keep those somewhere private.
- Prefer opening it over `http://` (see above) or from a static host rather
  than by double-clicking: some browsers give every local `file://` page the
  same storage, so other local HTML files could read the log.

## Changelog

What changed in each version is listed in [CHANGELOG.md](CHANGELOG.md).

## Testing

The app has no dependencies, and running it needs none. The tests do: they
drive a real browser (Chromium) with Playwright, and check accessibility with
axe-core. Nothing in the repository declares them, so install them once,
without saving:

```sh
npm install --no-save playwright axe-core
npx playwright install chromium
```

The versions aren't pinned; the tests last passed with Playwright 1.63 and
axe-core 4.14. If one fails after an update of these, check whether the app is
really at fault. Then run everything, or only some suites:

```sh
node tests/run.mjs                 # everything
node tests/run.mjs updates tools   # only these
node tests/run.mjs --verbose       # list the checks that pass too
```

- `app`: entries, search, export and import, dialogs, hostile files, the
  Content-Security-Policy, full or damaged storage, phones, opening
  `index.html` as a file.
- `drafts`: the unsaved entry, and long logs.
- `updates`: offline use, and moving from one release to the next.
- `accessibility`: axe-core in light and dark, on a desktop and a phone, with
  entries, messages and the dialog; forced colours; reduced motion.
- `tools`: the release checks in `tools/` (this one needs no browser).

They only cover Chromium. Safari, installing on an iPhone, the real share
sheet and screen readers are still checked by hand.

## Releasing a version

Merging into `main` publishes nothing. Changes are listed under
`## [Unreleased]` in the changelog as they are merged. To publish them:

1. **Open a "Release X.Y.Z" pull request** that bumps the version (the places
   are listed below) and turns `## [Unreleased]` into `## [X.Y.Z] - date`,
   with a new empty `## [Unreleased]` above it and the compare links at the
   bottom updated. Check it with:

   ```sh
   node tools/check-version.mjs X.Y.Z
   node tools/release-notes.mjs X.Y.Z   # prints the release notes
   ```
2. **Merge it.**
3. **Run the Release workflow:** *Actions → Release → Run workflow*, on
   `main` (from a phone too, in the browser). It runs both checks, tags the
   commit `vX.Y.Z`, deploys the site to GitHub Pages, and creates the GitHub
   Release with that version's changelog section.

If a step fails, run the workflow again: on the same commit, it picks up
where it stopped and deploys that version again. If the fix needs a new
commit after the tag was pushed, the workflow refuses that version (it is
tagged on another commit): release the fix as the next version, or, if the
broken version never went online, delete its tag
(`git push origin :refs/tags/vX.Y.Z`) and run it again.

This works only once Pages deploys through GitHub Actions (see
[Deploying](#deploying-github-pages)). As long as Pages deploys from the
`main` branch, every merge goes live, whatever the workflow does.

The version appears in a few places that must agree, or installed apps could
mix files from two versions or never update:

- `VERSION` in `sw.js` (it names the offline cache);
- `data-version` on `<html>`, the `?v=` after `styles.css` and `app.js`, and
  the footer link in `index.html`;
- the latest `## [x.y.z] - date` heading in `CHANGELOG.md`.

`node tools/check-version.mjs` checks all of them, that every file the
service worker caches exists, and that every file the app loads (from
`index.html`, `styles.css` and the manifest) is in the service worker's list
under the exact URL it is requested with. Run it before releasing.

Any change to the app's files needs a new version, even a refactor: an
installed app only downloads files again when `VERSION` changes. Files listed
without `?v=` (fonts, icons, the manifest) are cached by name, and the
hosting's CDN can keep serving an old copy for a few minutes after a deploy,
so give a changed one a new file name, or add `?v=` to it as for `styles.css`.

## Credits

The TICES framework is a standard EMDR self-monitoring tool, adapted from
Shapiro’s *Eye Movement Desensitization and Reprocessing: Basic Principles,
Protocols, and Procedures*. Original sheet by Ashley Russell, EMDR Therapist
([emdrbristol.org](https://www.emdrbristol.org)).

Typefaces, bundled in [`fonts/`](fonts/) under the SIL Open Font License 1.1:
[Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next)
by the Braille Institute for the interface, and
[Literata](https://github.com/googlefonts/literata) by TypeTogether for your
entries.

This app is a tracking aid, not a substitute for professional support.
