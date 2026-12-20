#!/usr/bin/env node
/* Prints the changelog section of a version, as the notes of its GitHub
 * Release, after checking that the changelog is ready for that release:
 *
 *   node tools/release-notes.mjs 0.4.2    # a leading "v" is fine
 *
 * It fails if the version has no section or an empty one, if "Unreleased"
 * still lists changes (they would ship without being described), or if the
 * compare links at the bottom don't include this version. The Release
 * workflow runs it; run it yourself before merging a release PR.
 * No dependencies. */
import { readFileSync } from "node:fs";

const version = process.argv[2]?.replace(/^v/, "");
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("Usage: node tools/release-notes.mjs X.Y.Z");
  process.exit(2);
}

const changelog = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");
const escaped = version.replace(/\./g, "\\.");
const problems = [];

// The text between a "## [name]" heading and the next "## [" heading, or the
// compare links at the bottom ("[Unreleased]: …", "[1.2.3]: …"). Other link
// definitions can sit inside a section.
const section = (name) => {
  const start = changelog.search(new RegExp(`^## \\[${name}\\]`, "m"));
  if (start === -1) return null;
  const body = changelog.slice(start).replace(/^[^\n]*\n/, "");
  const end = body.search(/^## \[|^\[(?:Unreleased|\d+\.\d+\.\d+)\]: /m);
  return (end === -1 ? body : body.slice(0, end)).trim();
};

// Empty "### Added"-style headings don't count as content.
const hasItems = (text) => text.split("\n").some((line) => line.trim() && !/^#{3,} /.test(line));

const unreleased = section("Unreleased");
if (unreleased === null) problems.push('no "## [Unreleased]" section');
else if (hasItems(unreleased)) problems.push(`"Unreleased" still lists changes; move them into ${version}`);

const notes = section(escaped);
if (notes === null) problems.push(`no "## [${version}] - YYYY-MM-DD" section`);
else if (!hasItems(notes)) problems.push(`the ${version} section is empty`);
else if (!new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}$`, "m").test(changelog)) {
  problems.push(`the ${version} heading needs a date: "## [${version}] - YYYY-MM-DD"`);
}

const link = changelog.match(new RegExp(`^\\[${escaped}\\]: (\\S+)$`, "m"))?.[1];
if (!link) problems.push(`no "[${version}]: …" compare link at the bottom`);
if (!new RegExp(`^\\[Unreleased\\]: \\S+/compare/v${escaped}\\.\\.\\.main$`, "m").test(changelog)) {
  problems.push(`the "[Unreleased]" link should compare v${version}...main`);
}

if (problems.length) {
  console.error(`Changelog not ready for ${version}:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
// GitHub shows each line break of a Release as a break, so join the lines
// the changelog wraps at 80 columns back into whole paragraphs and items.
// Code blocks, quotes, tables, headings, list items and hard breaks stay as
// they are.
const fence = /^\s*(?:```|~~~)/;
const lines = [];
let inFence = false;
for (const line of notes.split("\n")) {
  const prev = lines[lines.length - 1];
  const continues = !inFence && !fence.test(line) &&
    line.trim() && !/^\s*(?:#|>|\||[-*+] |\d+\. )/.test(line) &&
    prev?.trim() && !/^\s*(?:#|>|\||```|~~~)/.test(prev) && !/(?: {2}|\\)$/.test(prev);
  if (fence.test(line)) inFence = !inFence;
  if (continues) lines[lines.length - 1] = `${prev} ${line.trimStart()}`;
  else lines.push(line);
}
const unwrapped = lines.join("\n");
console.log(`${unwrapped}\n\n**All changes**: ${link}`);
