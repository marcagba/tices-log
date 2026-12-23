/* axe-core in light and dark, on a desktop and a phone, with entries and each
 * kind of message on screen; then forced colours and reduced motion. An automated check finds only
 * part of the problems: it doesn't replace trying the keyboard and a screen
 * reader. */
import { axeSource, openTab, SAMPLE } from "./lib.mjs";

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const SIZES = { desktop: { width: 1100, height: 900 }, phone: { width: 375, height: 812 } };

export default async function ({ browser, check, url }) {
  const axe = axeSource();
  for (const colorScheme of ["light", "dark"]) {
    for (const [size, viewport] of Object.entries(SIZES)) {
      const { context, page } = await openTab(browser, { colorScheme, viewport });
      // `selectors` must be on screen, or the scan would prove nothing.
      const scan = async (state, ...selectors) => {
        const missing = [];
        for (const selector of selectors) {
          if (!(await page.locator(selector).first().isVisible())) missing.push(`${selector} is not on screen`);
        }
        const violations = await page.evaluate(async rules => {
          const result = await window.axe.run(document, { runOnly: rules });
          return result.violations.map(v => `${v.id}: ${v.help}, at ${v.nodes.map(node => node.target.join(" ")).join("; ")}`);
        }, RULES);
        const problems = [...missing, ...violations];
        check(`axe: ${colorScheme}, ${size}, ${state}`, problems.length === 0, problems.join(" | "));
      };

      // As if an earlier version had run here, for the "Updated to" line.
      await context.addInitScript(() => localStorage.setItem("tices-log/seen-version", "0.0.0"));
      await page.goto(url);
      await page.setInputFiles("#import-input", SAMPLE);
      await page.waitForTimeout(300);
      await page.evaluate(axe);
      await scan("entries and messages", "#entries .entry", "#notice", "#app-update");
      await page.click("#submit-btn");
      await scan("form error", "#form-error");
      await page.locator("#entries .entry .delete").first().click();
      await scan("dialog", "#confirm-dialog");
    }
  }

  const forced = await openTab(browser, { forcedColors: "active" });
  await forced.page.goto(url);
  await forced.page.focus("#f-trigger");
  const outline = await forced.page.$eval("#f-trigger", el => {
    const style = getComputedStyle(el);
    return `${style.outlineStyle} ${style.outlineWidth}`;
  });
  check("forced colours: the focused field has an outline", /^solid [1-9]/.test(outline), outline);

  const scrolling = async options => {
    const { page } = await openTab(browser, options);
    await page.goto(url);
    return page.$eval("html", el => getComputedStyle(el).scrollBehavior);
  };
  check("smooth scrolling by default", (await scrolling({ reducedMotion: "no-preference" })) === "smooth");
  check("no smooth scrolling with reduced motion", (await scrolling({ reducedMotion: "reduce" })) === "auto");
}
