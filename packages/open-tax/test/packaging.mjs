// Checks the package as users get it: run `npm run build` first. Packs the
// tarball, unpacks it into an empty project, and uses it from there.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(packageRoot, "../..");
const packageJson = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function run(command, args, cwd) {
  const done = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  check(done.status === 0, `${command} ${args.join(" ")} failed.\n${done.stdout}\n${done.stderr}`);
  return done.stdout;
}

check(packageJson.bin?.["open-tax"] === "dist/cli.js", "bin.open-tax should be dist/cli.js.");

const project = realpathSync(mkdtempSync(join(tmpdir(), "open-tax-package-")));
try {
  // The build has already run, so prepack is skipped.
  run("npm", ["pack", "--ignore-scripts", "--pack-destination", project], packageRoot);
  const tarball = `open-tax-${packageJson.version}.tgz`;
  check(existsSync(join(project, tarball)), `npm pack did not write ${tarball}.`);
  run("tar", ["-xzf", tarball], project);

  const modules = join(project, "node_modules");
  const installed = join(modules, "open-tax");
  mkdirSync(modules);
  run("mv", ["package", installed], project);
  // The one runtime dependency comes from this checkout, so the test needs no network.
  const ajv = dirname(createRequire(join(packageRoot, "package.json")).resolve("ajv/package.json"));
  symlinkSync(ajv, join(modules, "ajv"));

  for (const file of ["README.md", "CHANGELOG.md", "LICENSE", "NOTICE"]) {
    check(existsSync(join(installed, file)), `The package has no ${file}.`);
  }

  // Every pack of the repository is in the package, file for file, except the template.
  const files = (dir) =>
    readdirSync(dir, { recursive: true }).map(String).filter((name) => statSync(join(dir, name)).isFile()).sort();
  const packs = readdirSync(join(repoRoot, "packs")).filter((id) => !id.startsWith("_")).sort();
  check(!existsSync(join(installed, "packs/_template")), "The package should not hold packs/_template.");
  for (const id of packs) {
    const wanted = files(join(repoRoot, "packs", id));
    const found = existsSync(join(installed, "packs", id)) ? files(join(installed, "packs", id)) : [];
    const missing = wanted.filter((name) => !found.includes(name));
    check(missing.length === 0, `The package lacks packs/${id}: ${missing.join(", ")}`);
  }

  const firstLine = (name) => readFileSync(join(installed, "dist", name), "utf8").split("\n", 1)[0];
  check(firstLine("cli.js") === "#!/usr/bin/env node", "dist/cli.js is missing the node shebang.");
  for (const name of ["index.js", "index.cjs", "index.d.ts", "index.d.cts", "resolve.js", "resolve.cjs"]) {
    check(!firstLine(name).startsWith("#!"), `dist/${name} should not start with a shebang.`);
  }
  for (const name of ["resolve.js", "resolve.cjs"]) {
    const source = readFileSync(join(installed, "dist", name), "utf8");
    check(!/["'](node:)?(fs|path|url)["']/.test(source), `dist/${name} should not need file access.`);
  }

  // The same calls through import and require.
  const body = `
    const same = (left, right, what) => {
      if (JSON.stringify(left) !== JSON.stringify(right)) throw new Error(what + ": " + JSON.stringify(left));
    };
    same(tax.listPacks().map((pack) => pack.id), ${JSON.stringify(packs)}, "listPacks");
    for (const { id } of tax.listPacks()) {
      const checked = tax.validatePack(tax.loadPack(id), { expectedPackId: id });
      same(checked.issues.filter((issue) => issue.level === "error"), [], "validatePack " + id);
    }
    const query = { date: "2025-06-01", treatmentId: "ppn-standard" };
    const [row] = tax.resolveTaxAtDate(tax.loadPack("id"), query);
    same(row.rate.value, "0.11", "resolveTaxAtDate");
    same(pure.resolveTaxAtDate(data, query)[0].versionId, row.versionId, "open-tax/resolve");
    same(Object.keys(tax.getSchemas()), ["regime", "policyDiff", "dictionaryEntry"], "getSchemas");
    if (tax.loadPolicyDiffs("id").length === 0) throw new Error("loadPolicyDiffs");
    if (tax.loadDictionaries("id").length === 0) throw new Error("loadDictionaries");
  `;
  writeFileSync(
    join(project, "use.mjs"),
    `import * as tax from "open-tax";
    import * as pure from "open-tax/resolve";
    import data from "open-tax/packs/id/regime.json" with { type: "json" };
    ${body}`,
  );
  writeFileSync(
    join(project, "use.cjs"),
    `const tax = require("open-tax");
    const pure = require("open-tax/resolve");
    const data = require("open-tax/packs/id/regime.json");
    require("open-tax/schemas/regime.schema.json");
    require("open-tax/package.json");
    ${body}`,
  );
  run(process.execPath, ["use.mjs"], project);
  run(process.execPath, ["use.cjs"], project);

  // The command, through a symlink as npm installs it, outside any checkout.
  const cli = join(installed, "dist/cli.js");
  const bin = join(modules, ".bin");
  mkdirSync(bin);
  symlinkSync(cli, join(bin, "open-tax"));
  check((statSync(cli).mode & 0o111) !== 0, "dist/cli.js is not executable.");
  const command = join(bin, "open-tax");
  check(run(command, ["--version"], project).trim() === packageJson.version, "open-tax --version is wrong.");
  check(run(command, ["--help"], project).includes("open-tax validate [path]"), "open-tax --help is wrong.");
  const rows = JSON.parse(
    run(command, ["resolve", "id", "--date", "2025-06-01", "--treatment", "ppn-standard"], project),
  );
  check(rows[0]?.rate.value === "0.11", "open-tax resolve id is wrong.");
  check(run(command, ["list", "sg"], project).includes("sg-gst-standard"), "open-tax list sg is wrong.");
  check(run(command, ["validate", "id"], project).includes("0 error(s)"), "open-tax validate id failed.");
  check(run(command, [], project).includes("Usage:"), "open-tax alone should print the help outside a checkout.");
  check(run(command, ["validate", repoRoot], project).includes("0 error(s)"), "open-tax validate failed.");

  // From the package folder, validate must reach the checkout and not the copies made by the build.
  const report = JSON.parse(run(process.execPath, ["dist/cli.js", "validate", "--json"], packageRoot));
  check(report.packs > packs.length, "validate read the built copy of the packs instead of the checkout.");
  // npm runs the script in the package folder. A path must still mean the file in packs/, not the copy.
  const npm = run("npm", ["run", "--silent", "validate", "--", "packs/id", "--json"], repoRoot);
  const checkedFiles = JSON.parse(npm).issues.map((item) => item.file);
  check(checkedFiles.length > 0, "npm run validate -- packs/id reported no notes to check.");
  check(
    checkedFiles.every((file) => file.startsWith(join(repoRoot, "packs"))),
    "npm run validate -- packs/id read the built copy.",
  );
} finally {
  rmSync(project, { recursive: true, force: true });
}

console.log("packaging ok");
