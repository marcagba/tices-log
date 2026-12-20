#!/usr/bin/env node
/* Checks that every place holding the app's version agrees, and that every
 * file the service worker caches exists. Run before a release:
 *
 *   node tools/check-version.mjs          # versions must agree with each other
 *   node tools/check-version.mjs 0.4.1    # …and equal this one (a leading "v" is fine)
 *
 * It also checks that every file the app loads from its own site (from
 * index.html, styles.css and the manifest) is cached by the service worker
 * under the exact URL it is requested with.
 *
 * A mismatch would let a page load files from another release, leave an
 * update that never installs, or break the app offline, so it fails loudly
 * instead. No dependencies. */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const exists = (file) => existsSync(fileURLToPath(new URL(file, root)));

const html = read("index.html");
const sw = read("sw.js");
const changelog = read("CHANGELOG.md");

const found = [];
const problems = [];
const add = (where, value) => found.push({ where, value: value ?? "(missing)" });

const swVersion = sw.match(/(?:const|let|var) VERSION = "([^"]+)"/)?.[1];
if (!swVersion) problems.push({ where: "sw.js", value: 'no `const VERSION = "x.y.z"` found' });
add("sw.js VERSION", swVersion);
add("index.html <html data-version>", html.match(/<html[^>]*data-version="([^"]+)"/)?.[1]);
const assets = html.match(/(?:href|src)="(?:styles\.css|app\.js)\?v=[^"]+"/g) ?? [];
if (assets.length !== 2) add("index.html styles.css/app.js ?v=", `(expected both, found ${assets.length})`);
for (const attr of assets) {
  const [, file, version] = attr.match(/="([^?]+)\?v=([^"]+)"/);
  add(`index.html ${file}?v=`, version);
}
add("index.html footer", html.match(/What’s new in version ([0-9][^<\s]*)/)?.[1]);
add("CHANGELOG.md latest release", changelog.match(/^## \[(\d+\.\d+\.\d+)\]/m)?.[1]);

const expected = process.argv[2]?.replace(/^v/, "") ?? swVersion ?? found[1].value;
// A missing sw.js VERSION is already reported above, in plainer words.
for (const f of found) if (f.value !== expected && f.value !== "(missing)") problems.push(f);
for (const f of found) if (f.value === "(missing)" && f.where !== "sw.js VERSION") problems.push(f);

// What the service worker caches, as the URLs it puts in the cache. Items are
// written `"name"` or `"name" + Q`, and Q is "?v=" + VERSION.
const list = sw.match(/(?:const|let|var) FILES = \[([\s\S]*?)\];/)?.[1] ?? "";
const cached = new Set();
for (const [, name, q] of list.matchAll(/"([^"]+)"(\s*\+\s*Q\b)?/g)) {
  cached.add(q ? `${name}?v=${swVersion ?? expected}` : name);
  if (!exists(name.split("?")[0])) problems.push({ where: "sw.js FILES", value: `${name} does not exist` });
}

// Everything the app loads from its own site must be in that list, under the
// exact URL it is requested with, or it is missing when offline.
const local = (url) => !/^(?:[a-z]+:|\/\/|#)/i.test(url);
const needs = [];
for (const [tag] of html.matchAll(/<(?:link|script|img)\b[^>]*>/g)) {
  const url = tag.match(/\b(?:href|src)="([^"]+)"/)?.[1];
  if (url && local(url)) needs.push(["index.html", url]);
}
for (const [, url] of read("styles.css").matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
  if (local(url)) needs.push(["styles.css", url]);
}
for (const icon of JSON.parse(read("manifest.webmanifest")).icons ?? []) {
  if (local(icon.src)) needs.push(["manifest.webmanifest", icon.src]);
}
for (const [from, url] of new Map(needs.map(([f, u]) => [`${f} ${u}`, [f, u]])).values()) {
  if (!cached.has(url)) problems.push({ where: `${from} loads ${url}`, value: "not in sw.js FILES" });
}

for (const f of found) console.log(`${f.value === expected ? "ok  " : "FAIL"} ${f.where}: ${f.value}`);
console.log(`${problems.some((p) => p.value === "not in sw.js FILES") ? "FAIL" : "ok  "} ${needs.length} files the app loads are cached`);
if (problems.length) {
  console.error(`\nVersion check failed (expected ${expected}):`);
  for (const p of problems) console.error(`  - ${p.where}: ${p.value}`);
  process.exit(1);
}
console.log(`\nAll version references agree: ${expected}`);
