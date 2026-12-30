import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDirectRun, main, runCli } from "../src/cli.js";
import type { ValidationResult } from "../src/types.js";
import { exampleRegime } from "./fixtures.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "../../..");
const cliSource = join(here, "../src/cli.ts");
const regimePath = join(repoRoot, "packs/id/regime.json");
const packageVersion = (
  JSON.parse(readFileSync(join(here, "../package.json"), "utf8")) as { version: string }
).version;

function capture(run: () => ValidationResult): {
  result: ValidationResult;
  logs: string[];
  errs: string[];
} {
  const logs: string[] = [];
  const errs: string[] = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (...args: unknown[]) => {
    logs.push(args.map((item) => String(item)).join(" "));
  };
  console.error = (...args: unknown[]) => {
    errs.push(args.map((item) => String(item)).join(" "));
  };
  try {
    return { result: run(), logs, errs };
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
}

function summary(logs: string[]): string {
  return logs.at(-1) ?? "";
}

function runProcess(script: string, args: string[], cwd = repoRoot) {
  return spawnSync(process.execPath, ["--import", "tsx", script, ...args], {
    cwd,
    encoding: "utf8",
  });
}

test("the test runner is not a direct CLI run", () => {
  assert.equal(isDirectRun(), false);
  assert.equal(isDirectRun(undefined), false);
});

test("isDirectRun follows symlinks to the CLI file", () => {
  const dir = mkdtempSync(join(tmpdir(), "open-tax-cli-"));
  const link = join(dir, "open-tax");
  const relativeLink = join(dir, "linked-cli.ts");
  symlinkSync(cliSource, link);
  symlinkSync(relative(dir, cliSource), relativeLink);
  try {
    const moduleUrl = pathToFileURL(cliSource).href;
    assert.equal(isDirectRun(link, moduleUrl), true);
    assert.equal(isDirectRun(cliSource, moduleUrl), true);
    assert.equal(isDirectRun(relativeLink, moduleUrl), true);
    assert.equal(isDirectRun(link, import.meta.url), false);
    assert.equal(isDirectRun(join(dir, "missing"), moduleUrl), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("help and version flags", () => {
  for (const argv of [["--help"], ["-h"], ["help"], ["validate", "--help"]]) {
    const captured = capture(() => runCli(argv));
    assert.equal(captured.result.valid, true, argv.join(" "));
    assert.match(captured.logs.join("\n"), /open-tax validate \[path\]/);
    assert.match(captured.logs.join("\n"), /--date <date>/);
    assert.match(captured.logs.join("\n"), /not a filing position/);
    assert.equal(captured.errs.length, 0);
  }

  for (const argv of [["--version"], ["-v"], ["validate", "-v"]]) {
    const captured = capture(() => runCli(argv));
    assert.equal(captured.result.valid, true, argv.join(" "));
    assert.deepEqual(captured.logs, [packageVersion]);
    assert.equal(captured.errs.length, 0);
  }
});

test("main() with no arguments validates the repository from the working directory", () => {
  const previous = process.cwd();
  try {
    process.chdir(join(repoRoot, "packs/id"));
    const captured = capture(() => main([]));
    assert.equal(captured.result.valid, true, captured.logs.join("\n"));
    assert.match(summary(captured.logs), /Validated (?:[2-9]|[1-9]\d+) pack\(s\), 0 error\(s\)/);
    assert.ok(captured.result.issues);
  } finally {
    process.chdir(previous);
  }
});

test("validate accepts a repository root, a pack folder, and regime.json", () => {
  const targets = [
    repoRoot,
    join(repoRoot, "packs/id"),
    regimePath,
    join(repoRoot, "packs/_template"),
  ];
  for (const target of targets) {
    const captured = capture(() => runCli(["validate", target]));
    assert.equal(captured.result.valid, true, `${target}\n${captured.logs.join("\n")}`);
    assert.match(summary(captured.logs), /0 error\(s\)/);
  }

  const repository = capture(() => runCli(["validate", repoRoot]));
  assert.match(summary(repository.logs), /Validated (?:[2-9]|[1-9]\d+) pack\(s\)/);
  const onePack = capture(() => runCli(["validate", join(repoRoot, "packs/id")]));
  assert.match(summary(onePack.logs), /Validated 1 pack\(s\)/);
});

test("validate rejects a missing path, a non-pack file, and extra arguments", () => {
  const missing = capture(() => runCli(["validate", join(repoRoot, "packs/missing")]));
  assert.equal(missing.result.valid, false);
  assert.match(missing.errs.join("\n"), /Path not found:/);

  const readme = capture(() => runCli(["validate", join(repoRoot, "README.md")]));
  assert.equal(readme.result.valid, false);
  assert.match(readme.errs.join("\n"), /regime\.json/);

  const extra = capture(() => runCli(["validate", repoRoot, "packs/id"]));
  assert.equal(extra.result.valid, false);
  assert.match(extra.errs.join("\n"), /at most one path/);

  const unknown = capture(() => runCli(["validate", "--date", "2025-01-01"]));
  assert.equal(unknown.result.valid, false);
  assert.match(unknown.errs.join("\n"), /Unknown option --date/);

  const dir = mkdtempSync(join(tmpdir(), "open-tax-bad-pack-"));
  try {
    writeFileSync(join(dir, "regime.json"), "{}\n");
    const invalid = capture(() => runCli(["validate", join(dir, "regime.json")]));
    assert.equal(invalid.result.valid, false);
    assert.match(summary(invalid.logs), /1 pack\(s\), [1-9]\d* error\(s\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("resolve prints the treatments in force and does not evaluate formulas", () => {
  const captured = capture(() =>
    runCli([
      "resolve",
      regimePath,
      "--date",
      "2025-06-01",
      "--treatment",
      "ppn-standard",
    ]),
  );
  assert.equal(captured.result.valid, true, captured.errs.join("\n"));
  assert.equal(captured.logs.length, 1);
  const rows = JSON.parse(captured.logs[0] ?? "null") as Array<{
    versionId: string;
    rate: { value?: string; base_formula?: string; statutory_value?: string };
  }>;
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.versionId, "ppn-standard-12-dpp");
  assert.equal(rows[0]?.rate.value, "0.11");
  assert.equal(rows[0]?.rate.statutory_value, "0.12");
  assert.equal(rows[0]?.rate.base_formula, "11/12 * (nilai impor | harga jual | penggantian)");

  const luxury = capture(() =>
    runCli(["resolve", regimePath, "--tax", "ppn", "--date=2025-01-15", "--semantic", "luxury"]),
  );
  assert.equal(luxury.result.valid, true, luxury.errs.join("\n"));
  const luxuryRows = JSON.parse(luxury.logs[0] ?? "null") as Array<{ versionId: string }>;
  assert.deepEqual(
    luxuryRows.map((row) => row.versionId).sort(),
    ["ppn-luxury-12", "ppn-luxury-fc-dpp"],
  );

  const taxed = capture(() =>
    runCli(["resolve", regimePath, "--tax", "ppn", "--date", "2025-06-01"]),
  );
  const taxedRows = JSON.parse(taxed.logs[0] ?? "null") as Array<{ taxId: string }>;
  assert.ok(taxedRows.length > 1);
  assert.ok(taxedRows.every((row) => row.taxId === "ppn"));

  const empty = capture(() =>
    runCli([
      "resolve",
      regimePath,
      "--date",
      "2025-06-01",
      "--treatment",
      "ppn-standard",
      "--semantic",
      "zero",
    ]),
  );
  assert.equal(empty.result.valid, true);
  assert.deepEqual(empty.logs, ["[]"]);
  assert.match(empty.errs.join("\n"), /fits all the filters at once/);
});

test("resolve takes a pack id, a pack folder and a file, and a bare id is always the pack", () => {
  const query = ["--date", "2025-06-01", "--treatment", "ppn-standard"];
  const byFile = capture(() => runCli(["resolve", regimePath, ...query]));
  for (const pack of ["id", join(repoRoot, "packs/id")]) {
    const captured = capture(() => runCli(["resolve", pack, ...query]));
    assert.equal(captured.result.valid, true, captured.errs.join("\n"));
    assert.deepEqual(captured.logs, byFile.logs);
  }

  const previous = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "open-tax-id-"));
  try {
    process.chdir(dir);
    mkdirSync(join(dir, "id"));
    // A byte-order mark is accepted.
    writeFileSync(join(dir, "id/regime.json"), `\uFEFF${JSON.stringify(exampleRegime())}`);
    for (const path of ["./id", "id/regime.json"]) {
      const local = capture(() => runCli(["resolve", path, "--date", "2025-06-01"]));
      assert.match(local.logs.join("\n"), /example-standard-b/);
    }
    assert.deepEqual(capture(() => runCli(["resolve", "id", ...query])).logs, byFile.logs);
    mkdirSync(join(dir, "mine"));
    const bare = capture(() => runCli(["validate", "mine"]));
    assert.match(bare.errs.join("\n"), /"mine" is not a pack id\. For the folder, write \.\/mine/);
  } finally {
    process.chdir(previous);
    rmSync(dir, { recursive: true, force: true });
  }

  const unknown = capture(() => runCli(["resolve", "xy", "--date", "2025-06-01"]));
  assert.equal(unknown.result.valid, false);
  assert.match(unknown.errs.join("\n"), /Packs in this version: .*\bid\b/);
});

test("resolve fails on a wrong id and explains an empty result", () => {
  const wrong = capture(() =>
    runCli(["resolve", "id", "--date", "2025-06-01", "--treatment", "ppn-standrd"]),
  );
  assert.equal(wrong.result.valid, false);
  assert.deepEqual(wrong.logs, []);
  assert.match(wrong.errs.join("\n"), /Did you mean ppn-standard\?/);

  const early = capture(() =>
    runCli(["resolve", "id", "--date", "2001-01-01", "--treatment", "ppn-luxury"]),
  );
  assert.equal(early.result.valid, true);
  assert.deepEqual(early.logs, ["[]"]);
  assert.match(early.errs.join("\n"), /before the first encoded version/);
});

test("resolve validates the pack first, unless told not to", () => {
  const dir = mkdtempSync(join(tmpdir(), "open-tax-invalid-"));
  const file = join(dir, "regime.json");
  try {
    const regime = exampleRegime();
    regime.taxes[0]!.treatments[0]!.rates[0]!.rate.value = "10";
    writeFileSync(file, JSON.stringify(regime));
    const checked = capture(() => runCli(["resolve", file, "--date", "2022-01-01"]));
    assert.equal(checked.result.valid, false);
    assert.match(checked.errs.join("\n"), /Rate 10 is above 1/);
    const skipped = capture(() => runCli(["resolve", file, "--date", "2022-01-01", "--no-validate"]));
    assert.equal(skipped.result.valid, true);

    writeFileSync(file, "{ nope");
    const broken = capture(() => runCli(["resolve", file, "--date", "2022-01-01"]));
    assert.equal(broken.result.valid, false);
    assert.ok(broken.errs.join("\n").includes(file));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("list shows the packs, and the treatments of one pack with their rates", () => {
  const packs = capture(() => runCli(["list"]));
  assert.match(packs.logs.join("\n"), /^id +Indonesia +IDR$/m);

  const captured = capture(() => runCli(["list", "id", "--tax", "ppn", "--date", "2025-06-01"]));
  const shown = captured.logs.join("\n");
  assert.equal(captured.result.valid, true, captured.errs.join("\n"));
  assert.match(shown, /^ppn-standard +Standard PPN +standard +11% \(statutory 12%\)$/m);
  assert.doesNotMatch(shown, /pph21/);

  const json = capture(() => runCli(["list", "sg", "--date", "2024-06-01", "--json"]));
  const listed = JSON.parse(json.logs.join("\n")) as {
    date: string;
    treatments: Array<{ treatmentId: string; rate?: { value?: string } }>;
  };
  assert.equal(listed.date, "2024-06-01");
  assert.equal(listed.treatments.find((row) => row.treatmentId === "sg-gst-standard")?.rate?.value, "0.09");

  assert.equal(capture(() => runCli(["list", "id", "--tax", "vat"])).result.valid, false);
  const packless = capture(() => runCli(["list", "--tax", "ppn"]));
  assert.equal(packless.result.valid, false);
  assert.match(packless.errs.join("\n"), /--tax needs a pack/);
});

test("a date in the future gives one line on stderr", () => {
  for (const argv of [["resolve", "sg", "--json"], ["list", "sg"]]) {
    const future = capture(() => runCli([...argv, "--date", "2099-01-01"]));
    assert.equal(future.result.valid, true);
    assert.equal(future.errs.length, 1);
    assert.match(future.errs[0] ?? "", /2099-01-01 is in the future/);
    assert.deepEqual(capture(() => runCli([...argv, "--date", "2025-06-01"])).errs, []);
  }
});

test("validate prints JSON, hides notes, and fails on warnings with --strict", () => {
  const dir = mkdtempSync(join(tmpdir(), "open-tax-strict-"));
  try {
    const regime = exampleRegime();
    delete regime.taxes[0]!.treatments[0]!.chargeability;
    regime.taxes[0]!.treatments[0]!.rates[0]!.effective_from_bound = "in_force_by";
    writeFileSync(join(dir, "regime.json"), JSON.stringify(regime));

    const plain = capture(() => runCli(["validate", dir]));
    assert.equal(plain.result.valid, true);
    assert.match(summary(plain.logs), /0 error\(s\), 1 warning\(s\), 2 note\(s\)/);
    assert.doesNotMatch(plain.logs.join("\n"), /in-force bound/);
    assert.match(capture(() => runCli(["validate", dir, "--verbose"])).logs.join("\n"), /in-force bound/);
    assert.equal(capture(() => runCli(["validate", dir, "--strict"])).result.valid, false);

    const report = JSON.parse(capture(() => runCli(["validate", dir, "--json"])).logs.join("\n")) as {
      valid: boolean;
      warnings: number;
      issues: Array<{ level: string; path: string; pointer: string; file: string }>;
    };
    assert.equal(report.valid, true);
    assert.equal(report.warnings, 1);
    const warning = report.issues.find((item) => item.level === "warning");
    assert.equal(warning?.file, join(dir, "regime.json"));
    assert.equal(warning?.pointer, "/taxes/0/treatments/0");
    assert.ok(warning?.path.endsWith("/taxes/vat/treatments/example-standard"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a real pack needs its own text, a README, and diffs named after their id", () => {
  const dir = mkdtempSync(join(tmpdir(), "open-tax-new-"));
  const pack = join(dir, "packs/de");
  try {
    cpSync(join(repoRoot, "packs/_template"), pack, { recursive: true });
    const file = join(pack, "regime.json");
    const regime = readFileSync(file, "utf8")
      .replace('"pack_id": "xx"', '"pack_id": "de"')
      .replace('"code": "XX"', '"code": "DE"');
    writeFileSync(file, regime);
    assert.match(capture(() => runCli(["validate", dir])).logs.join("\n"), /README\.md\tTemplate text .*# Country pack template/);
    rmSync(join(pack, "README.md"));
    mkdirSync(join(pack, "diffs/2025"));
    const captured = capture(() => runCli(["validate", dir]));
    const shown = captured.logs.join("\n");
    assert.equal(captured.result.valid, false);
    assert.match(shown, /Template text is still in place/);
    assert.match(shown, /XXX is the template's placeholder/);
    assert.match(shown, /needs a README\.md/);
    assert.match(shown, /must equal the file name/);
    assert.match(shown, /diffs\/2025\tIgnored/);
    assert.match(shown, /were not compared with it/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("validate accepts one diff or dictionary", () => {
  const captured = capture(() =>
    runCli(["validate", join(repoRoot, "packs/id/dictionaries/kap-kjs.json"), "--json"]),
  );
  assert.equal(captured.result.valid, true, captured.logs.join("\n"));
  assert.ok(captured.result.issues.every((item) => item.file?.endsWith("kap-kjs.json")));
});

test("one diff is checked, and says so, when the pack has no usable regime", () => {
  const dir = mkdtempSync(join(tmpdir(), "open-tax-diff-"));
  const pack = join(dir, "packs/de");
  try {
    mkdirSync(join(dir, "packs"));
    const empty = capture(() => runCli(["validate", dir]));
    assert.equal(empty.result.valid, false);
    assert.match(empty.logs.join("\n"), /There is no pack in this folder/);

    cpSync(join(repoRoot, "packs/_template/diffs"), join(pack, "diffs"), { recursive: true });
    const file = join(pack, "diffs/CHANGELOG.example.json");
    const alone = capture(() => runCli(["validate", file]));
    assert.equal(alone.result.valid, false);
    assert.match(alone.logs.join("\n"), /no regime\.json/);
    assert.match(alone.logs.join("\n"), /example\.json\/title\tTemplate text/);

    writeFileSync(join(pack, "regime.json"), "{}");
    const broken = capture(() => runCli(["validate", file]));
    assert.match(broken.logs.join("\n"), /were not compared with it/);
    assert.doesNotMatch(broken.logs.join("\n"), /Required property/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("resolve reports usage errors and an invalid calendar date", () => {
  const missingDate = capture(() => runCli(["resolve", regimePath]));
  assert.equal(missingDate.result.valid, false);
  assert.match(missingDate.errs.join("\n"), /--date YYYY-MM-DD/);

  const badDate = capture(() => runCli(["resolve", regimePath, "--date", "2024-02-31"]));
  assert.equal(badDate.result.valid, false);
  assert.match(badDate.errs.join("\n"), /YYYY-MM-DD/);

  const badCode = capture(() =>
    runCli(["resolve", regimePath, "--date", "2025-06-01", "--semantic", "super_luxury"]),
  );
  assert.equal(badCode.result.valid, false);
  assert.match(badCode.errs.join("\n"), /Unknown semantic code "super_luxury"/);

  const twice = capture(() =>
    runCli(["resolve", regimePath, "--date", "2025-06-01", "--date", "2020-01-01"]),
  );
  assert.equal(twice.result.valid, false);
  assert.match(twice.errs.join("\n"), /--date is given more than once/);

  const missingValue = capture(() => runCli(["resolve", regimePath, "--date"]));
  assert.equal(missingValue.result.valid, false);
  assert.match(missingValue.errs.join("\n"), /Missing value for --date/);

  const noFile = capture(() => runCli(["resolve", "--date", "2025-06-01"]));
  assert.equal(noFile.result.valid, false);
  assert.match(noFile.errs.join("\n"), /requires one pack/);

  const unknown = capture(() => runCli(["nope"]));
  assert.equal(unknown.result.valid, false);
  assert.match(unknown.errs.join("\n"), /Unknown command "nope"/);
  assert.match(unknown.errs.join("\n"), /open-tax validate \[path\]/);
});

test("a direct run and a symlink both execute help, version, validate, and resolve", () => {
  const help = runProcess(cliSource, ["--help"]);
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /open-tax validate \[path\]/);
  assert.equal(help.stderr, "");

  const dir = mkdtempSync(join(tmpdir(), "open-tax-bin-"));
  const link = join(dir, "cli.ts");
  symlinkSync(cliSource, link);
  try {
    const version = runProcess(link, ["--version"]);
    assert.equal(version.status, 0, version.stderr);
    assert.equal(version.stdout, `${packageVersion}\n`);

    const validated = runProcess(link, ["validate", repoRoot]);
    assert.equal(validated.status, 0, validated.stderr);
    assert.match(validated.stdout, /Validated (?:[2-9]|[1-9]\d+) pack\(s\), 0 error\(s\)/);

    const resolved = runProcess(cliSource, [
      "resolve",
      regimePath,
      "--date",
      "2025-06-01",
      "--treatment",
      "ppn-standard",
    ]);
    assert.equal(resolved.status, 0, resolved.stderr);
    const rows = JSON.parse(resolved.stdout) as Array<{ versionId: string }>;
    assert.equal(rows[0]?.versionId, "ppn-standard-12-dpp");

    const failed = runProcess(link, ["resolve", regimePath, "--date", "2024-02-31"]);
    assert.equal(failed.status, 1);
    assert.equal(failed.stdout, "");
    assert.match(failed.stderr, /YYYY-MM-DD/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
