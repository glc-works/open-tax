import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveTaxAtDate, validatePack } from "../src/index.js";
import type { Dictionary, PolicyDiff, Regime } from "../src/types.js";
import { validateRepository } from "../src/cli.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function loadRegime(packId: string): Regime {
  return JSON.parse(readFileSync(join(repoRoot, "packs", packId, "regime.json"), "utf8")) as Regime;
}

function loadDictionary(packId: string, file: string): Dictionary {
  return JSON.parse(
    readFileSync(join(repoRoot, "packs", packId, "dictionaries", file), "utf8"),
  ) as Dictionary;
}

test("repository validation counts the new jurisdiction packs without a fixed total", () => {
  const report = validateRepository(repoRoot);
  const errors = report.issues.filter((item) => item.level === "error");
  assert.equal(report.valid, true, JSON.stringify(errors, null, 2));
  assert.ok(report.packs >= 5);
});

test("Singapore, Malaysia, China, and India packs validate on their own", () => {
  for (const packId of ["sg", "my", "cn", "in"]) {
    const regime = loadRegime(packId);
    const result = validatePack(regime, { expectedPackId: packId });
    const errors = result.issues.filter((item) => item.level === "error");
    assert.equal(result.valid, true, `${packId}: ${JSON.stringify(errors, null, 2)}`);
  }
});

test("the four packs have complete treatments, unique names and linked versions", () => {
  const day = 86_400_000;
  for (const packId of ["sg", "my", "cn", "in"]) {
    const regime = loadRegime(packId);
    assert.ok((regime.instruments ?? []).length > 0, packId);
    const mapped = new Set(regime.semantic_mappings.map((mapping) => mapping.treatment_id));
    for (const tax of regime.taxes) {
      const names = tax.treatments.map((treatment) => treatment.name);
      assert.equal(new Set(names).size, names.length, `${packId} ${tax.id}`);
      for (const treatment of tax.treatments) {
        assert.ok(treatment.chargeability, treatment.id);
        assert.ok(mapped.has(treatment.id), treatment.id);
        treatment.rates.forEach((version, index) => {
          for (const band of version.rate.brackets ?? []) {
            assert.ok(Number(band.rate) <= 0.24, version.id);
          }
          const next = treatment.rates[index + 1];
          if (!next) return;
          const gap = Date.parse(next.effective_from) - Date.parse(version.effective_to ?? "");
          const linked = version.superseded_by === next.id && next.successor_of === version.id;
          assert.equal(linked, gap === day, `${version.id} to ${next.id}`);
        });
      }
    }
  }
});

test("Singapore GST steps from 3% to 9%, with zero, exempt, and out of scope kept apart", () => {
  const regime = loadRegime("sg");
  const standard = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "sg-gst-standard" })[0];

  assert.equal(standard("2002-12-31")?.rate.value, "0.03");
  assert.equal(standard("2003-01-01")?.rate.value, "0.04");
  assert.equal(standard("2004-01-01")?.rate.value, "0.05");
  assert.equal(standard("2007-07-01")?.rate.value, "0.07");
  assert.equal(standard("2023-01-01")?.rate.value, "0.08");
  assert.equal(standard("2024-01-01")?.versionId, "sg-gst-standard-9");
  assert.equal(standard("2024-06-01")?.rate.value, "0.09");

  const date = "2024-06-01";
  const zero = resolveTaxAtDate(regime, { date, treatmentId: "sg-gst-zero" })[0];
  const exempt = resolveTaxAtDate(regime, { date, treatmentId: "sg-gst-exempt" })[0];
  const outOfScope = resolveTaxAtDate(regime, { date, treatmentId: "sg-gst-out-of-scope" })[0];
  assert.equal(zero?.semanticCode, "zero");
  assert.equal(zero?.rate.value, "0");
  assert.equal(zero?.inputCredit, "creditable");
  assert.equal(exempt?.semanticCode, "exempt");
  assert.equal(exempt?.inputCredit, "see_citation");
  assert.equal(outOfScope?.semanticCode, "out_of_scope");
  assert.notEqual(exempt?.treatmentId, outOfScope?.treatmentId);
});

test("Singapore reverse charge and overseas vendor registration start on 2020-01-01", () => {
  const regime = loadRegime("sg");
  const beforeRc = resolveTaxAtDate(regime, {
    date: "2019-12-31",
    treatmentId: "sg-gst-reverse-charge",
  });
  const beforeOvr = resolveTaxAtDate(regime, { date: "2019-12-31", treatmentId: "sg-gst-ovr" });
  assert.deepEqual(beforeRc, []);
  assert.deepEqual(beforeOvr, []);

  const rc = resolveTaxAtDate(regime, { date: "2020-01-01", treatmentId: "sg-gst-reverse-charge" })[0];
  const ovr = resolveTaxAtDate(regime, { date: "2020-01-01", treatmentId: "sg-gst-ovr" })[0];
  assert.equal(rc?.rate.value, "0.07");
  assert.equal(rc?.semanticCode, "reverse_charge");
  assert.equal(ovr?.rate.value, "0.07");
  assert.equal(ovr?.treatmentId, "sg-gst-ovr");
});

test("Singapore corporate tax is 17% and director withholding moves from 22% to 24%", () => {
  const regime = loadRegime("sg");
  const cit = resolveTaxAtDate(regime, { date: "2024-01-01", treatmentId: "sg-cit-standard" })[0];
  assert.equal(cit?.rate.value, "0.17");

  const before = resolveTaxAtDate(regime, { date: "2022-12-31", treatmentId: "sg-wht-director" })[0];
  const after = resolveTaxAtDate(regime, { date: "2023-01-01", treatmentId: "sg-wht-director" })[0];
  assert.equal(before?.versionId, "sg-wht-director-22");
  assert.equal(before?.rate.value, "0.22");
  assert.equal(after?.versionId, "sg-wht-director-24");
  assert.equal(after?.rate.value, "0.24");
  assert.equal(
    resolveTaxAtDate(regime, { date: "2024-01-01", treatmentId: "sg-wht-director" })[0]?.rate.value,
    "0.24",
  );
});

test("Singapore exemption schemes hold tax rates, not exempt shares", () => {
  const regime = loadRegime("sg");
  const bands = (date: string, treatmentId: string) =>
    resolveTaxAtDate(regime, { date, treatmentId })[0]?.rate.brackets?.map((band) => [
      band.up_to,
      band.rate,
    ]);
  assert.deepEqual(bands("2026-06-01", "sg-cit-pte"), [
    ["10000", "0.0425"],
    ["200000", "0.085"],
    [undefined, "0.17"],
  ]);
  assert.deepEqual(bands("2019-06-01", "sg-cit-pte"), [
    ["10000", "0.0425"],
    ["300000", "0.085"],
    [undefined, "0.17"],
  ]);
  assert.deepEqual(bands("2026-06-01", "sg-cit-sute"), [
    ["100000", "0.0425"],
    ["200000", "0.085"],
    [undefined, "0.17"],
  ]);
});

test("Singapore withholding has dated S-REIT, author and entertainer rates", () => {
  const regime = loadRegime("sg");
  const rate = (date: string, treatmentId: string) =>
    resolveTaxAtDate(regime, { date, treatmentId })[0]?.rate.value;
  assert.equal(rate("2005-02-17", "sg-wht-sreit"), undefined);
  assert.equal(rate("2030-12-31", "sg-wht-sreit"), "0.10");
  assert.equal(rate("2031-01-01", "sg-wht-sreit"), undefined);
  assert.equal(rate("2022-03-31", "sg-wht-entertainer"), "0.10");
  assert.equal(rate("2022-04-01", "sg-wht-entertainer"), "0.15");
  assert.equal(rate("2024-06-01", "sg-wht-interest"), "0.15");
  assert.equal(rate("2024-06-01", "sg-wht-royalty"), "0.10");
});

test("Singapore taxes author royalties on a base that grows from 2026 to 2028", () => {
  const regime = loadRegime("sg");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "sg-wht-author-royalty" })[0]?.rate;
  const expected: [string, string, RegExp][] = [
    ["2022-12-31", "0.22", /lower of net royalties and 10% of gross/],
    ["2023-01-01", "0.24", /lower of net royalties and 10% of gross/],
    ["2025-12-31", "0.24", /lower of net royalties and 10% of gross/],
    ["2026-01-01", "0.24", /lower of net royalties and 40% of gross/],
    ["2027-01-01", "0.24", /lower of net royalties and 70% of gross/],
    ["2028-01-01", "0.24", /^net royalties/],
  ];
  for (const [date, statutory, base] of expected) {
    assert.equal(on(date)?.value, undefined, date);
    assert.equal(on(date)?.statutory_value, statutory, date);
    assert.match(on(date)?.base_formula ?? "", base);
  }
});

test("Singapore withholding under IRAS footnote 1 is final and names the other rates", () => {
  const regime = loadRegime("sg");
  for (const id of [
    "sg-wht-interest",
    "sg-wht-royalty",
    "sg-wht-knowhow",
    "sg-wht-movable-rent",
    "sg-wht-aircraft-charter",
  ]) {
    const treatment = regime.taxes.flatMap((tax) => tax.treatments).find((item) => item.id === id);
    assert.equal(treatment?.chargeability, "final_withheld", id);
    assert.match(treatment?.rates[0]?.notes ?? "", /operations in Singapore .*17%.*24%/, id);
    const rule = regime.semantic_mappings.find((item) => item.treatment_id === id)?.rule;
    assert.match(rule ?? "", /operations outside Singapore/, id);
  }
});

test("Singapore exempt supplies split where the list grew", () => {
  const regime = loadRegime("sg");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "sg-gst-exempt" })[0]?.versionId;
  assert.equal(on("2012-09-30"), "sg-gst-exempt-1994");
  assert.equal(on("2012-10-01"), "sg-gst-exempt-2012");
  assert.equal(on("2020-01-01"), "sg-gst-exempt-2020");
});

test("Singapore GST F5 dictionary follows the revised return numbering", () => {
  const dictionary = loadDictionary("sg", "gst-f5-boxes.json");
  assert.equal(dictionary.dictionary_id, "sg-gst-f5-boxes");
  const codes = dictionary.entries.map((entry) => entry.code);
  assert.deepEqual(codes, [
    ...Array.from({ length: 9 }, (_, index) => String(index + 1)),
    "10a", "10b", "10c", "11", "12", "13a", "13b", "14",
  ]);
  const reverseCharge = dictionary.entries.find((entry) => entry.code === "12");
  assert.equal(reverseCharge?.maps_to?.treatment_id, "sg-gst-reverse-charge");
  assert.match(reverseCharge?.description ?? "", /Box 14 on the earlier/);
});

test("Malaysia service tax and sales tax are not creditable", () => {
  const regime = loadRegime("my");
  const date = "2026-01-01";
  for (const treatmentId of [
    "my-service-tax-standard",
    "my-service-tax-first-schedule-6",
    "my-service-tax-credit-card",
    "my-sales-tax-standard",
    "my-sales-tax-reduced",
  ]) {
    const row = resolveTaxAtDate(regime, { date, treatmentId })[0];
    assert.equal(row?.inputCredit, "not_creditable", treatmentId);
  }
});

test("Malaysia service tax moves from 6% to 8% on 2024-03-01", () => {
  const regime = loadRegime("my");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "my-service-tax-standard" })[0];
  assert.equal(on("2024-02-29")?.rate.value, "0.06");
  assert.equal(on("2024-03-01")?.versionId, "my-service-tax-standard-8");
  assert.equal(on("2024-03-01")?.rate.value, "0.08");
});

test("Malaysia rental and leasing is 8% in 2025, then joins the First Schedule at 6%", () => {
  const regime = loadRegime("my");
  const rental = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "my-service-tax-rental-leasing" });
  assert.deepEqual(rental("2025-06-30"), []);
  assert.equal(rental("2025-07-01")[0]?.rate.value, "0.08");
  assert.equal(rental("2025-12-31")[0]?.versionId, "my-service-tax-rental-leasing-8");
  assert.deepEqual(rental("2026-01-01"), []);

  const first = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "my-service-tax-first-schedule-6" })[0];
  assert.equal(first("2025-12-31")?.versionId, "my-service-tax-first-schedule-6-2025");
  assert.equal(first("2026-01-01")?.versionId, "my-service-tax-first-schedule-6-2026");
  assert.match(first("2026-01-01")?.notes ?? "", /rental or leasing/);
  assert.equal(first("2027-01-01")?.versionId, "my-service-tax-first-schedule-6-2027");
  assert.match(first("2027-01-01")?.notes ?? "", /aged person care/);
  assert.equal(first("2027-01-01")?.rate.value, "0.06");
});

test("Malaysia exempts aged person care up to a limit from 2027-01-01", () => {
  const regime = loadRegime("my");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "my-service-tax-aged-care-exempt" })[0];
  assert.equal(on("2026-12-31"), undefined);
  assert.equal(on("2027-01-01")?.semanticCode, "exempt");
  assert.equal(on("2027-01-01")?.rate.kind, "none");
  const treatment = regime.taxes
    .flatMap((tax) => tax.treatments)
    .find((item) => item.id === "my-service-tax-aged-care-exempt");
  assert.deepEqual(treatment?.parameters?.map((item) => item.value), ["8000", "267"]);
});

test("Malaysia withholding under s 109F is final, by Public Ruling 1/2010", () => {
  const row = resolveTaxAtDate(loadRegime("my"), { date: "2009-01-01", treatmentId: "my-wht-109f" })[0];
  assert.equal(row?.rate.value, "0.10");
  assert.equal(row?.effectiveFromBound, "in_force_by");
  assert.ok(row?.legalCitations.some((citation) => citation.instrument.includes("No. 1/2010")));
});

test("Malaysia card service tax is RM25 from the 2018 Order", () => {
  const regime = loadRegime("my");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "my-service-tax-credit-card" });
  assert.deepEqual(on("2018-08-31"), []);
  assert.equal(on("2018-09-01")[0]?.rate.value, "25");
  assert.equal(on("2018-09-01")[0]?.rate.currency, "MYR");
});

test("Malaysia sales tax 10% and 5% run from 2018-09-01 under three orders", () => {
  const regime = loadRegime("my");
  const version = (date: string, treatmentId: string) =>
    resolveTaxAtDate(regime, { date, treatmentId })[0];
  assert.equal(version("2018-08-31", "my-sales-tax-standard"), undefined);
  assert.equal(version("2018-09-01", "my-sales-tax-standard")?.versionId, "my-sales-tax-standard-10-2018");
  assert.equal(version("2022-06-01", "my-sales-tax-standard")?.versionId, "my-sales-tax-standard-10-2022");
  assert.equal(version("2025-06-30", "my-sales-tax-reduced")?.versionId, "my-sales-tax-reduced-5-2022");
  assert.equal(version("2025-07-01", "my-sales-tax-reduced")?.versionId, "my-sales-tax-reduced-5");
  assert.equal(version("2026-08-01", "my-sales-tax-reduced")?.versionId, "my-sales-tax-reduced-5-2026");
  assert.equal(version("2026-08-01", "my-sales-tax-standard")?.rate.value, "0.10");
  assert.equal(version("2026-08-01", "my-sales-tax-reduced")?.rate.value, "0.05");
});

test("Malaysia low value goods and digital services have their own dates", () => {
  const regime = loadRegime("my");
  const rate = (date: string, treatmentId: string) =>
    resolveTaxAtDate(regime, { date, treatmentId })[0]?.rate.value;
  assert.equal(rate("2023-12-31", "my-sales-tax-low-value-goods"), undefined);
  assert.equal(rate("2024-01-01", "my-sales-tax-low-value-goods"), "0.10");
  assert.equal(rate("2019-12-31", "my-service-tax-digital"), undefined);
  assert.equal(rate("2024-02-29", "my-service-tax-digital"), "0.06");
  assert.equal(rate("2024-03-01", "my-service-tax-digital"), "0.08");
});

test("Malaysia withholding answers for a 2024 payment, and the REIT 10% ends with YA 2025", () => {
  const regime = loadRegime("my");
  const rate = (date: string, treatmentId: string) =>
    resolveTaxAtDate(regime, { date, treatmentId })[0]?.rate.value;
  assert.equal(rate("2024-06-01", "my-wht-interest"), "0.15");
  assert.equal(rate("2024-06-01", "my-wht-royalty"), "0.10");
  assert.equal(rate("2024-06-01", "my-wht-107a-contractor"), "0.10");
  assert.equal(rate("2024-06-01", "my-wht-107a-employees"), "0.03");
  assert.equal(rate("2025-12-31", "my-wht-reit-other"), "0.10");
  assert.equal(rate("2026-01-01", "my-wht-reit-other"), undefined);
  assert.equal(rate("2026-01-01", "my-wht-reit-company"), "0.24");
});

test("Malaysia corporate tax is 24% with MSME tiers", () => {
  const regime = loadRegime("my");
  const cit = resolveTaxAtDate(regime, { date: "2024-01-01", treatmentId: "my-cit-standard" })[0];
  assert.equal(cit?.rate.value, "0.24");
  const msme = resolveTaxAtDate(regime, { date: "2023-01-01", treatmentId: "my-cit-msme" })[0];
  assert.equal(msme?.rate.kind, "schedule");
  assert.deepEqual(
    msme?.rate.brackets?.map((bracket) => bracket.rate),
    ["0.15", "0.17", "0.24"],
  );
  const first = (date: string) => {
    const band = resolveTaxAtDate(regime, { date, treatmentId: "my-cit-msme" })[0]?.rate.brackets?.[0];
    return [band?.up_to, band?.rate];
  };
  assert.deepEqual(first("2016-06-01"), ["500000", "0.19"]);
  assert.deepEqual(first("2018-06-01"), ["500000", "0.18"]);
  assert.deepEqual(first("2019-06-01"), ["500000", "0.17"]);
  assert.deepEqual(first("2022-06-01"), ["600000", "0.17"]);
});

test("China standard VAT steps from 17% to 16% to 13% and the 2026 VAT Law", () => {
  const regime = loadRegime("cn");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "cn-vat-standard" })[0];
  assert.equal(on("2018-04-30")?.rate.value, "0.17");
  assert.equal(on("2018-05-01")?.versionId, "cn-vat-standard-16");
  assert.equal(on("2018-05-01")?.rate.value, "0.16");
  assert.equal(on("2019-03-31")?.rate.value, "0.16");
  assert.equal(on("2019-04-01")?.versionId, "cn-vat-standard-13");
  assert.equal(on("2019-04-01")?.rate.value, "0.13");
  assert.equal(on("2025-12-31")?.versionId, "cn-vat-standard-13");
  assert.equal(on("2026-01-01")?.versionId, "cn-vat-standard-13-law");
  assert.equal(on("2026-01-01")?.rate.value, "0.13");
});

test("China reduced 9% and 6% bands and the 3% simplified rate", () => {
  const regime = loadRegime("cn");
  const reduced = resolveTaxAtDate(regime, { date: "2019-04-01", treatmentId: "cn-vat-reduced-9" })[0];
  assert.equal(reduced?.rate.value, "0.09");

  const six = resolveTaxAtDate(regime, { date: "2016-05-01", treatmentId: "cn-vat-reduced-6" })[0];
  assert.equal(six?.versionId, "cn-vat-reduced-6-pilot");
  assert.equal(six?.rate.value, "0.06");
  assert.equal(six?.effectiveFromBound, "in_force_by");
  assert.ok(
    six?.legalCitations.some((citation) => citation.instrument.includes("财税〔2016〕36号")),
  );

  const simplified = resolveTaxAtDate(regime, {
    date: "2026-01-01",
    treatmentId: "cn-vat-simplified-3",
  })[0];
  assert.equal(simplified?.rate.value, "0.03");
  const before = resolveTaxAtDate(regime, {
    date: "2025-12-31",
    treatmentId: "cn-vat-simplified-3",
  })[0];
  assert.equal(before?.versionId, "cn-vat-simplified-3-2009");
});

test("China 13% goods band ends on 2017-06-30 and the 11% band starts by 2016-05-01", () => {
  const regime = loadRegime("cn");
  const rate = (date: string, treatmentId: string) =>
    resolveTaxAtDate(regime, { date, treatmentId })[0]?.rate.value;
  assert.equal(rate("2016-05-01", "cn-vat-reduced-9"), "0.11");
  assert.equal(rate("2017-06-30", "cn-vat-reduced-13-goods"), "0.13");
  assert.equal(rate("2017-07-01", "cn-vat-reduced-13-goods"), undefined);
});

test("China 1% and 5% collection rates end on 2027-12-31, with no 1% while 2022 income was exempt", () => {
  const regime = loadRegime("cn");
  const rate = (date: string, treatmentId: string) =>
    resolveTaxAtDate(regime, { date, treatmentId })[0]?.rate.value;
  assert.equal(rate("2022-03-31", "cn-vat-small-scale-1"), "0.01");
  assert.equal(rate("2022-04-01", "cn-vat-small-scale-1"), undefined);
  assert.equal(rate("2023-01-01", "cn-vat-small-scale-1"), "0.01");
  assert.equal(rate("2027-12-31", "cn-vat-small-scale-1"), "0.01");
  assert.equal(rate("2028-01-01", "cn-vat-small-scale-1"), undefined);
  assert.equal(rate("2016-05-01", "cn-vat-simplified-5"), "0.05");
  assert.equal(rate("2028-01-01", "cn-vat-simplified-5"), undefined);
});

test("China sends property of small-scale taxpayers to 5% until 2025 and to 3% after", () => {
  const regime = loadRegime("cn");
  const rule = (id: string) =>
    regime.semantic_mappings.find((item) => item.treatment_id === id)?.rule ?? "";
  assert.match(rule("cn-vat-simplified-5"), /31 December 2025 use it also for small-scale taxpayers/);
  assert.match(rule("cn-vat-simplified-3"), /are here from 1 January 2026/);
});

test("China has the sales limits below which small-scale taxpayers are exempt", () => {
  const treatments = loadRegime("cn").taxes.flatMap((tax) => tax.treatments);
  for (const id of ["cn-vat-small-scale-1", "cn-vat-simplified-3"]) {
    const parameters = treatments.find((item) => item.id === id)?.parameters ?? [];
    const value = (parameter: string) => parameters.find((item) => item.id === parameter);
    assert.equal(value("cn-vat-threshold-month")?.value, "100000", id);
    assert.equal(value("cn-vat-threshold-quarter")?.value, "300000", id);
    assert.equal(value("cn-vat-threshold-transaction")?.value, "1000", id);
    assert.equal(value("cn-vat-threshold-month")?.effective_from, "2026-01-01", id);
    assert.equal(value("cn-vat-threshold-month")?.effective_to, "2027-12-31", id);
  }
});

test("China withholds 10%, with 20% kept as the statutory rate", () => {
  const regime = loadRegime("cn");
  const rows = resolveTaxAtDate(regime, { date: "2008-01-01", semanticCode: "withholding" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.rate.value, "0.10");
  assert.equal(rows[0]?.rate.statutory_value, "0.20");
});

test("China small and low-profit enterprises pay an effective 5% from 2023 to 2027", () => {
  const regime = loadRegime("cn");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "cn-eit-small-low-profit" })[0];
  assert.equal(on("2022-12-31")?.rate.value, "0.20");
  assert.equal(on("2023-01-01")?.rate.value, "0.05");
  assert.equal(on("2023-01-01")?.rate.statutory_value, "0.20");
  assert.equal(on("2028-01-01"), undefined);
});

test("China tax classification sample uses 19-digit codes", () => {
  const dictionary = loadDictionary("cn", "tax-classification-codes.sample.json");
  assert.equal(dictionary.entries.length, 15);
  for (const entry of dictionary.entries) {
    assert.match(entry.code, /^\d{19}$/);
  }
});

test("India GST keeps 18% and 5%, and narrows 12% to bricks and tiles on 2025-09-22", () => {
  const regime = loadRegime("in");
  const standard = resolveTaxAtDate(regime, { date: "2025-09-22", treatmentId: "in-gst-standard" })[0];
  assert.equal(standard?.rate.value, "0.18");
  const reduced = resolveTaxAtDate(regime, { date: "2025-09-22", treatmentId: "in-gst-reduced-5" })[0];
  assert.equal(reduced?.rate.value, "0.05");

  const retired = resolveTaxAtDate(regime, {
    date: "2025-09-21",
    treatmentId: "in-gst-reduced-12",
  })[0];
  assert.equal(retired?.rate.value, "0.12");
  assert.equal(retired?.effectiveTo, "2025-09-21");
  const after = resolveTaxAtDate(regime, {
    date: "2025-09-22",
    treatmentId: "in-gst-reduced-12",
  })[0];
  assert.equal(after?.versionId, "in-gst-reduced-12-bricks");
  assert.equal(after?.rate.value, "0.12");
  assert.match(after?.notes ?? "", /6904 10 00/);
});

test("India pan masala and tobacco stay at 28% through 2026-01-31, then 40% on the retail price", () => {
  const regime = loadRegime("in");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "in-gst-tobacco-pan-masala" })[0];
  assert.equal(on("2025-09-21"), undefined);
  assert.equal(on("2026-01-31")?.rate.value, "0.28");
  assert.equal(on("2026-02-01")?.rate.value, "0.40");
  assert.match(on("2026-02-01")?.rate.base_formula ?? "", /retail sale price/);
});

test("India luxury GST moves from 28% to 40% on 2025-09-22 and stays open", () => {
  const regime = loadRegime("in");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "in-gst-luxury-28-40" })[0];
  assert.equal(on("2025-09-21")?.versionId, "in-gst-luxury-28");
  assert.equal(on("2025-09-21")?.rate.value, "0.28");
  assert.equal(on("2025-09-22")?.versionId, "in-gst-luxury-40");
  assert.equal(on("2026-02-01")?.versionId, "in-gst-luxury-40");
  assert.equal(on("2026-02-01")?.rate.value, "0.40");
  const rule = regime.semantic_mappings.find((m) => m.treatment_id === "in-gst-luxury-28-40")?.rule;
  assert.match(rule ?? "", /casinos/);
});

test("India zero is only exports and SEZ supplies; nil-rated supplies are exempt", () => {
  const regime = loadRegime("in");
  const zero = resolveTaxAtDate(regime, { date: "2026-03-01", semanticCode: "zero" });
  assert.deepEqual(zero.map((row) => row.treatmentId), ["in-gst-export-zero"]);
  assert.equal(zero[0]?.inputCredit, "creditable");
  const exempt = resolveTaxAtDate(regime, { date: "2026-03-01", semanticCode: "exempt" });
  assert.deepEqual(exempt.map((row) => row.treatmentId), ["in-gst-exempt"]);
  assert.equal(exempt[0]?.inputCredit, "not_creditable");
  const milk = loadDictionary("in", "hsn-sac.sample.json").entries.find((entry) => entry.code === "0401");
  assert.equal(milk?.maps_to?.treatment_id, "in-gst-exempt");
});

test("India limits zero-rated SEZ supplies to authorised operations from 2023-10-01", () => {
  const regime = loadRegime("in");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "in-gst-export-zero" })[0]?.versionId;
  assert.equal(on("2023-09-30"), "in-gst-export-zero-2017");
  assert.equal(on("2023-10-01"), "in-gst-export-zero-2023");
});

test("India diff of 2025-09-22 records the move from 28% to 18% and the new exemptions", () => {
  const diff = JSON.parse(
    readFileSync(
      join(repoRoot, "packs/in/diffs/2025-09-22-gst-council-56-rationalisation.json"),
      "utf8",
    ),
  ) as PolicyDiff;
  const change = (id: string) => diff.changes.find((item) => item.id === id);
  assert.equal(change("in-gst-28-to-18")?.before?.effective_rate, "0.28");
  assert.equal(change("in-gst-28-to-18")?.after?.effective_rate, "0.18");
  assert.deepEqual(change("in-gst-nil-exempt-2025")?.affected.treatment_ids, ["in-gst-exempt"]);
});

test("a rate with both values says how the law's rate becomes value", () => {
  for (const packId of ["sg", "my", "cn", "in"]) {
    for (const version of loadRegime(packId).taxes.flatMap((tax) =>
      tax.treatments.flatMap((treatment) => treatment.rates),
    )) {
      const { value, statutory_value: statutory, notes } = version.rate;
      if (value === undefined || statutory === undefined) continue;
      const share = /(\d+)% x \d+% = \d/.exec(notes ?? "");
      const target = /reduced? (?:it )?to (\d+)%/.exec(notes ?? "");
      assert.ok(share || target, version.id);
      const result = share
        ? (Number(statutory) * Number(share[1])) / 100
        : Number(target?.[1]) / 100;
      assert.ok(Math.abs(result - Number(value)) < 1e-9, version.id);
    }
  }
});

test("every treatment id written in the four packs exists", () => {
  for (const packId of ["sg", "my", "cn", "in"]) {
    const regime = loadRegime(packId);
    const known = new Set<string>();
    for (const tax of regime.taxes) {
      for (const treatment of tax.treatments) {
        known.add(treatment.id);
        treatment.rates.forEach((version) => known.add(version.id));
        treatment.parameters?.forEach((parameter) => known.add(parameter.id));
      }
    }
    regime.instruments?.forEach((instrument) => known.add(instrument.id));
    const folder = join(repoRoot, "packs", packId);
    const files = readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((file) =>
      /\.(json|md)$/.test(file),
    );
    const texts = files.map((file) => readFileSync(join(folder, file), "utf8"));
    for (const text of texts) {
      for (const [, id] of text.matchAll(/"id": "([^"]+)"/g)) known.add(id ?? "");
      for (const [, id] of text.matchAll(/"dictionary_id": "([^"]+)"/g)) known.add(id ?? "");
    }
    const pattern = new RegExp(`(?<![\\w./-])${packId}-(?:[a-z0-9]+-)*[a-z0-9]+(?![\\w/-])`, "g");
    texts.forEach((text, index) => {
      for (const [id] of text.matchAll(pattern)) {
        assert.ok(known.has(id), `${packId}/${files[index]}: ${id}`);
      }
    });
  }
});

test("India bricks have a 6% option without credit from 2022-04-01", () => {
  const regime = loadRegime("in");
  const on = (date: string) =>
    resolveTaxAtDate(regime, { date, treatmentId: "in-gst-bricks-6" })[0];
  assert.equal(on("2022-03-31"), undefined);
  assert.equal(on("2026-03-01")?.rate.value, "0.06");
  assert.equal(on("2026-03-01")?.inputCredit, "not_creditable");
});

test("India HSN/SAC dictionary is present", () => {
  const dictionary = loadDictionary("in", "hsn-sac.sample.json");
  assert.equal(dictionary.dictionary_id, "in-hsn-sac");
  assert.ok(dictionary.entries.length > 0);
  assert.ok(dictionary.entries.some((entry) => entry.code === "0401"));
});

test("a marginal bracket table names its base", () => {
  for (const packId of ["id", "sg", "my", "cn", "in"]) {
    for (const { id, rate } of loadRegime(packId).taxes.flatMap((tax) => tax.treatments.flatMap((item) => item.rates))) {
      if (rate.kind === "schedule" && rate.bracket_method === "marginal") {
        assert.ok(rate.base_formula, `${id}: base_formula`);
      }
    }
  }
});
