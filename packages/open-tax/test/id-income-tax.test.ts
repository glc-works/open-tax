import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveTaxAtDate } from "../src/index.js";
import type { Dictionary, Regime } from "../src/types.js";

const pack = join(dirname(fileURLToPath(import.meta.url)), "../../../packs/id");
const regime = JSON.parse(readFileSync(join(pack, "regime.json"), "utf8")) as Regime;
const on = (treatmentId: string, date: string) => resolveTaxAtDate(regime, { treatmentId, date });
const value = (treatmentId: string, date: string) => on(treatmentId, date)[0]?.rate.value;
const dictionary = (file: string) =>
  JSON.parse(readFileSync(join(pack, "dictionaries", file), "utf8")) as Dictionary;
const incomeTaxes = regime.taxes.filter((tax) =>
  ["pph21", "pph22", "pph23", "pph4-2", "pph26", "pph15", "corporate-income-tax"].includes(tax.id));

test("every income-tax treatment has a chargeability that fits its semantic code", () => {
  assert.equal(incomeTaxes.length, 7);
  for (const tax of incomeTaxes) {
    for (const item of tax.treatments) {
      const expected = tax.id === "corporate-income-tax" ? ["charged"]
        : item.semantic_code === "final" ? ["final_withheld"]
        : item.semantic_code === "exempt" ? ["exempt"]
        : ["withheld", "final_withheld"];
      assert.ok(expected.includes(item.chargeability!), `${item.id}: ${item.chargeability}`);
      if (item.semantic_code === "exempt") {
        assert.ok(item.rates.every((version) => version.rate.value === undefined), item.id);
      }
    }
  }
  assert.equal(on("pph26", "2026-01-01")[0]?.chargeability, "final_withheld");
});

test("income-tax treatment names are unique and tax notes make no coverage claims", () => {
  for (const tax of incomeTaxes) {
    const names = tax.treatments.map((item) => item.name);
    assert.equal(new Set(names).size, names.length, tax.id);
    assert.doesNotMatch(tax.notes ?? "", /not encoded|unencoded|remain absent/, tax.id);
  }
});

test("PPh 21 for graduate interns is borne by the state for October 2025 to December 2026", () => {
  assert.deepEqual(on("pph21-dtp-internship", "2025-09-30"), []);
  for (const date of ["2025-10-01", "2026-12-31"]) {
    const row = on("pph21-dtp-internship", date)[0]!;
    assert.equal(row.rate.value, undefined);
    assert.equal(row.legalCitations[0]?.instrument_id, "pmk-6-2026");
  }
  assert.deepEqual(on("pph21-dtp-internship", "2027-01-01"), []);
});

test("PPh 21 without a tax number adds 20% to the tax and is not a rate of its own", () => {
  assert.deepEqual(on("pph21-no-npwp", "2008-12-31"), []);
  const row = on("pph21-no-npwp", "2026-06-01")[0]!;
  assert.equal(row.rate.value, undefined);
  assert.match(row.rate.base_formula!, /^1\.2 \*/);
  assert.match(row.notes!, /NIK/);
});

test("dividends change on 2 November 2020", () => {
  const individual = "pph4-2-dividend-individual";
  const method = (id: string) =>
    incomeTaxes.flatMap((tax) => tax.treatments).find((item) => item.id === id)?.collection?.method;
  assert.equal(value(`${individual}-withheld`, "2020-11-01"), "0.10");
  assert.deepEqual(on(individual, "2020-11-01"), []);
  assert.deepEqual(on(`${individual}-withheld`, "2020-11-02"), []);
  assert.equal(value(individual, "2020-11-02"), "0.10");
  assert.equal(method(`${individual}-withheld`), "withholding");
  assert.equal(method(individual), "self_assessment");
  const company = "pph23-dividend-domestic-company";
  assert.match(on(company, "2020-11-01")[0]!.rate.notes!, /25%/);
  assert.match(on(company, "2020-11-02")[0]!.rate.notes!, /whatever the size/);
  assert.equal(on(company, "2026-01-01")[0]?.chargeability, "exempt");
});

test("treasury bills, phone credit and very luxurious goods start with their regulations", () => {
  for (const [id, before, start, rate] of [
    ["pph4-2-treasury-bill-discount", "2008-04-03", "2008-04-04", "0.20"],
    ["pph22-phone-credit", "2021-01-31", "2021-02-01", "0.005"],
    ["pph22-luxury-housing", "2019-06-18", "2019-06-19", "0.01"],
    ["pph22-luxury-vehicles", "2019-06-18", "2019-06-19", "0.05"],
  ] as const) {
    assert.deepEqual(on(id, before), [], id);
    assert.equal(value(id, start), rate, id);
    assert.equal(value(id, "2026-12-30"), rate, id);
  }
});

test("a company that is not listed finds the general 22% for 2020 and 2021", () => {
  for (const date of ["2020-01-01", "2021-12-31", "2022-01-01"]) {
    assert.equal(value("corporate-standard", date), "0.22", date);
    assert.equal(value("corporate-listed", date), "0.19", date);
    assert.equal(value("corporate-31e", date), "0.11", date);
  }
});

test("each PPh 21 DTP code cites the regulation of its first year", () => {
  const known = new Set(regime.instruments!.map((item) => item.id));
  for (const entry of dictionary("kbli-pph21-dtp.json").entries) {
    const first = entry.effective_from === "2025-01-01" ? "pmk-10-2025" : "pmk-72-2025";
    assert.deepEqual(entry.legal_citations!.map((item) => item.instrument_id), [first, "pmk-105-2025"], entry.code);
  }
  for (const file of ["kbli-pph21-dtp.json", "pph23-services.json", "ptkp-status.json"]) {
    for (const entry of dictionary(file).entries) {
      for (const item of entry.legal_citations ?? []) assert.ok(known.has(item.instrument_id!), `${file} ${entry.code}`);
    }
  }
  const aviation = dictionary("kap-kjs.json").entries.find((entry) => entry.code === "411129-600");
  assert.equal(aviation?.maps_to?.treatment_id, "pph15-domestic-charter-flight");
});
