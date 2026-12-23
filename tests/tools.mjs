/* The release checks: each mistake they exist for, made on a copy of the
 * repository, must be caught. */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { copySite, VERSION } from "./lib.mjs";

const LINKS = `[Unreleased]: https://example.com/compare/v1.2.3...main
[1.2.3]: https://example.com/compare/v1.2.2...v1.2.3
[1.2.2]: https://example.com/releases/tag/v1.2.2
`;

function changelog({ unreleased = "", heading = "## [1.2.3] - 2026-01-02", notes = "### Fixed\n\n- A bug.", links = LINKS } = {}) {
  return `# Changelog\n\n## [Unreleased]\n\n${unreleased}\n\n${heading}\n\n${notes}\n\n## [1.2.2] - 2026-01-01\n\n- Older.\n\n${links}`;
}

export default async function ({ check, tmp }) {
  copySite(tmp);
  const run = (tool, ...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(tmp, "tools", tool), ...args], { encoding: "utf8", timeout: 30_000 });
    return { status, stdout, stderr };
  };

  // --- check-version.mjs ---------------------------------------------------
  const agreed = run("check-version.mjs");
  check("check-version: the repository passes", agreed.status === 0, agreed.stderr);
  check("check-version: accepts the expected version", run("check-version.mjs", `v${VERSION}`).status === 0);
  check("check-version: refuses another one", run("check-version.mjs", "99.0.0").status === 1);

  // Makes one mistake, runs the check, then puts the file back.
  const mistake = (name, file, from, to, message) => {
    const path = join(tmp, file);
    const original = readFileSync(path, "utf8");
    const edited = original.replace(from, to);
    if (edited === original) throw new Error(`"${name}" changed nothing in ${file}: update this test`);
    writeFileSync(path, edited);
    const { status, stderr } = run("check-version.mjs");
    writeFileSync(path, original);
    check(`check-version: ${name}`, status === 1 && stderr.includes(message), stderr);
  };
  mistake("sw.js has another version", "sw.js", `VERSION = "${VERSION}"`, 'VERSION = "99.0.0"', "expected 99.0.0");
  mistake("sw.js has no version", "sw.js", "VERSION =", "RELEASE =", "found");
  mistake("the page has another version", "index.html", `data-version="${VERSION}"`, 'data-version="99.0.0"', "data-version");
  mistake("a file has another ?v=", "index.html", `app.js?v=${VERSION}`, "app.js?v=99.0.0", "app.js?v=");
  mistake("the footer has another version", "index.html", `new in version ${VERSION}`, "new in version 99.0.0", "footer");
  mistake("the changelog has another version", "CHANGELOG.md", `## [${VERSION}]`, "## [99.0.0]", "CHANGELOG.md");
  mistake("styles.css is cached without ?v=", "sw.js", '"styles.css" + Q', '"styles.css"', "not in sw.js FILES");
  mistake("the page loads a file that isn't cached", "index.html", "</head>", '<link rel="stylesheet" href="print.css" /></head>', "print.css");
  mistake("a cached file doesn't exist", "sw.js", '"icons/icon.svg"', '"icons/icon.svg", "missing.png"', "missing.png does not exist");

  // --- release-notes.mjs ---------------------------------------------------
  const notesFor = (options, version = "1.2.3") => {
    writeFileSync(join(tmp, "CHANGELOG.md"), changelog(options));
    return run("release-notes.mjs", version);
  };
  const notes = notesFor({ notes: "### Fixed\n\n- A line that\n  goes on." });
  check("release-notes: prints the version's section, lines joined",
    notes.status === 0 && notes.stdout.startsWith("### Fixed\n\n- A line that goes on.\n") && !notes.stdout.includes("Older"),
    notes.stdout + notes.stderr);
  const untouched = "```sh\nfirst\nsecond\n```\n\n> one\n> two\n\n[docs]: https://example.com/docs\n\nA hard break  \nstays.";
  check("release-notes: leaves code, quotes, links and hard breaks alone", notesFor({ notes: untouched }).stdout.includes(untouched));
  check("release-notes: empty headings under Unreleased are fine", notesFor({ unreleased: "### Added" }).status === 0);

  const refused = (name, options, message, version) => {
    const { status, stderr } = notesFor(options, version);
    check(`release-notes: refuses ${name}`, status !== 0 && stderr.includes(message), stderr);
  };
  refused("changes left under Unreleased", { unreleased: "- Not moved." }, "still lists changes");
  refused("a heading without a date", { heading: "## [1.2.3]" }, "needs a date");
  refused("a section with headings only", { notes: "### Fixed" }, "is empty");
  refused("a version without a section", {}, "no \"## [9.9.9]", "9.9.9");
  refused("missing compare links", { links: "" }, "compare link");
  refused("something that isn't a version", {}, "Usage", "next");
}
