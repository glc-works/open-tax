import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveTaxAtDate } from "../src/index.js";
import type { PolicyDiff, Regime } from "../src/types.js";

const pack = join(dirname(fileURLToPath(import.meta.url)), "../../../packs/id");
const regime = JSON.parse(readFileSync(join(pack, "regime.json"), "utf8")) as Regime;
const readme = readFileSync(join(pack, "README.md"), "utf8");
const on = (treatmentId: string, date: string) => resolveTaxAtDate(regime, { treatmentId, date });
const indirect = regime.taxes.filter((tax) => ["ppn", "ppnbm", "bea-meterai", "pajak-daerah"].includes(tax.id));
const treatment = (id: string) => indirect.flatMap((tax) => tax.treatments).find((item) => item.id === id)!;
const parameter = (id: string, key: string) => treatment(id).parameters?.find((item) => item.id === key);

test("payment issuers collect 11/111 of the inclusive price from 25 September 2026", () => {
  assert.deepEqual(on("ppn-spp-tdln", "2026-09-24"), []);
  const row = on("ppn-spp-tdln", "2026-09-25")[0]!;
  assert.match(row.rate.base_formula!, /11\/111 x price paid, PPN included/);
  assert.equal(row.rate.value, undefined);
  assert.ok(row.legalCitations.some((item) => item.instrument_id === "pmk-49-2026"));
});

test("air-ticket PPN is borne by the government only inside the two flight windows", () => {
  for (const [date, count] of [
    ["2026-03-13", 0], ["2026-03-14", 1], ["2026-03-29", 1], ["2026-03-30", 0],
    ["2026-12-21", 0], ["2026-12-22", 1], ["2027-01-10", 1], ["2027-01-11", 0],
  ] as const) assert.equal(on("ppn-dtp-air-ticket", date).length, count, date);
  assert.equal(parameter("ppn-dtp-air-ticket", "purchase-window-nataru-2026")?.value, "2026-10-20/2027-01-10");
});

test("low-carbon vehicles include flexy engines and the 2025 hybrid incentive", () => {
  const flexy = on("ppnbm-programme-flexy-engine", "2026-01-01")[0]!;
  assert.equal(flexy.rate.value, "0.08");
  assert.equal(parameter("ppnbm-dtp-hybrid-2025", "government-share")?.value, "0.03");
  assert.equal(on("ppnbm-dtp-hybrid-2025", "2025-12-31").length, 1);
  assert.deepEqual(on("ppnbm-dtp-hybrid-2025", "2026-01-01"), []);
});

test("the luxury line for homes is a dated, cited parameter", () => {
  const line = parameter("ppnbm-housing", "luxury-housing-threshold")!;
  assert.equal(line.value, "30000000000");
  assert.equal(line.effective_from, "2022-04-01");
  assert.equal(line.legal_citations?.[0]?.instrument_id, "pmk-15-03-2023");
});

test("stamp duty separates documents outside the tax from exempted ones", () => {
  assert.equal(on("meterai-non-objek", "2021-01-01")[0]?.semanticCode, "out_of_scope");
  assert.deepEqual(on("meterai-exempt-facility", "2022-01-11"), []);
  assert.equal(on("meterai-exempt-facility", "2022-01-12")[0]?.semanticCode, "exempt");
  assert.equal(parameter("meterai-exempt-facility", "exchange-trade-limit")?.value, "10000000");
});

test("electric vehicles and spas are kept out of the ordinary regional rows", () => {
  for (const id of ["daerah-pkb", "daerah-bbnkb"]) {
    const row = on(`${id}-renewable`, "2026-04-01")[0]!;
    assert.equal(row.semanticCode, "out_of_scope");
    assert.match(row.notes!, /exemption or reduction/);
    assert.match(treatment(id).notes!, /Permendagri 11\/2026/);
  }
  assert.doesNotMatch(treatment("daerah-pbjt-nightlife").name, /spa/i);
  assert.match(treatment("daerah-pbjt-nightlife").notes!, /3 January 2025.*rejected the challenge/);
});

test("input credit follows the regulation of each specific amount", () => {
  for (const id of [
    "ppn-besaran-agri", "ppn-besaran-used-vehicles", "ppn-besaran-parcel", "ppn-besaran-travel",
    "ppn-besaran-freight-forwarding", "ppn-besaran-religious-itemised", "ppn-besaran-religious-unsplit",
    "ppn-besaran-insurance-agent", "ppn-besaran-insurance-broker", "ppn-special-voucher-no-margin",
    "ppn-special-repossessed-collateral", "ppn-lpg-agent", "ppn-lpg-base",
  ]) assert.equal(treatment(id).input_credit, "not_creditable", id);
  assert.equal(treatment("ppn-tobacco-retail").input_credit, "creditable");
});

test("each PMK 11/2025 citation names one article and the start date article", () => {
  for (const item of treatments()) {
    for (const version of item.rates) {
      for (const cited of version.legal_citations.filter((entry) => entry.instrument_id === "pmk-11-2025")) {
        assert.match(cited.pinpoint!, /^Pasal \d+, (mengubah|menambah) .+; Pasal 22: sejak 1 Januari 2025$/, version.id);
      }
    }
  }
});

function treatments() {
  return indirect.flatMap((tax) => tax.treatments);
}

test("indirect-tax rows have unique names, a local name and a chargeability", () => {
  for (const tax of indirect) {
    assert.equal(new Set(tax.treatments.map((item) => item.name)).size, tax.treatments.length, tax.id);
    assert.doesNotMatch(tax.notes ?? "", /not encoded|unencoded/i, `${tax.id}: list gaps in README.md`);
    for (const item of tax.treatments) assert.ok(item.local_name && item.chargeability, item.id);
  }
});

test("every indirect-tax version that starts in 2020 or later has a policy diff", () => {
  const covered = new Set<string>();
  for (const file of readdirSync(join(pack, "diffs"))) {
    const diff = JSON.parse(readFileSync(join(pack, "diffs", file), "utf8")) as PolicyDiff;
    for (const change of diff.changes) {
      for (const id of change.affected.treatment_ids ?? []) covered.add(`${id} ${change.effective_from}`);
    }
  }
  const missing = treatments().flatMap((item) => item.rates
    .filter((version) => version.effective_from_bound === "exact" && version.effective_from >= "2020-01-01")
    .map((version) => `${item.id} ${version.effective_from}`)
    .filter((key) => !covered.has(key)));
  assert.deepEqual(missing, []);
});

test("README counts match the instruments list", () => {
  const list = regime.instruments!;
  assert.ok(readme.includes(`the ${list.length} laws and regulations`), `instruments: ${list.length}`);
  for (const status of ["in_force", "amended", "partly_revoked", "revoked", "lapsed"]) {
    const count = list.filter((item) => item.status === status).length;
    assert.ok(readme.includes(`| \`${status}\` | ${count} |`), `${status}: ${count}`);
  }
});
