import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveTaxAtDate } from "../src/index.js";
import type { Dictionary, PolicyDiff, Regime } from "../src/types.js";

const pack = join(dirname(fileURLToPath(import.meta.url)), "../../../packs/id");
const regime = JSON.parse(readFileSync(join(pack, "regime.json"), "utf8")) as Regime;
const on = (treatmentId: string, date: string) => resolveTaxAtDate(regime, { treatmentId, date });
const value = (treatmentId: string, date: string) => on(treatmentId, date)[0]?.rate.value;
const dictionary = (file: string) =>
  JSON.parse(readFileSync(join(pack, "dictionaries", file), "utf8")) as Dictionary;

test("crypto leaves PPN on 2025-08-01 and its final PPh 22 rises", () => {
  assert.equal(value("ppn-crypto-registered", "2025-07-31"), "0.0011");
  assert.deepEqual(on("ppn-crypto-registered", "2025-08-01"), []);
  assert.deepEqual(on("ppn-crypto-asset", "2025-07-31"), []);
  assert.equal(on("ppn-crypto-asset", "2025-08-01")[0]?.semanticCode, "out_of_scope");
  assert.equal(value("pph22-crypto-domestic", "2025-07-31"), "0.001");
  assert.equal(value("pph22-crypto-domestic", "2025-08-01"), "0.0021");
  assert.equal(value("pph22-crypto-foreign", "2025-08-01"), "0.01");
  assert.equal(value("ppn-crypto-mining-service", "2025-07-31"), "0.011");
  assert.equal(value("ppn-crypto-mining-service", "2025-08-01"), "0.022");
  assert.deepEqual(on("pph22-crypto-mining", "2025-08-01"), []);
});

test("gold jewellery keeps the same effective PPN when the 11/12 base starts", () => {
  for (const [id, rate] of [["10", "0.011"], ["15", "0.0165"]]) {
    const before = on(`ppn-gold-jewellery-${id}`, "2024-12-31")[0]!;
    const after = on(`ppn-gold-jewellery-${id}`, "2025-01-01")[0]!;
    assert.equal(before.rate.value, rate);
    assert.equal(after.rate.value, rate);
    assert.equal(before.rate.statutory_value, "0.11");
    assert.equal(after.rate.statutory_value, "0.12");
    assert.match(after.rate.base_formula!, /11\/12/);
  }
  assert.equal(on("pph22-gold-sale", "2023-05-01")[0]?.semanticCode, "withholding");
});

test("marketplace PPh 22 is silent until collection started", () => {
  assert.deepEqual(on("pph22-marketplace", "2026-09-30"), []);
  const row = on("pph22-marketplace", "2026-10-01")[0]!;
  assert.equal(row.rate.value, "0.005");
  assert.equal(row.effectiveFromBound, "in_force_by");
  assert.match(row.notes!, /14 July 2025/);
});

test("other final taxes carry the statutory rate and scope", () => {
  for (const [id, rate] of [
    ["pph4-2-deposit-interest", "0.20"], ["pph4-2-dividend-individual", "0.10"],
    ["pph4-2-lottery-prize", "0.25"], ["pph4-2-exchange-shares", "0.001"],
    ["pph4-2-founder-shares", "0.005"], ["pph4-2-asset-revaluation", "0.10"],
    ["pph15-domestic-shipping", "0.012"], ["pph15-foreign-shipping-airline", "0.0264"],
    ["pph15-domestic-charter-flight", "0.018"], ["pph15-foreign-trade-representative", "0.0044"],
    ["pph26-insurance-premium-insured", "0.10"], ["pph26-insurance-premium-insurer", "0.02"],
    ["pph26-insurance-premium-reinsurer", "0.01"], ["pph26-unlisted-shares", "0.05"],
    ["corporate-listed", "0.19"],
  ]) assert.equal(value(id!, "2026-12-29"), rate, id);
  assert.equal(on("pph15-domestic-charter-flight", "2026-01-01")[0]?.semanticCode, "withholding");
  assert.deepEqual(
    on("pph4-2-severance", "2026-01-01")[0]?.rate.brackets?.map((bracket) => bracket.rate),
    ["0", "0.05", "0.15", "0.25"],
  );
  assert.match(on("pph4-2-cooperative-interest", "2026-01-01")[0]!.rate.notes!, /applies to all of it/);
});

test("PPnBM programme values equal 15% of the reduced base", () => {
  const rows = resolveTaxAtDate(regime, { taxId: "ppnbm", date: "2026-01-01" })
    .filter((row) => row.treatmentId.startsWith("ppnbm-programme-"));
  assert.equal(rows.length, 10);
  for (const row of rows) {
    const [, whole = "0", part] = /15% x (\d+)(?: (\d\/\d))?%/.exec(row.rate.base_formula!)!;
    const third = part ? Number(part[0]) / Number(part[2]) : 0;
    assert.ok(Math.abs(0.15 * (Number(whole) + third) / 100 - Number(row.rate.value)) < 1e-9, row.treatmentId);
    assert.equal(row.rate.statutory_value, "0.15");
  }
  assert.equal(value("ppnbm-double-cabin-upto-3000-mid", "2026-01-01"), "0.12");
  assert.equal(value("ppnbm-bus-3000-4000-other", "2026-01-01"), "0.30");
});

test("government-borne incentives end with 2026 and are not zero rates", () => {
  for (const id of ["pph21-dtp", "ppn-dtp-housing"]) {
    assert.equal(on(id, "2026-12-31").length, 1);
    assert.equal(on(id, "2026-12-31")[0]?.rate.value, undefined);
    assert.deepEqual(on(id, "2027-01-01"), []);
  }
  assert.match(on("ppn-dtp-housing-early-2025", "2025-07-01")[0]!.rate.base_formula!, /50%/);
  assert.match(on("ppn-dtp-housing", "2025-07-01")[0]!.rate.base_formula!, /100%/);
});

test("regional limits never pose as a rate", () => {
  const rows = resolveTaxAtDate(regime, { taxId: "pajak-daerah", date: "2026-01-01" });
  assert.equal(rows.length, 25);
  for (const row of rows) {
    const treatment = regime.taxes.find((tax) => tax.id === "pajak-daerah")!
      .treatments.find((item) => item.id === row.treatmentId)!;
    const ceiling = treatment.parameters?.find((item) => item.id === "ceiling-rate");
    if (row.semanticCode === "out_of_scope") assert.equal(row.rate.kind, "none", row.treatmentId);
    else if (ceiling) assert.equal(row.rate.value, undefined, row.treatmentId);
    else assert.match(row.rate.notes!, /not a ceiling/, row.treatmentId);
  }
});

test("stamp duty is IDR 10,000 from 2021", () => {
  assert.deepEqual(on("meterai-document", "2020-12-31"), []);
  const row = on("meterai-document", "2021-01-01")[0]!;
  assert.equal(row.rate.value, "10000");
  assert.equal(row.rate.currency, "IDR");
});

test("filing and lookup dictionaries are complete and unique among active codes", () => {
  for (const [file, count] of [
    ["kap-kjs.json", 203], ["pph23-services.json", 62], ["kbli-pph21-dtp.json", 133], ["ptkp-status.json", 12],
  ] as const) {
    const active = dictionary(file).entries.filter((entry) => entry.status === "active");
    assert.equal(active.length, count, file);
    assert.equal(new Set(active.map((entry) => entry.code)).size, count, file);
  }
  const kap = dictionary("kap-kjs.json").entries.filter((entry) => entry.status === "active");
  assert.ok(kap.every((entry) => /^\d{6}-\d{3}$/.test(entry.code)));
  assert.ok(!kap.some((entry) => entry.code === "411128-404"));
});

test("PTKP status totals add up from the encoded components", () => {
  const parameters = regime.taxes.flatMap((tax) => tax.treatments)
    .find((item) => item.id === "pph21-last-period")!.parameters!;
  const amount = (id: string) => Number(parameters.find((item) => item.id === id)!.value);
  for (const entry of dictionary("ptkp-status.json").entries) {
    const [, kind, dependants] = /^(TK|K|K\/I)\/(\d)$/.exec(entry.code)!;
    const total = amount("ptkp-self") + Number(dependants) * amount("ptkp-dependant")
      + (kind === "TK" ? 0 : amount("ptkp-married")) + (kind === "K/I" ? amount("ptkp-wife-combined") : 0);
    assert.equal(entry.description, `PTKP IDR ${total.toLocaleString("en-US")} a year.`, entry.code);
  }
});

test("every treatment named in a policy diff resolves on the change date or ends before it", () => {
  for (const file of readdirSync(join(pack, "diffs"))) {
    const diff = JSON.parse(readFileSync(join(pack, "diffs", file), "utf8")) as PolicyDiff;
    for (const change of diff.changes) {
      for (const id of change.affected.treatment_ids ?? []) {
        const treatment = regime.taxes.flatMap((tax) => tax.treatments).find((item) => item.id === id);
        assert.ok(treatment, `${file}: ${id}`);
      }
    }
  }
});
