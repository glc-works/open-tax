// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPlaceholders, percent } from "./integrity.js";
import {
  checkDictionaryAgainstPack,
  checkPolicyDiffAgainstPack,
  checkUnusedInstruments,
} from "./pack-files.js";
import { findPackDir, listPacks, packHint, readJsonFile } from "./packs.js";
import { explainNoMatch, listTreatments, resolveTaxAtDate } from "./resolve.js";
import { readSchemaDocument, SCHEMA_FILES, type SchemaName } from "./schema-path.js";
import { didYouMean } from "./suggest.js";
import type {
  Dictionary,
  IssueLevel,
  PolicyDiff,
  Rate,
  Regime,
  ResolveQuery,
  SemanticCode,
  TreatmentListQuery,
  TreatmentSummary,
  ValidationIssue,
  ValidationResult,
} from "./types.js";
import { validateDictionary, validatePack, validatePolicyDiff } from "./validate.js";

export interface RepositoryReport {
  valid: boolean;
  issues: ValidationIssue[];
  packs: number;
}

const HELP = `open-tax: look up a tax treatment on a date, and check tax packs

Usage:
  open-tax list [<pack>] [--tax <id>] [--semantic <code>] [--date YYYY-MM-DD] [--json]
  open-tax resolve <pack> --date YYYY-MM-DD [--tax <id>] [--treatment <id>] [--semantic <code>]
  open-tax validate [path] [--strict] [--json] [--verbose]
  open-tax [--help] [--version]

<pack> is the id of a pack in this package, such as id or sg, a pack folder, or
a regime.json file. Write a folder with a slash, as in ./id: id alone is the
pack in this package.

Commands:
  list               List the packs, or the treatments of one pack with their rates.
  resolve <pack>     Print JSON for the treatments in force on --date. Does not evaluate base_formula.
  validate [path]    Check a checkout with packs/, a pack, one diff or one dictionary.
                     With no path, search upward from the current directory for a checkout.

Options:
  -h, --help         Show this help
  -v, --version      Print the open-tax package version
  --date <date>      Inclusive calendar day, YYYY-MM-DD. Required for resolve, today for list
  --tax <id>         Tax id
  --treatment <id>   Treatment id
  --semantic <code>  Semantic code, for example standard or withholding
  --json             Print JSON (list, validate). resolve always does
  --strict           Fail on warnings too (validate)
  --verbose          Also print notes, such as start dates that are only bounds (validate)
  --no-validate      Skip the check of the pack before resolve or list

With no command, open-tax validates the checkout you are in, or prints this help.

Pack data is a coded reference, not a filing position.
`;

const VALUE_OPTIONS = new Set(["date", "semantic", "tax", "treatment"]);

interface ParsedArgs {
  positionals: string[];
  options: Record<string, string | boolean>;
}

function findRepoRoot(start: string): string | undefined {
  let dir = start;
  for (let depth = 0; depth < 10; depth += 1) {
    if (isRepoRoot(dir)) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
  return undefined;
}

/** The built package has schemas/ and packs/ too, but those are copies and may be old. */
function isRepoRoot(dir: string): boolean {
  return (
    existsSync(join(dir, "schemas", "regime.schema.json")) &&
    existsSync(join(dir, "packs")) &&
    ownVersion(join(dir, "package.json")) === undefined
  );
}

/** Folder name is the pack id only under packs/<id>/. The template folder maps to pack id xx. */
function folderPackId(dir: string): string | undefined {
  if (basename(dirname(dir)) !== "packs") return undefined;
  const folder = basename(dir);
  return folder === "_template" ? "xx" : folder;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function inFile(file: string, issues: readonly ValidationIssue[]): ValidationIssue[] {
  return issues.map((item) => ({
    ...item,
    file,
    path: `${file}${item.path === "/" ? "" : item.path}`,
    pointer: item.pointer ?? item.path,
  }));
}

/** Read, validate and return one file. The data is undefined when it has errors. */
function inspectFile<T>(
  path: string,
  validate: (data: unknown) => ValidationResult,
  issues: ValidationIssue[],
): T | undefined {
  let data: unknown;
  try {
    data = readJsonFile(path);
  } catch (error) {
    const message = errorText(error, "Could not be read.").replace(`${path}: `, "");
    issues.push({ level: "error", path, file: path, message });
    return undefined;
  }
  const checked = validate(data);
  issues.push(...inFile(path, checked.issues));
  return checked.valid ? (data as T) : undefined;
}

function inspectFolder<T>(
  dir: string,
  template: boolean,
  validate: (data: unknown) => ValidationResult,
  compare: (data: T, file: string) => ValidationIssue[],
  issues: ValidationIssue[],
): T[] {
  if (!existsSync(dir)) return [];
  const loaded: T[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isFile() && entry.name.endsWith(".json")) {
      const data = inspectFile<T>(path, validate, issues);
      if (data === undefined) continue;
      loaded.push(data);
      if (!template) issues.push(...inFile(path, checkPlaceholders(data)));
      issues.push(...inFile(path, compare(data, entry.name)));
    } else if (!entry.name.startsWith(".") && !entry.name.endsWith(".md")) {
      const message = "Ignored: only .json files directly in this folder are read.";
      issues.push({ level: "warning", path, file: path, message });
    }
  }
  return loaded;
}

function duplicateId(seen: Set<string>, id: string, path: string): ValidationIssue[] {
  if (!seen.has(id)) {
    seen.add(id);
    return [];
  }
  return [{ level: "error", path, message: `Another file of this pack already has the id ${id}.` }];
}

interface PackInspection {
  issues: ValidationIssue[];
  /** Why the diffs and dictionaries could not be compared with the regime. Also in issues. */
  notCompared?: ValidationIssue;
  counted: boolean;
}

function inspectPack(dir: string): PackInspection {
  const issues: ValidationIssue[] = [];
  const regimePath = join(dir, "regime.json");
  const add = (level: IssueLevel, path: string, message: string): void => {
    issues.push({ level, path, file: path, message });
  };
  const counted = existsSync(regimePath);
  const expectedPackId = folderPackId(dir);
  const template = basename(dir) === "_template";
  const regime = counted
    ? inspectFile<Regime>(
        regimePath,
        (data) => validatePack(data, expectedPackId === undefined ? {} : { expectedPackId }),
        issues,
      )
    : undefined;
  if (!counted) add("error", regimePath, "Pack folder has no regime.json.");
  let notCompared = counted ? undefined : issues.at(-1);
  const readme = join(dir, "README.md");
  if (expectedPackId !== undefined && !existsSync(readme)) {
    add("error", readme, "A pack needs a README.md that says what it covers and what it leaves out.");
  } else if (expectedPackId !== undefined && !template) {
    issues.push(...inFile(readme, checkPlaceholders(readFileSync(readme, "utf8"), "/")));
  }

  const diffIds = new Set<string>();
  const diffs = inspectFolder<PolicyDiff>(
    join(dir, "diffs"),
    template,
    validatePolicyDiff,
    (diff, file) => [
      ...duplicateId(diffIds, diff.id, "/id"),
      ...(template || file === `${diff.id}.json`
        ? []
        : [{ level: "error" as const, path: "/id", message: `The id is ${diff.id}. It must equal the file name.` }]),
      ...(regime ? checkPolicyDiffAgainstPack(diff, regime) : []),
    ],
    issues,
  );
  const dictionaryIds = new Set<string>();
  const dictionariesDir = join(dir, "dictionaries");
  const dictionaries = inspectFolder<Dictionary>(
    dictionariesDir,
    template,
    validateDictionary,
    (dictionary) => [
      ...duplicateId(dictionaryIds, dictionary.dictionary_id, "/dictionary_id"),
      ...(regime ? checkDictionaryAgainstPack(dictionary, regime) : []),
    ],
    issues,
  );
  if (!existsSync(dictionariesDir) && !template) {
    add("info", dictionariesDir, "Pack has no dictionaries/ directory yet.");
  }

  if (regime) {
    issues.push(...inFile(regimePath, checkUnusedInstruments(regime, diffs, dictionaries)));
  } else if (counted && (existsSync(join(dir, "diffs")) || existsSync(dictionariesDir))) {
    add(
      "warning",
      regimePath,
      "regime.json has errors, so the diffs and dictionaries were not compared with it.",
    );
    notCompared = issues.at(-1);
  }
  return { issues, counted, ...(notCompared ? { notCompared } : {}) };
}

function toReport(issues: ValidationIssue[], packs: number): RepositoryReport {
  return { valid: issues.every((item) => item.level !== "error"), issues, packs };
}

export function validateRepository(root: string): RepositoryReport {
  const issues: ValidationIssue[] = [];
  const packsDir = join(root, "packs");
  const folders = readdirSync(packsDir).filter((name) => statSync(join(packsDir, name)).isDirectory());
  let packs = 0;

  for (const folder of folders) {
    const result = inspectPack(join(packsDir, folder));
    issues.push(...result.issues);
    if (result.counted) packs += 1;
  }
  if (folders.length === 0) {
    issues.push({ level: "error", path: packsDir, file: packsDir, message: "There is no pack in this folder." });
  }
  return toReport([...issues, ...schemaDrift(root)], packs);
}

/** The tool checks against its own schemas. Say so when the checkout has others. */
function schemaDrift(root: string): ValidationIssue[] {
  return (Object.keys(SCHEMA_FILES) as SchemaName[]).flatMap((name) => {
    const path = join(root, "schemas", SCHEMA_FILES[name]);
    if (!existsSync(path)) return [];
    let same = false;
    try {
      same = JSON.stringify(readJsonFile(path)) === JSON.stringify(readSchemaDocument(name));
    } catch {
      same = false;
    }
    if (same) return [];
    const message = `This file differs from the schema in open-tax ${readOwnPackageVersion()}, which is the one used here.`;
    return [{ level: "warning" as const, path, file: path, message }];
  });
}

function finishValidate(report: RepositoryReport, options: ParsedArgs["options"]): ValidationResult {
  const count = (level: IssueLevel): number =>
    report.issues.filter((item) => item.level === level).length;
  const errors = count("error");
  const warnings = count("warning");
  const notes = count("info");
  const valid = report.valid && (options.strict === undefined || warnings === 0);
  if (options.json !== undefined) {
    const { packs, issues } = report;
    console.log(
      JSON.stringify(
        { valid, version: readOwnPackageVersion(), packs, errors, warnings, notes, issues },
        null,
        2,
      ),
    );
    return { valid, issues };
  }
  for (const item of report.issues) {
    if (item.level === "info" && options.verbose === undefined) continue;
    console.log(`${item.level}\t${item.path}\t${item.message}`);
  }
  const hint = notes > 0 && options.verbose === undefined ? " (--verbose prints them)" : "";
  console.log(
    `Validated ${report.packs} pack(s), ${errors} error(s), ${warnings} warning(s), ${notes} note(s)${hint}.`,
  );
  return { valid, issues: report.issues };
}

/**
 * True when this module is the process entry point.
 * npx, pnpm dlx, global npm and pnpm bins, and Homebrew all invoke the CLI
 * through a symlink, so both paths are canonicalized before they are compared.
 */
export function isDirectRun(
  entry: string | undefined = process.argv[1],
  moduleUrl: string = import.meta.url,
): boolean {
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

/** The version in a package.json, when that is the open-tax package. */
function ownVersion(packageJson: string): string | undefined {
  if (!existsSync(packageJson)) return undefined;
  try {
    const parsed = readJsonFile(packageJson) as { name?: string; version?: string };
    return parsed.name === "open-tax" && parsed.version ? parsed.version : undefined;
  } catch {
    return undefined;
  }
}

function readOwnPackageVersion(moduleUrl: string = import.meta.url): string {
  const start = dirname(fileURLToPath(moduleUrl));
  const candidates = [join(start, "..", "package.json"), join(start, "..", "..", "package.json")];
  for (const candidate of candidates) {
    const version = ownVersion(candidate);
    if (version !== undefined) return version;
  }
  throw new Error("Could not read the open-tax version from package.json.");
}

function formatFlag(name: string): string {
  return name.length === 1 ? `-${name}` : `--${name}`;
}

function parseArgs(argv: readonly string[]): ParsedArgs {
  const positionals: string[] = [];
  const options: Record<string, string | boolean> = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === undefined) continue;
    if (token === "--") {
      positionals.push(...argv.slice(index + 1));
      break;
    }
    if (token.startsWith("--")) {
      const body = token.slice(2);
      const equals = body.indexOf("=");
      const name = equals === -1 ? body : body.slice(0, equals);
      if (!name) throw new Error(`Unknown option ${token}.`);
      if (Object.hasOwn(options, name)) throw new Error(`--${name} is given more than once.`);
      if (equals !== -1) {
        const value = body.slice(equals + 1);
        if (!VALUE_OPTIONS.has(name)) throw new Error(`--${name} takes no value.`);
        if (value.length === 0) throw new Error(`Missing value for --${name}.`);
        options[name] = value;
        continue;
      }
      if (VALUE_OPTIONS.has(name)) {
        const value = argv[index + 1];
        if (value === undefined || value.startsWith("-")) {
          throw new Error(`Missing value for --${name}.`);
        }
        options[name] = value;
        index += 1;
        continue;
      }
      options[name] = true;
      continue;
    }
    if (token.startsWith("-") && token !== "-") {
      if (token.length !== 2) throw new Error(`Unknown option ${token}.`);
      options[token.slice(1)] = true;
      continue;
    }
    positionals.push(token);
  }
  return { positionals, options };
}

function ok(): ValidationResult {
  return { valid: true, issues: [] };
}

function fail(message: string): ValidationResult {
  console.error(message);
  return { valid: false, issues: [{ level: "error", path: "/", message }] };
}

function unknownOption(
  options: Record<string, string | boolean>,
  allowed: readonly string[],
): ValidationResult | undefined {
  const allow = new Set<string>(allowed);
  for (const name of Object.keys(options)) {
    if (!allow.has(name)) return fail(`Unknown option ${formatFlag(name)}.${didYouMean(formatFlag(name), allowed.map(formatFlag))}`);
  }
  return undefined;
}

/**
 * Turn a pack id or a path into the path to read. A bare name is a pack id,
 * because a project can have a folder id, in or my that is not a pack.
 */
function locate(arg: string): string {
  if (!/[\\/]|^\.|\.json$/.test(arg)) {
    const bundled = findPackDir(arg);
    if (bundled !== undefined) return bundled;
    const local = existsSync(resolve(arg)) ? ` For the folder, write ./${arg}.` : "";
    throw new Error(`"${arg}" is not a pack id.${local}${packHint(arg)}`);
  }
  const path = resolve(arg);
  if (existsSync(path)) return path;
  throw new Error(`Path not found: ${path}.`);
}

function currentCheckout(): string | undefined {
  return findRepoRoot(process.cwd()) ?? findRepoRoot(dirname(fileURLToPath(import.meta.url)));
}

function runValidate(pathArg: string | undefined, options: ParsedArgs["options"]): ValidationResult {
  if (pathArg === undefined) {
    const root = currentCheckout();
    if (!root) {
      return fail(
        "Could not find an open-tax checkout (schemas/ and packs/). Name a path or a pack, for example: open-tax validate id",
      );
    }
    return finishValidate(validateRepository(root), options);
  }

  const target = locate(pathArg);
  if (statSync(target).isDirectory()) {
    if (existsSync(join(target, "regime.json"))) return finishValidate(reportFromPack(target), options);
    if (existsSync(join(target, "packs"))) return finishValidate(validateRepository(target), options);
    return fail(`Expected a folder with packs/ or a pack folder with regime.json: ${target}`);
  }
  if (basename(target) === "regime.json") {
    return finishValidate(reportFromPack(dirname(target)), options);
  }
  const folder = basename(dirname(target));
  if (target.endsWith(".json") && (folder === "diffs" || folder === "dictionaries")) {
    return finishValidate(reportFromPack(dirname(dirname(target)), target), options);
  }
  return fail(
    `Expected a checkout, a pack folder, regime.json, or a .json file in diffs/ or dictionaries/: ${target}`,
  );
}

/** With onlyFile, check the pack but report that file, and why it was not compared with the regime. */
function reportFromPack(dir: string, onlyFile?: string): RepositoryReport {
  const { issues, counted, notCompared } = inspectPack(dir);
  const kept =
    onlyFile === undefined ? issues : issues.filter((item) => item.file === onlyFile || item === notCompared);
  return toReport(kept, counted ? 1 : 0);
}

function readRegime(arg: string, options: ParsedArgs["options"]): Regime {
  const target = locate(arg);
  const file = statSync(target).isDirectory() ? join(target, "regime.json") : target;
  if (!existsSync(file)) throw new Error(`Regime file not found: ${file}`);
  const data = readJsonFile(file);
  if (options["no-validate"] === undefined) {
    const errors = validatePack(data).issues.filter((item) => item.level === "error");
    if (errors.length > 0) {
      const shown = errors.slice(0, 10).map((item) => `  ${item.path}: ${item.message}`);
      const rest = errors.length > 10 ? [`  and ${errors.length - 10} more`] : [];
      throw new Error(
        [`${file} is not a valid regime (--no-validate skips this check):`, ...shown, ...rest].join("\n"),
      );
    }
  }
  if (!Array.isArray((data as { taxes?: unknown } | null)?.taxes)) {
    throw new Error(`${file}: expected a regime object with a taxes array.`);
  }
  return data as Regime;
}

function text(options: ParsedArgs["options"], name: string): string | undefined {
  const value = options[name];
  return typeof value === "string" ? value : undefined;
}

function runResolve(arg: string, options: ParsedArgs["options"]): ValidationResult {
  const date = text(options, "date");
  if (date === undefined) return fail("resolve requires --date YYYY-MM-DD.");
  const taxId = text(options, "tax");
  const treatmentId = text(options, "treatment");
  const semantic = text(options, "semantic");
  const query: ResolveQuery = {
    date,
    ...(taxId === undefined ? {} : { taxId }),
    ...(treatmentId === undefined ? {} : { treatmentId }),
    // resolveTaxAtDate rejects a code outside the vocabulary.
    ...(semantic === undefined ? {} : { semanticCode: semantic as SemanticCode }),
  };
  const regime = readRegime(arg, options);
  const rows = resolveTaxAtDate(regime, query);
  console.log(JSON.stringify(rows, null, 2));
  if (rows.length === 0) {
    const explanation = explainNoMatch(regime, query);
    if (explanation) console.error(explanation.message);
  } else {
    noteFutureDate(date);
  }
  return ok();
}

function describeRate(rate: Rate): string {
  const { value, statutory_value: statutory } = rate;
  if (rate.kind === "specific") {
    return [value, rate.currency, rate.unit && `(${rate.unit})`].filter(Boolean).join(" ");
  }
  if (rate.kind === "schedule") {
    const count = rate.brackets?.length ?? 0;
    if (count === 0) return "schedule, see notes";
    const bands = `${count} bands, ${rate.bracket_method ?? "see notes"}`;
    return rate.base_formula ? `${bands}, x base_formula` : bands;
  }
  if (value !== undefined) {
    const differs = statutory !== undefined && statutory !== value;
    const base = rate.kind === "ad_valorem" && rate.base_formula ? " x base_formula" : "";
    return `${percent(value)}${base}${differs ? ` (statutory ${percent(statutory)})` : ""}`;
  }
  if (statutory !== undefined) return `${percent(statutory)} x base_formula`;
  return rate.kind === "formula" ? "see base_formula" : "no rate";
}

function table(rows: ReadonlyArray<readonly string[]>): string {
  const widths = (rows[0] ?? []).map((_, column) =>
    Math.max(...rows.map((row) => (row[column] ?? "").length)),
  );
  return rows
    .map((row) => row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join("  ").trimEnd())
    .join("\n");
}

function shorten(value: string, width: number): string {
  return value.length <= width ? value : `${value.slice(0, width - 3)}...`;
}

function rateCell(row: TreatmentSummary): string {
  return row.rate ? describeRate(row.rate) : "not encoded on this date";
}

function today(): string {
  const now = new Date();
  const pad = (value: number, width: number): string => String(value).padStart(width, "0");
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`;
}

/** An open version says that no end was known, not that the rate will hold. */
function noteFutureDate(date: string): void {
  if (date <= today()) return;
  console.error(
    `${date} is in the future. These are the rules known at the last review (verification.reviewed_on), and they can still change.`,
  );
}

function runList(arg: string | undefined, options: ParsedArgs["options"]): ValidationResult {
  if (arg === undefined) {
    const filter = ["tax", "semantic", "date"].find((name) => options[name] !== undefined);
    if (filter !== undefined) return fail(`--${filter} needs a pack, for example: open-tax list id --${filter} ...`);
    const packs = listPacks();
    console.log(
      options.json !== undefined
        ? JSON.stringify(packs, null, 2)
        : table([["PACK", "NAME", "CURRENCY"], ...packs.map((pack) => [pack.id, pack.name, pack.currency])]),
    );
    return ok();
  }
  const date = text(options, "date") ?? today();
  const taxId = text(options, "tax");
  const semantic = text(options, "semantic");
  const query: TreatmentListQuery = {
    date,
    ...(taxId === undefined ? {} : { taxId }),
    ...(semantic === undefined ? {} : { semanticCode: semantic as SemanticCode }),
  };
  const regime = readRegime(arg, options);
  const rows = listTreatments(regime, query);
  noteFutureDate(date);
  if (options.json !== undefined) {
    console.log(JSON.stringify({ pack: regime.pack_id, date, treatments: rows }, null, 2));
    return ok();
  }
  console.log(`${regime.jurisdiction.name}, rates on ${date}. ${rows.length} treatment(s).`);
  for (const tax of regime.taxes) {
    const own = rows.filter((row) => row.taxId === tax.id);
    if (own.length === 0) continue;
    const cells = own.map((row) => [
      row.treatmentId,
      shorten(row.treatmentName, 60),
      row.semanticCode,
      rateCell(row),
    ]);
    console.log(`\n${tax.id}: ${tax.name}\n${table([["TREATMENT", "NAME", "SEMANTIC", "RATE"], ...cells])}`);
  }
  return ok();
}

export function runCli(argv: readonly string[]): ValidationResult {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Could not parse arguments.");
  }

  if (
    parsed.options.help !== undefined ||
    parsed.options.h !== undefined ||
    parsed.positionals[0] === "help"
  ) {
    console.log(HELP);
    return ok();
  }
  if (parsed.options.version !== undefined || parsed.options.v !== undefined) {
    try {
      console.log(readOwnPackageVersion());
      return ok();
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Could not read version.");
    }
  }

  const command = parsed.positionals[0];
  const rest = parsed.positionals.slice(1);
  try {
    if (argv.length === 0 && currentCheckout() === undefined) {
      console.log(HELP);
      return ok();
    }
    if (command === undefined || command === "validate") {
      const unknown = unknownOption(parsed.options, ["json", "strict", "verbose"]);
      if (unknown) return unknown;
      if (rest.length > 1) return fail("validate accepts at most one path.");
      return runValidate(rest[0], parsed.options);
    }
    if (command === "resolve") {
      const unknown = unknownOption(parsed.options, ["date", "json", "semantic", "tax", "treatment", "no-validate"]);
      if (unknown) return unknown;
      const pack = rest[0];
      if (rest.length !== 1 || pack === undefined) {
        return fail("resolve requires one pack: an id such as id or sg, or the path to regime.json.");
      }
      return runResolve(pack, parsed.options);
    }
    if (command === "list") {
      const unknown = unknownOption(parsed.options, ["date", "json", "semantic", "tax", "no-validate"]);
      if (unknown) return unknown;
      if (rest.length > 1) return fail("list accepts at most one pack.");
      return runList(rest[0], parsed.options);
    }
  } catch (error) {
    return fail(errorText(error, `${command ?? "validate"} failed.`));
  }
  const hint = didYouMean(command, ["list", "resolve", "validate"]);
  console.error(`Unknown command "${command}".${hint}\n\n${HELP}`);
  return {
    valid: false,
    issues: [{ level: "error", path: "/", message: `Unknown command "${command}".` }],
  };
}

export function main(argv: readonly string[] = process.argv.slice(2)): ValidationResult {
  return runCli(argv);
}

if (isDirectRun()) {
  const report = main();
  if (!report.valid) process.exitCode = 1;
}
