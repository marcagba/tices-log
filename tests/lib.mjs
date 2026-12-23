/* What the test suites share: loading Playwright and axe-core, a static
 * server, and copies of the site that a test can edit. */
import { cpSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const SAMPLE = join(ROOT, "sample-log.md");

// The version being tested, so that a release doesn't break the tests.
export const VERSION = readFileSync(join(ROOT, "sw.js"), "utf8").match(/ VERSION = "([^"]+)"/)[1];

// `require` rather than `import`: it also finds packages installed globally
// (NODE_PATH), as in Claude Code's cloud sessions.
const require = createRequire(import.meta.url);

function load(name, file = name) {
  try {
    return require.resolve(file);
  } catch {
    throw new Error(`${name} is not installed. Run: npm install --no-save playwright axe-core`);
  }
}

export async function launchBrowser() {
  try {
    return await require(load("playwright")).chromium.launch();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

export function axeSource() {
  return readFileSync(load("axe-core", "axe-core/axe.min.js"), "utf8");
}

/* A tab in its own profile. The language is fixed because the tests read
 * dates, and motion is reduced because a click can miss a button while the
 * page is still scrolling smoothly. `errors` collects uncaught errors and console errors, which include
 * anything the CSP blocks. */
export async function openTab(browser, options = {}) {
  const context = await browser.newContext({
    locale: "en-US",
    reducedMotion: "reduce",
    viewport: { width: 1100, height: 900 },
    ...options
  });
  const page = await context.newPage();
  return { context, page, errors: collectErrors(page) };
}

export function collectErrors(page, errors = []) {
  page.on("pageerror", err => errors.push(err.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  return errors;
}

// The text people can see: "" while the element is hidden.
export async function visibleText(page, selector) {
  return (await page.isVisible(selector)) ? page.textContent(selector) : "";
}

export function fontsLoad(page) {
  return page.evaluate(async () => {
    const fonts = [...document.fonts];
    await Promise.allSettled(fonts.map(font => font.load()));
    return fonts.length === 3 && fonts.every(font => font.status === "loaded");
  });
}

const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2"
};

/* Serves a folder on a free port. Like GitHub Pages, it lets the browser
 * cache everything for 10 minutes, which is what once mixed two releases. */
export async function startServer(root) {
  const base = resolve(root);
  const server = createServer((req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
      const file = join(base, path.endsWith("/") ? `${path}index.html` : path);
      if (!file.startsWith(base + sep)) throw new Error("outside the site");
      const body = readFileSync(file);
      res.writeHead(200, {
        "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
        "Cache-Control": "max-age=600"
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://localhost:${server.address().port}/`,
    close() {
      server.close();
      server.closeAllConnections();
    }
  };
}

// The repository without its history or installed packages.
export function copySite(to) {
  cpSync(ROOT, to, {
    recursive: true,
    filter: source => !/^(?:\.git|node_modules)(?:[\\/]|$)/.test(relative(ROOT, source))
  });
}
