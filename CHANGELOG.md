# Changelog

All notable changes to the TICES log are listed here, newest first.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/). The app is
live at <https://tices.marcagba.dev>. Up to 0.4.1, each version reached it
when it was merged into `main`. After that, a version reaches it when the
Release workflow publishes it (see "Releasing a version" in the README).

## [Unreleased]

### Added

- A "Release" workflow publishes a version on demand: it checks the version
  and the changelog, tags the release, deploys the site and creates the
  GitHub Release. Merging into `main` no longer publishes anything
  ([#11](https://github.com/marcagba/tices-log/issues/11)).
- `tools/release-notes.mjs` checks that the changelog is ready for a version
  and prints that version's notes.
- The tests are in the repository, in `tests/`. `node tests/run.mjs` runs them
  in a real browser; see "Testing" in the README
  ([#22](https://github.com/marcagba/tices-log/issues/22)).

## [0.4.1] - 2026-12-20

### Fixed

- Right after a new version went online, the app could show a mix of the old
  and new versions (for example the new page with the previous styles, which
  hid the TICES line). Each version is now downloaded and cached as a whole,
  and the page and its files carry the version number, so a page never mixes
  files from two versions
  ([#10](https://github.com/marcagba/tices-log/issues/10)).

### Added

- After an update, a line at the top of the page says which version you're
  on, with a link to what's new. It shows once
  ([#12](https://github.com/marcagba/tices-log/issues/12)).
- If a new version arrives while the app is open, a line offers to reload
  now. Nothing reloads on its own, and an unsaved entry is kept as a draft.
  With the app open in several tabs, the others offer it too once one has
  updated ([#12](https://github.com/marcagba/tices-log/issues/12)).
- The installed app looks for a new version when it comes back to the
  foreground.
- `tools/check-version.mjs` checks that every place holding the version
  agrees, and that every file the app loads is available offline; see
  "Releasing a version" in the README.

## [0.4.0] - 2026-12-20

A calmer, more distinctive look. Nothing changes in how entries are stored,
exported or imported.

### Changed

- New "mist" palette in light and dark: a cool grey-green background and a
  deep lake-blue accent, replacing the cream and grey-teal. All text and
  field borders still meet the contrast minimums.
- The five TICES steps run down a single line in the form, each with its
  letter in large type. The line next to the step you're writing in turns
  the accent colour.
- Your own words, in the form and in the log, are set in Literata, a
  reading typeface; the interface uses Atkinson Hyperlegible Next, designed
  for low-vision legibility. Both are bundled with the app and work offline.
- The log is grouped by day, without cards: each entry shows its time, then
  your answers next to their T, I, C, E, S letters.
- Window of Tolerance shows as a small three-band picture (above, inside,
  below the window) with its full wording.
- Edit and Delete are quiet text buttons. "Clear all" became "Delete all
  entries", at the bottom of the log, away from Export and Import.
- Export and Import buttons drop the ".md" suffix.
- Shorter introduction; the app icon replaces the puzzle emoji in the
  header, and the app icons use the new accent colour.

## [0.3.0] - 2026-12-20

Pull requests [#3](https://github.com/marcagba/tices-log/pull/3),
[#4](https://github.com/marcagba/tices-log/pull/4) and
[#5](https://github.com/marcagba/tices-log/pull/5).

### Added

- The version number is shown at the bottom of the page, with a link to
  this changelog.
- Unsaved entries are kept as a draft: what you type is saved in the
  browser after a short pause, and at once when the app is hidden or
  closed. It comes back on the next visit, with a note above the form.
  A draft of an edit comes back in edit mode; if that entry was deleted
  in the meantime, the draft becomes a new entry.
- A "Discard draft" button clears a new entry being written.

### Accessibility

- The focus ring is now a real outline on `:focus-visible`. The old one was
  a shadow that disappears in Windows High Contrast (forced colors), where
  the only remaining cue was a faint change of border tint.
- Form field borders meet the 3:1 contrast minimum in both themes (they
  were about 1.3:1).
- In dark mode, the primary button uses dark text on the light accent
  (contrast up from 2.2:1 to 7.9:1).
- The page declares `color-scheme: light dark`, so scrollbars, the date
  picker and other native controls follow the theme.
- Screen readers hear one short message for each save, update, deletion
  and search result ("3 of 12 entries match."), instead of the whole log
  being re-read on every keystroke in the search field.
- Edit and Delete buttons say which entry they act on
  ("Delete entry from 12 Mar 2026, 14:05").
- Each field's hint is read with its field (`aria-describedby`).
- The log is a list under a "Your log" heading, with a heading per entry
  and a machine-readable date; the search field sits in a `<search>`
  landmark.
- The skip link now jumps past the form, straight to the log.
- Smooth scrolling is used only when the system doesn't ask for reduced
  motion.

### Changed

- Deleting an entry, deleting everything, or replacing unsaved text asks
  through a confirmation dialog instead of the browser's `confirm()`.
  Cancel is focused by default, the destructive button is red, and Esc
  cancels.
- Import results, import errors and storage problems show in a message
  next to the log, also read out to screen readers, instead of blocking
  `alert()` pop-ups. Errors stay until replaced; confirmations fade after
  10 seconds.
- Saving an empty form shows an error next to the form, tied to the
  Trigger field, and moves focus there.
- On phones and tablets, Export opens the share sheet (save to Files,
  AirDrop, Mail…), which also works from the installed app on iOS.
  Cancelling it does nothing; if sharing fails, the file is downloaded
  instead. Desktop browsers still download directly.
- Text boxes grow with what you write, from 2 up to 12 lines, then
  scroll.
- Entries far off screen are only drawn when you scroll near them, so a
  long log stays fast.

### Fixed

- After deleting an entry, focus moves to the next entry (or to the log
  heading when the log is empty) instead of being lost.
- Clicking Edit on another entry while the form holds unsaved text no
  longer replaces that text without asking.
- When the installed app comes back to the foreground on a form you
  haven't touched, "When" is set to the current time instead of keeping
  the time the app was first opened.

## [0.2.0] - 2026-12-20

Pull request [#2](https://github.com/marcagba/tices-log/pull/2).

### Added

- Installable as an app (PWA) on phones and desktops, with a web app
  manifest, a puzzle-piece icon (including maskable and Apple touch icons)
  and theme colors for light and dark.
- Works offline: a service worker keeps the app's own files cached and
  picks up a new version on the next launch.
- After the first saved entry, the app asks the browser to keep its
  storage, so the log is less likely to be cleared to free space.
- Hosted on GitHub Pages at <https://tices.marcagba.dev>. A dedicated
  subdomain gives the log its own browser origin, so no other page under
  marcagba.dev can read the entries.
- README: installing the app, and deploying to GitHub Pages with a custom
  domain.

### Fixed

- The skip link pointed to an anchor that did not exist.

## [0.1.0] - 2026-12-19

Pull request [#1](https://github.com/marcagba/tices-log/pull/1). First
version.

### Added

- A local-first TICES log for EMDR self-monitoring: Trigger, Image,
  Cognition, Emotion and Sensation, plus an optional reflection (Window of
  Tolerance, what helped), following the sheet by Ashley Russell
  ([emdrbristol.org](https://www.emdrbristol.org/tices-log.html)).
- Add, edit, delete and search entries; everything stays in the browser
  (`localStorage`), with no account and no server.
- Export the log as Markdown, and import Markdown logs back; entries
  already in the log are skipped on import.
- Minimalist, responsive design with light and dark themes, and no build
  step.
- A sample log (`sample-log.md`) and usage notes in the README.

### Security

- A strict Content Security Policy and a no-referrer policy.
- Entries read from storage or from an imported file are checked before
  use, so a corrupted or hostile file can't break the page.
- README: what is stored, where, and what that means for privacy.

### Fixed

- Multi-line answers keep their line breaks through export and import,
  instead of being flattened to " / ".
- An unknown field label such as "constructor" in an imported file is
  ignored, instead of being stored under an "undefined" key.
- Field labels line up with the top of multi-line answers.

[Unreleased]: https://github.com/marcagba/tices-log/compare/v0.4.1...main
[0.4.1]: https://github.com/marcagba/tices-log/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/marcagba/tices-log/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/marcagba/tices-log/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/marcagba/tices-log/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/marcagba/tices-log/releases/tag/v0.1.0
