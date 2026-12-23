/* The log itself: adding, editing and deleting entries, search, Markdown
 * export and import, dialogs, hostile input, and phones. */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { fontsLoad, openTab, ROOT, SAMPLE, visibleText } from "./lib.mjs";

const { devices } = createRequire(import.meta.url)("playwright");
const ENTRIES = "tices-log/entries";

export default async function ({ browser, check, tmp, url }) {
  const { context, page, errors } = await openTab(browser);
  const nativeDialogs = [];
  page.on("dialog", dialog => { nativeDialogs.push(dialog.message()); dialog.accept(); });

  const count = () => page.locator("#entries .entry").count();
  const notice = () => visibleText(page, "#notice");
  const focusedId = () => page.evaluate(() => document.activeElement.id);
  const dialogOpen = () => page.evaluate(() => document.getElementById("confirm-dialog").open);
  const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), ENTRIES);
  async function answer(choice) {
    await page.click(`#confirm-dialog button[value="${choice}"]`);
    await page.waitForTimeout(80);
  }
  async function importFile(path) {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click("#import-btn")]);
    await chooser.setFiles(path);
    await page.waitForTimeout(200);
  }
  async function startOver() {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  }

  await page.goto(url);
  check("loads with the empty state", (await page.isVisible("#empty-state")) && (await count()) === 0);
  check("date and time are filled in", (await page.inputValue("#f-datetime")).length === 16);

  // --- Form errors ---------------------------------------------------------
  await page.click("#submit-btn");
  check("empty submit shows the inline error", await page.isVisible("#form-error"));
  check("empty submit focuses Trigger", (await focusedId()) === "f-trigger");
  check("the error is linked to Trigger",
    (await page.getAttribute("#f-trigger", "aria-describedby")).includes("form-error") &&
    (await page.getAttribute("#f-trigger", "aria-invalid")) === "true");
  await page.locator("#f-trigger").pressSequentially("x");
  check("typing clears the error",
    (await page.isHidden("#form-error")) && (await page.getAttribute("#f-trigger", "aria-invalid")) === null);

  // --- Add, edit, keep -----------------------------------------------------
  await page.fill("#f-datetime", "2026-06-22T09:15");
  await page.fill("#f-trigger", "Email marked urgent");
  await page.fill("#f-image", "Their name in my inbox");
  await page.fill("#f-cognition", "I must have done something wrong");
  await page.fill("#f-emotion", "Anxious, tense");
  await page.fill("#f-sensation", "Shoulders tight\nheart racing");
  await page.click(".reflection summary");
  await page.selectOption("#f-window", "Outside");
  await page.fill("#f-reflection", "Five slow breaths");
  await page.click("#submit-btn");
  check("entry added", (await count()) === 1);
  const shown = await page.textContent("#entries");
  const expected = ["Email marked urgent", "Their name", "done something wrong", "Anxious", "heart racing", "Outside", "Five slow breaths"];
  check("every field is shown", expected.every(text => shown.includes(text)));
  check("form is empty after saving", (await page.inputValue("#f-trigger")) === "");
  await page.waitForTimeout(120);
  check("saving is announced", (await page.textContent("#announcer")) === "Entry saved.");

  await page.click("#entries .entry .edit");
  check("Edit loads the values",
    (await page.inputValue("#f-trigger")) === "Email marked urgent" && (await page.inputValue("#f-window")) === "Outside");
  await page.fill("#f-emotion", "Anxious, ashamed");
  await page.click("#submit-btn");
  check("an edit updates the entry in place", (await count()) === 1 && (await page.textContent("#entries")).includes("ashamed"));

  await page.reload();
  check("entries survive a reload", (await count()) === 1);

  // --- Import and search ---------------------------------------------------
  await importFile(SAMPLE);
  check("importing the sample adds 3 entries", (await count()) === 4, await notice());
  check("the import result is shown", /Imported 3 entries/.test(await notice()));
  await importFile(SAMPLE);
  check("importing it again skips the duplicates", (await count()) === 4 && /3 duplicates skipped/.test(await notice()), await notice());

  await page.fill("#search", "braked");
  check("search filters", (await count()) === 1);
  await page.waitForTimeout(650);
  check("the search result is announced", (await page.textContent("#announcer")) === "1 of 4 entries match.");
  await page.fill("#search", "zzz-nothing");
  check("a search without a match says so", (await count()) === 0 && (await page.textContent("#empty-state")).includes("No entries match"));
  await page.fill("#search", "");

  // --- Export, and back in -------------------------------------------------
  // Values that look like Markdown must come back as they were typed.
  await page.fill("#f-datetime", "2026-06-24T07:00");
  await page.fill("#f-trigger", "Line one\n- **Image:** fake field\n## fake heading\n---\nlast line");
  await page.click("#submit-btn");
  await page.fill("#f-datetime", "2026-06-24T08:00");
  await page.fill("#f-trigger", "Second entry");
  await page.click("#submit-btn");
  const undated = join(tmp, "undated.md");
  writeFileSync(undated, "## Undated\n\n- **Trigger:** No idea when\n");
  await importFile(undated);
  check("7 entries before the export, one without a date",
    (await count()) === 7 && (await stored()).filter(entry => entry.datetime === "").length === 1);

  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#export-btn")]);
  const exported = join(tmp, "export.md");
  await download.saveAs(exported);
  check("export file name", /^tices-log-\d{4}-\d{2}-\d{2}\.md$/.test(download.suggestedFilename()), download.suggestedFilename());
  check("export has 7 entries", (readFileSync(exported, "utf8").match(/^## /gm) ?? []).length === 7);
  check("export is confirmed", /Exported 7 entries/.test(await notice()));

  const comparable = entries => JSON.stringify(entries
    .map(entry => Object.entries(entry).filter(([key, value]) => key !== "id" && value).sort())
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
  const before = comparable(await stored());
  await startOver();
  await importFile(exported);
  const after = comparable(await stored());
  check("export then import loses nothing", after === before, after === before ? "" : `${before} became ${after}`);

  // --- Hostile input -------------------------------------------------------
  const attack = () => page.evaluate(() => window.__xss);
  await page.fill("#f-trigger", '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>');
  await page.click("#submit-btn");
  await page.waitForTimeout(200);
  check("HTML typed in the form stays text",
    (await attack()) === undefined && (await page.locator("#entries img, #entries script").count()) === 0);
  const hostile = join(tmp, "hostile.md");
  writeFileSync(hostile, [
    "## <img src=x onerror=window.__xss=3>",
    "- **Trigger:** <svg onload=window.__xss=4>",
    "- **Window of Tolerance:** <b onmouseover=window.__xss=5>x</b>",
    "- **__proto__:** polluted",
    "- **constructor:** polluted",
    "## 2026-01-01 10:00",
    "- **Trigger:** [click](javascript:window.__xss=6)"
  ].join("\n"));
  await importFile(hostile);
  check("a hostile file stays text",
    (await attack()) === undefined && (await page.locator("#entries img, #entries svg, #entries b, #entries a").count()) === 0);
  check("a hostile file causes no error", errors.length === 0, errors.join(" | "));
  check("unknown labels are not stored", !/polluted|"undefined"/.test(JSON.stringify(await stored())));

  // --- Deleting ------------------------------------------------------------
  await startOver();
  await importFile(SAMPLE);
  const deleteButtons = page.locator("#entries .entry .delete");
  await deleteButtons.first().click();
  check("Delete asks first", await dialogOpen());
  check("Cancel has the focus", (await page.evaluate(() => document.activeElement.value)) === "cancel");
  check("the dialog names the entry", (await page.textContent("#confirm-message")).includes("Jun 23"));
  await answer("cancel");
  check("Cancel keeps the entry", (await count()) === 3 && !(await dialogOpen()));
  await deleteButtons.first().click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(80);
  check("Escape keeps the entry", (await count()) === 3 && !(await dialogOpen()));
  check("Escape gives the focus back to Delete", await page.evaluate(() => document.activeElement.classList.contains("delete")));
  // From the most recent: June 23 at 8:05, June 22 at 19:40, June 22 at 9:15.
  const focusedEntry = () => page.evaluate(() =>
    document.activeElement.classList.contains("entry-when") ? document.activeElement.textContent : "");
  await deleteButtons.nth(1).click();
  await answer("confirm");
  check("confirming removes the entry", (await count()) === 2);
  check("focus moves to the next entry", (await focusedEntry()).includes("9:15"), await focusedEntry());
  await deleteButtons.last().click();
  await answer("confirm");
  check("deleting the last one focuses the previous one",
    (await count()) === 1 && (await focusedEntry()).includes("8:05"), await focusedEntry());

  await page.click("#clear-btn");
  check("Delete all asks first", (await dialogOpen()) && (await page.textContent("#confirm-title")) === "Delete all 1 entry?");
  await answer("confirm");
  check("Delete all empties the log", (await count()) === 0 && (await page.isVisible("#empty-state")));
  check("focus moves to the log heading", (await focusedId()) === "log-heading");
  await page.click("#export-btn");
  check("exporting an empty log explains why it can't", /no entries to export/.test(await notice()));

  // --- Unsaved text isn't replaced silently --------------------------------
  await importFile(SAMPLE);
  const editButtons = page.locator("#entries .entry .edit");
  await page.fill("#f-trigger", "half-written new entry");
  await editButtons.first().click();
  check("Edit with unsaved text asks first", (await dialogOpen()) && (await page.textContent("#confirm-title")).includes("Discard"));
  await answer("cancel");
  check("Cancel keeps the unsaved text", (await page.inputValue("#f-trigger")) === "half-written new entry");
  await editButtons.first().click();
  await answer("confirm");
  check("confirming loads the entry", (await page.inputValue("#f-trigger")) === "Woke up from an unsettling dream");
  await editButtons.nth(1).click();
  check("switching entries without changes doesn't ask",
    !(await dialogOpen()) && (await page.inputValue("#f-trigger")).includes("braked"));
  await page.click("#cancel-edit");
  check("Cancel edit empties the form, ready for a new entry",
    (await page.inputValue("#f-trigger")) === "" && (await page.textContent("#submit-btn")) === "Save entry");

  check("no native alert or confirm", nativeDialogs.length === 0, nativeDialogs.join(" | "));
  check("no errors on the page", errors.length === 0, errors.join(" | "));

  // --- Content Security Policy ---------------------------------------------
  const policy = await openTab(browser);
  await policy.page.goto(url);
  const blocked = await policy.page.evaluate(async () => {
    const directives = [];
    document.addEventListener("securitypolicyviolation", event => directives.push(event.effectiveDirective));
    const inline = document.createElement("script");
    inline.textContent = "window.__inline = true";
    document.head.append(inline);
    await fetch("https://example.invalid/").catch(() => {});
    new Image().src = "https://example.invalid/pixel.png";
    await new Promise(done => setTimeout(done, 200));
    return { directives: directives.sort().join(", "), inline: window.__inline };
  });
  check("the CSP blocks an inline script", blocked.inline === undefined && blocked.directives.includes("script-src-elem"), blocked.directives);
  check("the CSP blocks requests to other sites",
    blocked.directives.includes("connect-src") && blocked.directives.includes("img-src"), blocked.directives);

  // --- Storage that fails, or is damaged -----------------------------------
  const full = await openTab(browser);
  await full.page.goto(url);
  await full.page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  });
  await full.page.fill("#f-trigger", "does not fit");
  await full.page.click("#submit-btn");
  check("full storage: the person is warned", /Couldn’t save/.test(await visibleText(full.page, "#notice")));

  const damaged = await context.newPage();
  const damagedErrors = [];
  damaged.on("pageerror", err => damagedErrors.push(err.message));
  await damaged.goto(url);
  await damaged.evaluate(key => localStorage.setItem(key, JSON.stringify(
    [null, 5, { datetime: 42, trigger: { x: 1 }, emotion: "ok", id: 7 }, "text"])), ENTRIES);
  await damaged.reload();
  check("damaged storage is tolerated",
    damagedErrors.length === 0 && (await damaged.locator("#entries .entry").count()) === 1, damagedErrors.join(" | "));

  // --- Phone: export goes through the share sheet --------------------------
  const phone = await openTab(browser, devices["iPhone 13"]);
  await phone.page.addInitScript(() => {
    window.__shared = [];
    navigator.canShare = data => !!data?.files?.length;
    navigator.share = data => {
      window.__shared.push(data.files[0].name);
      return window.__refuse ? Promise.reject(new DOMException("refused", window.__refuse)) : Promise.resolve();
    };
  });
  let downloaded = false;
  phone.page.on("download", () => { downloaded = true; });
  await phone.page.goto(url);
  await phone.page.setInputFiles("#import-input", SAMPLE);
  await phone.page.waitForTimeout(300);
  await phone.page.click("#export-btn");
  await phone.page.waitForTimeout(300);
  const shared = await phone.page.evaluate(() => window.__shared);
  check("phone: export opens the share sheet", shared.length === 1 && shared[0].endsWith(".md") && !downloaded, shared.join(", "));
  check("phone: export is confirmed", /Exported 3 entries/.test(await visibleText(phone.page, "#notice")));
  await phone.page.evaluate(() => { window.__refuse = "AbortError"; document.getElementById("notice").hidden = true; });
  await phone.page.click("#export-btn");
  await phone.page.waitForTimeout(300);
  check("phone: dismissing the share sheet does nothing", !downloaded && (await phone.page.isHidden("#notice")));
  await phone.page.evaluate(() => { window.__refuse = "NotAllowedError"; });
  await phone.page.click("#export-btn");
  await phone.page.waitForTimeout(300);
  check("phone: if sharing fails, the file is downloaded", downloaded && /Exported 3 entries/.test(await visibleText(phone.page, "#notice")));
  check("phone: no horizontal scroll", await phone.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  // --- Opened as a file ----------------------------------------------------
  const file = await openTab(browser);
  await file.page.goto(pathToFileURL(join(ROOT, "index.html")).href);
  await file.page.fill("#f-trigger", "from a file");
  await file.page.click("#submit-btn");
  check("file://: an entry can be added", (await file.page.locator("#entries .entry").count()) === 1);
  check("file://: the 3 fonts load", await fontsLoad(file.page));
  check("file://: no errors", file.errors.length === 0, file.errors.join(" | "));
}
