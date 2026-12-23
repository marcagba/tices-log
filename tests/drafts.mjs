/* The unsaved entry kept as a draft, the date refreshed when the app comes
 * back, and long logs. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openTab, SAMPLE } from "./lib.mjs";

const DRAFT = "tices-log/draft";
const ENTRIES = "tices-log/entries";
const DRAFT_SAVED = 600; // ms: the app stores a draft after a 400 ms pause

export default async function ({ browser, check, tmp, url }) {
  const { page, errors } = await openTab(browser);
  const draft = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), DRAFT);
  const value = id => page.inputValue(id);
  const editButtons = page.locator("#entries .entry .edit");
  await page.goto(url);

  // --- Text areas grow -----------------------------------------------------
  const height = () => page.$eval("#f-trigger", el => el.getBoundingClientRect().height);
  const empty = await height();
  await page.fill("#f-trigger", "1\n2\n3\n4\n5\n6");
  const six = await height();
  await page.fill("#f-trigger", Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n"));
  const thirty = await height();
  check("a text area grows with its content", six > empty + 60, `${empty} to ${six}px`);
  check("up to a limit", thirty > six && thirty < six * 2.5, `${thirty}px`);
  await page.click("#discard-draft");

  // --- Keep, restore, discard ----------------------------------------------
  await page.fill("#f-trigger", "Started typing on the bus");
  await page.fill("#f-emotion", "Uneasy");
  check("Discard appears while typing", await page.isVisible("#discard-draft"));
  await page.waitForTimeout(DRAFT_SAVED);
  check("the draft is stored after a pause", (await draft())?.trigger === "Started typing on the bus");
  await page.reload();
  check("the draft is restored after a reload",
    (await value("#f-trigger")) === "Started typing on the bus" && (await value("#f-emotion")) === "Uneasy");
  check("a note above the form explains it", (await page.isVisible("#draft-note")) && (await page.isHidden("#notice")));
  await page.waitForTimeout(150);
  check("it is announced", /Restored the entry/.test(await page.textContent("#announcer")));
  check("a restored draft can be discarded", await page.isVisible("#discard-draft"));

  await page.fill("#f-image", "typed right before leaving");
  await page.goto("about:blank");
  await page.goto(url);
  check("the draft is stored when leaving the page", (await value("#f-image")) === "typed right before leaving");

  await page.click("#discard-draft");
  check("Discard empties the form", (await value("#f-trigger")) === "" && (await value("#f-image")) === "");
  check("Discard removes the stored draft", (await draft()) === null);
  check("Discard hides itself and focuses Trigger",
    (await page.isHidden("#discard-draft")) && (await page.evaluate(() => document.activeElement.id)) === "f-trigger");

  await page.fill("#f-trigger", "will be saved");
  await page.waitForTimeout(DRAFT_SAVED);
  await page.click("#submit-btn");
  check("saving removes the draft", (await draft()) === null);
  await page.reload();
  check("nothing is restored after saving", (await value("#f-trigger")) === "" && (await page.isHidden("#draft-note")));

  // --- Draft of an edit ----------------------------------------------------
  await page.setInputFiles("#import-input", SAMPLE);
  await page.waitForTimeout(200);
  const before = await page.locator("#entries .entry").count();
  await editButtons.first().click();
  await page.fill("#f-emotion", "Unease, low mood, tired");
  await page.waitForTimeout(DRAFT_SAVED);
  await page.reload();
  check("an unfinished edit comes back as an edit",
    (await page.textContent("#submit-btn")) === "Update entry" && (await page.isVisible("#cancel-edit")) && (await page.isHidden("#discard-draft")));
  await page.click("#submit-btn");
  check("saving it updates the same entry",
    (await page.locator("#entries .entry").count()) === before && (await page.textContent("#entries")).includes("low mood, tired"));

  await editButtons.first().click();
  await page.fill("#f-emotion", "orphan edit");
  await page.waitForTimeout(DRAFT_SAVED);
  await page.evaluate(([draftKey, entriesKey]) => {
    const { id } = JSON.parse(localStorage.getItem(draftKey));
    const others = JSON.parse(localStorage.getItem(entriesKey)).filter(entry => entry.id !== id);
    localStorage.setItem(entriesKey, JSON.stringify(others));
  }, [DRAFT, ENTRIES]);
  await page.reload();
  check("the edit of a deleted entry comes back as a new entry",
    (await page.textContent("#submit-btn")) === "Save entry" && (await value("#f-emotion")) === "orphan edit");
  await page.click("#discard-draft");

  // --- Coming back to the app ----------------------------------------------
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.evaluate(() => { document.getElementById("f-datetime").value = "2020-01-01T08:00"; });
  await comeBack();
  check("an untouched form gets the current time", (await value("#f-datetime")) !== "2020-01-01T08:00");
  await page.fill("#f-datetime", "2020-01-01T08:00");
  await comeBack();
  check("a time the person set is left alone", (await value("#f-datetime")) === "2020-01-01T08:00");
  await page.click("#discard-draft");

  // --- Long logs -----------------------------------------------------------
  // Entries off screen aren't rendered until needed; the keyboard must still
  // reach them all.
  const many = join(tmp, "many.md");
  writeFileSync(many, Array.from({ length: 40 }, (_, i) =>
    `## 2025-03-${String(i % 28 + 1).padStart(2, "0")} ${String(i % 24).padStart(2, "0")}:00\n\n- **Trigger:** item ${i}\n`).join("\n"));
  await page.evaluate(key => localStorage.removeItem(key), ENTRIES);
  await page.reload();
  await page.setInputFiles("#import-input", many);
  await page.waitForTimeout(300);
  check("off-screen entries are rendered on demand",
    (await page.$eval(".entry-item", el => getComputedStyle(el).contentVisibility)) === "auto");
  await page.focus("#import-btn");
  let reached = 0;
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => document.activeElement.matches(".entry .edit, .entry .delete"))) reached++;
  }
  check("Tab reaches the 80 buttons of 40 entries", reached === 80, `${reached} reached`);
  check("the last one is rendered", await page.evaluate(() => document.activeElement.getBoundingClientRect().height > 0));

  check("no errors on the page", errors.length === 0, errors.join(" | "));
}
