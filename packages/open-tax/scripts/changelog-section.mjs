import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Print the CHANGELOG section of a version, for the release notes. Fails when
// there is none, or when it still says unreleased. A pre-release such as
// 0.2.0-rc.1 uses the section of 0.2.0, which may still say so.
const version = process.argv[2];
if (!version) throw new Error("Usage: node scripts/changelog-section.mjs <version>");

const path = join(dirname(fileURLToPath(import.meta.url)), "../../../CHANGELOG.md");
const sections = readFileSync(path, "utf8").split(/^## /m).slice(1);
const find = (wanted) => sections.find((section) => section.split(/\s/, 1)[0] === wanted);
const [base] = version.split("-");
const section = find(version) ?? find(base);
if (!section) throw new Error(`CHANGELOG.md has no section "## ${version}".`);

const heading = section.split("\n", 1)[0];
if (version === base && /unreleased/i.test(heading)) {
  throw new Error(`Replace "unreleased" in "## ${heading}" with the release date first.`);
}
console.log(section.slice(heading.length).trim());
