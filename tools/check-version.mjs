#!/usr/bin/env node
/* Checks that every place holding the app's version agrees, and that every
 * file the service worker caches exists. Run before a release:
 *
 *   node tools/check-version.mjs          # versions must agree with each other
 *   node tools/check-version.mjs 0.4.1    # …and equal this one (a leading "v" is fine)
 *
 * A mismatch would let a page load files from another release, or leave an
 * update that never installs, so it fails loudly instead. No dependencies. */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const exists = (file) => existsSync(fileURLToPath(new URL(file, root)));

const html = read("index.html");
const sw = read("sw.js");
const changelog = read("CHANGELOG.md");

const found = [];
const add = (where, value) => found.push({ where, value: value ?? "(missing)" });

add("sw.js VERSION", sw.match(/(?:const|var) VERSION = "([^"]+)"/)?.[1]);
add("index.html <html data-version>", html.match(/<html[^>]*data-version="([^"]+)"/)?.[1]);
const assets = html.match(/(?:href|src)="(?:styles\.css|app\.js)\?v=[^"]+"/g) ?? [];
if (assets.length !== 2) add("index.html styles.css/app.js ?v=", `(expected both, found ${assets.length})`);
for (const attr of assets) {
  const [, file, version] = attr.match(/="([^?]+)\?v=([^"]+)"/);
  add(`index.html ${file}?v=`, version);
}
add("index.html footer", html.match(/What’s new in version ([0-9][^<\s]*)/)?.[1]);
add("CHANGELOG.md latest release", changelog.match(/^## \[(\d+\.\d+\.\d+)\]/m)?.[1]);

const expected = process.argv[2]?.replace(/^v/, "") ?? found[0].value;
const problems = found.filter((f) => f.value !== expected);

// Every file the service worker caches must exist, or installs would fail.
// The list is built as `"styles.css" + Q`, so only the plain names appear here.
const list = sw.match(/(?:const|var) FILES = \[([\s\S]*?)\];/)?.[1] ?? "";
for (const item of list.match(/"[^"]+"/g) ?? []) {
  const file = item.slice(1, -1).split("?")[0];
  if (!exists(file)) problems.push({ where: "sw.js FILES", value: `${file} does not exist` });
}

for (const f of found) console.log(`${f.value === expected ? "ok  " : "FAIL"} ${f.where}: ${f.value}`);
if (problems.length) {
  console.error(`\nVersion check failed (expected ${expected}):`);
  for (const p of problems) console.error(`  - ${p.where}: ${p.value}`);
  process.exit(1);
}
console.log(`\nAll version references agree: ${expected}`);
