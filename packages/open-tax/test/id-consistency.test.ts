import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveTaxAtDate } from "../src/index.js";
import type { Regime } from "../src/types.js";

const pack = join(dirname(fileURLToPath(import.meta.url)), "../../../packs/id");
const read = (...path: string[]) => readFileSync(join(pack, ...path), "utf8");
const regime = JSON.parse(read("regime.json")) as Regime;
const readme = read("README.md");
const treatments = regime.taxes.flatMap((tax) => tax.treatments);
const versions = treatments.flatMap((treatment) => treatment.rates);
const on = (treatmentId: string, date: string) => resolveTaxAtDate(regime, { treatmentId, date })[0];
const instrument = (id: string) => regime.instruments?.find((item) => item.id === id);

/** Multiplies the factors of a formula such as "10% x 11/12 x PPN rate x price". Undefined when it is not a product. */
function product(formula: string, rate: number): number | undefined {
  let result = 1;
  let sawRate = false;
  let factors = 0;
  for (const raw of formula.replace(/^Tax due = /, "").split(/ [x*] /)) {
    const part = raw.trim();
    const mixed = part.match(/^(\d+) (\d+)\/(\d+)%$/);
    const percent = part.match(/^(\d+(?:\.\d+)?)%$/);
    const fraction = part.match(/^(\d+)\/(\d+)$/);
    let factor: number;
    if (mixed) factor = (Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3])) / 100;
    else if (percent) factor = Number(percent[1]) / 100;
    else if (fraction) factor = Number(fraction[1]) / Number(fraction[2]);
    else if (/^\d+(\.\d+)?$/.test(part)) factor = Number(part);
    else if (/^(PPN rate|tarif Pasal 17|the ordinary Article 23 percentage)$/.test(part)) factor = rate;
    else break;
    if (Math.abs(factor - rate) < 1e-9) sawRate = true;
    result *= factor;
    factors += 1;
  }
  if (factors === 0) return undefined;
  return sawRate ? result : result * rate;
}

test("a stated value equals what its formula gives", () => {
  // These subtract points, round or give the halving in notes, so they are listed with their own arithmetic.
  const special: Record<string, number> = {
    "ppn-tobacco-retail-20250101": 0.099,
    "ppn-dtp-ev-tkdn-40-2025": 0.12 - 0.1,
    "ppn-dtp-ev-bus-tkdn-20-2025": 0.12 - 0.05,
    "corporate-31e-2020": 0.22 / 2,
    "corporate-31e-2022": 0.22 / 2,
    "ppn-besaran-self-build-20250101": (0.2 * 11 * 0.12) / 12,
    "ppn-besaran-self-build-20250801": (0.2 * 11 * 0.12) / 12,
    "ppn-besaran-religious-itemised-20250101": (0.1 * 11 * 0.12) / 12,
    "ppn-special-voucher-no-margin-20250101": (0.1 * 11 * 0.12) / 12,
    "corporate-listed-2020": 0.22 - 0.03,
    "corporate-listed-2022": 0.22 - 0.03,
  };
  let checked = 0;
  for (const { id, rate } of versions) {
    if (rate.value === undefined || rate.statutory_value === undefined) continue;
    if (rate.base_formula === undefined) {
      assert.equal(rate.value, rate.statutory_value, id);
      continue;
    }
    const expected = special[id] ?? product(rate.base_formula, Number(rate.statutory_value));
    assert.ok(expected !== undefined, `${id}: ${rate.base_formula}`);
    assert.ok(Math.abs(Number(rate.value) - expected) < 1e-9, `${id}: ${rate.value} is not ${expected}`);
    checked += 1;
  }
  assert.ok(checked > 40);
});

test("a base without a stated value does not repeat the rate", () => {
  for (const { id, rate } of versions) {
    if (rate.value !== undefined || rate.statutory_value === undefined) continue;
    assert.ok(rate.base_formula, id);
    const percent = `${Number((Number(rate.statutory_value) * 100).toFixed(4))}%`;
    assert.ok(!rate.base_formula!.includes(percent), `${id}: ${rate.base_formula}`);
    assert.doesNotMatch(rate.base_formula!, /tax due|\brate\b|\btarif\b/i, id);
  }
});

test("every treatment id written in the pack exists", () => {
  const known = new Set([...regime.taxes.map((tax) => tax.id), ...treatments.map((item) => item.id)]);
  const files = [
    "regime.json",
    "README.md",
    ...readdirSync(join(pack, "diffs")).map((name) => join("diffs", name)),
    ...readdirSync(join(pack, "dictionaries")).map((name) => join("dictionaries", name)),
  ];
  const prose = new Set(["rule", "name", "notes", "summary", "description", "title"]);
  const texts: Array<[string, string]> = [];
  const collect = (file: string, node: unknown, key = ""): void => {
    if (typeof node === "string") {
      if (prose.has(key)) texts.push([file, node]);
    } else if (Array.isArray(node)) {
      for (const item of node) collect(file, item, key);
    } else if (node && typeof node === "object") {
      for (const [name, item] of Object.entries(node)) collect(file, item, name);
    }
  };
  for (const file of files) {
    if (file.endsWith(".json")) collect(file, JSON.parse(read(file)));
    else for (const [, code] of read(file).matchAll(/`([^`\n]+)`/g)) texts.push([file, code!]);
  }
  const pattern =
    /(?<![\w-])(?:ppn|ppnbm|pph\d+|corporate|meterai|daerah)-[a-z0-9]+(?:-[a-z0-9]+)*(-\*|\.json)?(?:, -([a-z]))?(?:,? (?:or|and) -([a-z])\b)?/g;
  let found = 0;
  for (const [file, text] of texts) {
    for (const match of text.matchAll(pattern)) {
      const [whole, suffix = "", second, third] = match;
      const id = whole.split(/[ ,]/)[0]!;
      if (suffix === ".json") continue;
      found += 1;
      if (suffix === "-*") {
        const stem = id.slice(0, -1);
        assert.ok([...known].some((item) => item.startsWith(stem)), `${file}: ${id}`);
        continue;
      }
      assert.ok(known.has(id), `${file}: ${id}`);
      for (const letter of [second, third]) {
        if (letter) assert.ok(known.has(`${id.slice(0, -1)}${letter}`), `${file}: ${whole}`);
      }
    }
  }
  assert.ok(found > 60);
});

test("a rule never says that an encoded case is missing", () => {
  const daily = on("pph21-ter-daily", "2026-01-01")!;
  assert.match(daily.rule!, /use pph21-daily-high/);
  assert.doesNotMatch(daily.rule!, /not encoded/);
  for (const id of ["pph21-ter-monthly", "pph21-ter-monthly-a", "pph21-ter-monthly-b", "pph21-ter-monthly-c"]) {
    assert.match(on(id, "2026-01-01")!.rule!, /last period uses pph21-last-period/, id);
  }
  assert.match(on("ppn-gold-jewellery-10", "2026-01-01")!.rule!, /contains no gold at all/);
});

test("PPh 26 reaches back to 2009 and royalties on the net-income norm take 6%", () => {
  assert.equal(on("pph26", "2021-06-01")?.rate.value, "0.20");
  assert.equal(on("pph26", "2008-12-31"), undefined);
  assert.equal(on("pph23-royalty-nppn", "2023-03-15"), undefined);
  const royalty = on("pph23-royalty-nppn", "2023-03-16")!;
  assert.equal(royalty.rate.value, "0.06");
  assert.equal(royalty.rate.statutory_value, "0.15");
  assert.equal(royalty.chargeability, "withheld");
});

test("the README states the instrument counts and the review range of the data", () => {
  const counts = new Map<string, number>();
  for (const { status } of regime.instruments!) counts.set(status, (counts.get(status) ?? 0) + 1);
  assert.match(readme, new RegExp(`lists the ${regime.instruments!.length} laws`));
  for (const [status, count] of counts) assert.ok(readme.includes(`| \`${status}\` | ${count} |`), status);
  const dates = treatments.map((item) => item.verification?.reviewed_on).filter((date) => date !== undefined).sort();
  assert.ok(readme.includes(`between ${dates[0]} and ${dates.at(-1)}`));
});

test("instruments read in the official text are marked and linked that way", () => {
  for (const id of ["kmk-417-04-1996", "pp-93-2021", "pp-79-2010"]) {
    assert.equal(instrument(id)?.verification.status, "verified", id);
    const cited = versions.flatMap((version) => version.legal_citations).filter((item) => item.instrument_id === id);
    assert.ok(cited.some((item) => item.url === instrument(id)?.source_url), id);
  }
  const secondary = regime.instruments!.filter((item) => item.verification.status !== "verified");
  assert.deepEqual(secondary.map((item) => item.id).sort(), [
    "per-1-2023", "per-10-2024", "per-11-2025", "per-12-2025", "per-12-2026",
    "pmk-142-010-2017", "pmk-157-2023", "pmk-267-010-2015", "pmk-45-2025", "uu-10-2020",
  ]);
  assert.equal(instrument("uu-2-2020")?.status, "partly_revoked");
});
