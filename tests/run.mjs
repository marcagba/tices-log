#!/usr/bin/env node
/* Runs the tests in a real browser (Chromium, through Playwright):
 *
 *   node tests/run.mjs                 # everything
 *   node tests/run.mjs updates tools   # only these suites
 *   node tests/run.mjs --verbose       # list the checks that pass too
 *
 * Exits with 1 if a check fails, or if a suite stops before its end.
 *
 * Playwright and axe-core are not dependencies of the app, so the repository
 * doesn't declare them. If they are missing:
 *
 *   npm install --no-save playwright axe-core
 *   npx playwright install chromium */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchBrowser, ROOT, startServer } from "./lib.mjs";

// Suites that need a browser get one; the others run without Playwright.
const SUITES = [
  { name: "tools", browser: false },
  { name: "app", browser: true },
  { name: "drafts", browser: true },
  { name: "updates", browser: true },
  { name: "accessibility", browser: true }
];

const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const wanted = args.filter(arg => arg !== "--verbose");
const unknown = wanted.filter(name => !SUITES.some(suite => suite.name === name));
if (unknown.length) {
  console.error(`Unknown suite: ${unknown.join(", ")}. Suites: ${SUITES.map(s => s.name).join(", ")}.`);
  process.exit(2);
}
const suites = SUITES.filter(suite => !wanted.length || wanted.includes(suite.name));

async function runSuite(suite, browser) {
  const tmp = mkdtempSync(join(tmpdir(), "tices-log-"));
  const server = suite.browser ? await startServer(ROOT) : null;
  let passed = 0;
  let failed = 0;
  const check = (name, ok, detail = "") => {
    if (ok) passed++;
    else failed++;
    if (!ok || verbose) console.log(`  ${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  };

  console.log(suite.name);
  try {
    const { default: run } = await import(`./${suite.name}.mjs`);
    await run({ browser, check, tmp, url: server?.url });
  } catch (err) {
    // The checks after this point never ran: that is a failure, not a pass.
    check("suite ran to its end", false, err.stack ?? String(err));
  } finally {
    if (browser) await Promise.all(browser.contexts().map(context => context.close()));
    server?.close();
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`  ${passed} passed${failed ? `, ${failed} FAILED` : ""}`);
  return { passed, failed };
}

const browser = suites.some(suite => suite.browser) ? await launchBrowser() : null;
let passed = 0;
let failed = 0;
for (const suite of suites) {
  const result = await runSuite(suite, suite.browser ? browser : null);
  passed += result.passed;
  failed += result.failed;
}
await browser?.close();

console.log(`\n${passed}/${passed + failed} checks passed${browser ? ` (Chromium ${browser.version()})` : ""}`);
process.exitCode = failed ? 1 : 0;
