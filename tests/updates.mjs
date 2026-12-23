/* Offline use, and moving from one release to the next. Releases are
 * simulated on a copy of the site, by changing its version as a real release
 * does. See the comment at the top of sw.js for the rules being tested. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { collectErrors, copySite, fontsLoad, openTab, startServer, VERSION, visibleText } from "./lib.mjs";

const cacheOf = version => `tices-log-${version}`;
const controlled = page => page.waitForFunction(() => navigator.serviceWorker.controller !== null);
const cacheNames = page => page.evaluate(async () => (await caches.keys()).join(", "));
const pageVersion = page => page.evaluate(() => document.documentElement.dataset.version);
const updateText = page => visibleText(page, "#app-update");
const updateButton = (page, label) => page.locator("#app-update button", { hasText: label });

/* The releases found in what the page received: the page itself, its script
 * and its styles, and an icon whose name doesn't change between releases.
 * `releases` marks each file; a page that mixes two gives two versions. */
async function versionsIn(page) {
  const versions = await page.evaluate(async () => {
    const [cache] = await caches.keys();
    const icon = await (await (await caches.open(cache)).match("icons/icon.svg")).text();
    return [
      document.documentElement.dataset.version,
      document.documentElement.dataset.script,
      getComputedStyle(document.documentElement).getPropertyValue("--release").trim().replaceAll('"', ""),
      icon.match(/<!-- release (\S+) -->/)?.[1]
    ];
  });
  return [...new Set(versions)].join(" and ");
}

// Looks for a new version, and waits until it is ready or was refused.
function lookForUpdate(page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
    const worker = registration.installing;
    if (worker) {
      await new Promise(done => worker.addEventListener("statechange", done, { once: true }));
    }
    return registration.waiting ? "ready" : "none";
  });
}

function waitForUpdateLine(page) {
  return page.waitForSelector("#app-update:not([hidden])", { timeout: 5000 }).catch(() => {});
}

export default async function ({ browser, check, tmp, url }) {
  await offline({ browser, check, url });

  const site = join(tmp, "site");
  copySite(site);
  const server = await startServer(site);
  try {
    await releases({ browser, check, site, url: server.url });
  } finally {
    server.close();
  }
}

async function offline({ browser, check, url }) {
  const { context, page, errors } = await openTab(browser);
  // Whether the browser grants persistent storage is its own decision
  // (headless Chromium refuses), so check that the app asks for it.
  await context.addInitScript(() => {
    const persist = navigator.storage.persist.bind(navigator.storage);
    navigator.storage.persist = () => {
      localStorage.setItem("test/persist-asked", "yes");
      return persist();
    };
  });
  await page.goto(url);
  await controlled(page);
  check("first visit: no update line", await page.isHidden("#app-update"));
  check("one cache, named after the version", (await cacheNames(page)) === cacheOf(VERSION), await cacheNames(page));

  const devtools = await context.newCDPSession(page);
  const manifest = await devtools.send("Page.getAppManifest");
  check("the manifest has no errors", manifest.data && manifest.errors.length === 0, JSON.stringify(manifest.errors));
  const { installabilityErrors } = await devtools.send("Page.getInstallabilityErrors");
  check("Chromium finds the app installable", installabilityErrors.length === 0, JSON.stringify(installabilityErrors));

  await page.fill("#f-trigger", "before going offline");
  await page.click("#submit-btn");
  check("the app asks for persistent storage", await page.evaluate(() => localStorage.getItem("test/persist-asked") === "yes"));

  // Without this, the browser's own HTTP cache hides a file missing from the
  // service worker's.
  await devtools.send("Network.clearBrowserCache");
  await context.setOffline(true);
  await page.reload();
  check("offline: the app loads", await page.isVisible("#entry-form"));
  check("offline: styles apply", await page.evaluate(() =>
    getComputedStyle(document.querySelector(".compose")).borderTopLeftRadius === "18px"));
  check("offline: the 3 fonts load", await fontsLoad(page));
  check("offline: entries are still there", (await page.locator("#entries .entry").count()) === 1);
  await page.fill("#f-trigger", "written offline");
  await page.click("#submit-btn");
  check("offline: an entry can be added", (await page.locator("#entries .entry").count()) === 2);
  await context.setOffline(false);

  await page.goto(`${url}sample-log.md`);
  await context.setOffline(true);
  await page.goto(url);
  check("opening the sample file doesn't replace the app", await page.isVisible("#entry-form"));
  check("no errors on the page", errors.length === 0, errors.join(" | "));
}

async function releases({ browser, check, site, url }) {
  const [second, third, fourth] = ["99.0.1", "99.0.2", "99.0.3"];
  const edit = (file, from, to) => {
    const path = join(site, file);
    writeFileSync(path, readFileSync(path, "utf8").replaceAll(from, to));
  };
  const releaseWorker = (from, to) => edit("sw.js", `VERSION = "${from}"`, `VERSION = "${to}"`);
  const releasePage = (from, to) => edit("index.html", from, to);
  // Makes each file say which release it belongs to. See `versionsIn`.
  const originals = Object.fromEntries(["app.js", "styles.css", "icons/icon.svg"]
    .map(file => [file, readFileSync(join(site, file), "utf8")]));
  const releaseFiles = version => {
    const marks = {
      "app.js": `document.documentElement.dataset.script = "${version}";`,
      "styles.css": `:root { --release: "${version}"; }`,
      "icons/icon.svg": `<!-- release ${version} -->`
    };
    for (const [file, mark] of Object.entries(marks)) writeFileSync(join(site, file), `${originals[file]}\n${mark}\n`);
  };
  const checkRuns = async (name, tab, version) => {
    const versions = await versionsIn(tab);
    check(name, versions === version, versions);
  };

  releaseFiles(VERSION);
  const { context, page, errors } = await openTab(browser);
  await page.goto(url);
  await controlled(page);
  await checkRuns("first release: every file belongs to it", page, VERSION);
  await page.fill("#f-trigger", "an entry");
  await page.click("#submit-btn");

  // Right after a deploy, the host can send the new sw.js with the old page.
  releaseWorker(VERSION, second);
  check("new sw.js with the old page: refused", (await lookForUpdate(page)) === "none");
  check("the current version keeps working", (await page.isVisible("#entry-form")) && (await page.isHidden("#app-update")));
  check("no half-filled cache is left", (await cacheNames(page)) === cacheOf(VERSION), await cacheNames(page));

  // The page catches up. A second tab is open on the old version too.
  releasePage(VERSION, second);
  releaseFiles(second);
  check("new sw.js with the new page: ready", (await lookForUpdate(page)) === "ready");
  await waitForUpdateLine(page);
  check("the app offers to reload",
    /A new version is ready/.test(await updateText(page)) && (await updateButton(page, "Reload").isVisible()));
  check("nothing changes until then", (await pageVersion(page)) === VERSION);
  const other = await context.newPage();
  collectErrors(other, errors);
  await other.goto(url);
  await waitForUpdateLine(other);
  check("second tab: offers to reload too", /A new version is ready/.test(await updateText(other)));

  await page.fill("#f-trigger", "typed before reloading");
  await Promise.all([page.waitForEvent("load"), updateButton(page, "Reload").click()]);
  await checkRuns("Reload: every file belongs to the new version", page, second);
  check("Reload: unsaved text is kept", (await page.inputValue("#f-trigger")) === "typed before reloading");
  check("Reload: says which version it is",
    (await updateText(page)).includes(`Updated to version ${second}.`) && (await page.locator("#app-update a", { hasText: "What’s new" }).isVisible()));
  check("Reload: the old cache is gone", (await cacheNames(page)) === cacheOf(second), await cacheNames(page));
  await page.reload();
  check("the version is announced only once", await page.isHidden("#app-update"));

  check("second tab: still on the old version, still offers to reload",
    (await pageVersion(other)) === VERSION && (await updateButton(other, "Reload").isVisible()));
  await Promise.all([other.waitForEvent("load", { timeout: 5000 }).catch(() => {}), updateButton(other, "Reload").click()]);
  await checkRuns("second tab: Reload moves it to the new version", other, second);
  await other.close();

  // "Later", then the app is closed and opened again.
  releaseWorker(second, third);
  releasePage(second, third);
  releaseFiles(third);
  // Chromium also looks for one by itself after a page load, so a new version
  // turning up wouldn't prove that the app asked.
  const asked = await page.evaluate(() => {
    const { prototype } = ServiceWorkerRegistration;
    const { update } = prototype;
    let calls = 0;
    prototype.update = function () {
      calls++;
      return update.call(this);
    };
    document.dispatchEvent(new Event("visibilitychange"));
    prototype.update = update;
    return calls;
  });
  check("coming back to the app looks for a new version", asked === 1, `${asked} requests`);
  await waitForUpdateLine(page);
  await updateButton(page, "Later").focus();
  await page.keyboard.press("Enter");
  check("Later hides the line", await page.isHidden("#app-update"));
  check("Later moves the focus to the title", (await page.evaluate(() => document.activeElement.id)) === "app-title");
  await page.close();
  const relaunched = await context.newPage();
  collectErrors(relaunched, errors);
  await relaunched.goto(url);
  await checkRuns("the next launch runs the new version", relaunched, third);

  // A tab open since a first visit has no earlier version to compare with.
  const first = await openTab(browser);
  await first.page.goto(url);
  await controlled(first.page);
  check("first visit: the first install is not an update", await first.page.isHidden("#app-update"));
  releaseWorker(third, fourth);
  releasePage(third, fourth);
  releaseFiles(fourth);
  await lookForUpdate(first.page);
  await waitForUpdateLine(first.page);
  check("first visit: the next version is offered", /A new version is ready/.test(await updateText(first.page)));

  errors.push(...first.errors);
  check("no errors during updates", errors.length === 0, errors.join(" | "));
}
