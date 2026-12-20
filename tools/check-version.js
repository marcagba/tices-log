#!/usr/bin/env node
/* Checks that every place holding the app's version agrees, and that every
 * file the service worker caches exists. Run before a release:
 *
 *   node tools/check-version.js
 *
 * A mismatch would let a page load files from another release, or leave an
 * update that never installs, so it fails loudly instead. No dependencies. */
"use strict";
var fs = require("fs");
var path = require("path");

var root = path.join(__dirname, "..");
function read(file) { return fs.readFileSync(path.join(root, file), "utf8"); }

var html = read("index.html");
var sw = read("sw.js");
var changelog = read("CHANGELOG.md");

var found = [];
function add(where, value) { found.push({ where: where, value: value || "(missing)" }); }

add("sw.js VERSION", (sw.match(/var VERSION = "([^"]+)"/) || [])[1]);
add("index.html <html data-version>", (html.match(/<html[^>]*data-version="([^"]+)"/) || [])[1]);
var assets = html.match(/(?:href|src)="(?:styles\.css|app\.js)\?v=[^"]+"/g) || [];
if (assets.length !== 2) add("index.html styles.css/app.js ?v=", "(expected both, found " + assets.length + ")");
assets.forEach(function (a) {
  add("index.html " + a.replace(/^(?:href|src)="|\?v=.*$/g, "") + "?v=", a.match(/\?v=([^"]+)"/)[1]);
});
add("index.html footer", (html.match(/What’s new in version ([0-9][^<\s]*)/) || [])[1]);
add("CHANGELOG.md latest release", (changelog.match(/^## \[(\d+\.\d+\.\d+)\]/m) || [])[1]);

var expected = process.argv[2] ? process.argv[2].replace(/^v/, "") : found[0].value;
var problems = found.filter(function (f) { return f.value !== expected; });

// Every file the service worker caches must exist, or installs would fail.
var list = (sw.match(/var FILES = \[([\s\S]*?)\];/) || [])[1] || "";
(list.match(/"[^"]+"/g) || []).forEach(function (item) {
  // The list is built as `"styles.css" + Q`, so only the plain names appear here.
  var file = item.slice(1, -1).split("?")[0];
  if (!fs.existsSync(path.join(root, file))) problems.push({ where: "sw.js FILES", value: file + " does not exist" });
});

found.forEach(function (f) { console.log((f.value === expected ? "ok   " : "FAIL ") + f.where + ": " + f.value); });
if (problems.length) {
  console.error("\nVersion check failed (expected " + expected + "):");
  problems.forEach(function (p) { console.error("  - " + p.where + ": " + p.value); });
  process.exit(1);
}
console.log("\nAll version references agree: " + expected);
