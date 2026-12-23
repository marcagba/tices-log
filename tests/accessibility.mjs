/* axe-core on the page with entries, in light and dark, on a desktop and a
 * phone; then forced colours and reduced motion. An automated check finds only
 * part of the problems: it doesn't replace trying the keyboard and a screen
 * reader. */
import { axeSource, openTab, SAMPLE } from "./lib.mjs";

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const SIZES = { desktop: { width: 1100, height: 900 }, phone: { width: 375, height: 812 } };

export default async function ({ browser, check, url }) {
  const axe = axeSource();
  for (const colorScheme of ["light", "dark"]) {
    for (const [size, viewport] of Object.entries(SIZES)) {
      const { page } = await openTab(browser, { colorScheme, viewport });
      await page.goto(url);
      await page.setInputFiles("#import-input", SAMPLE);
      await page.waitForTimeout(300);
      await page.evaluate(axe);
      const violations = await page.evaluate(async rules => {
        const result = await window.axe.run(document, { runOnly: rules });
        return result.violations.map(v => `${v.id}: ${v.help}, at ${v.nodes.map(node => node.target.join(" ")).join("; ")}`);
      }, RULES);
      check(`axe: ${colorScheme}, ${size}`, violations.length === 0, violations.join(" | "));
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
