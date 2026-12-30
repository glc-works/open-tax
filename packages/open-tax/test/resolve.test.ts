import assert from "node:assert/strict";
import { test } from "node:test";
import {
  explainNoMatch,
  getInstrument,
  getSchemas,
  listTreatments,
  loadPack,
  resolveTaxAtDate,
} from "../src/index.js";
import type { ResolveQuery } from "../src/types.js";
import { exampleRegime } from "./fixtures.js";

test("resolution is inclusive on both ends and does not evaluate formulas", () => {
  const regime = exampleRegime();
  const lastOldDay = resolveTaxAtDate(regime, {
    date: "2023-12-31",
    treatmentId: "example-standard",
  });
  assert.equal(lastOldDay.length, 1);
  assert.equal(lastOldDay[0]?.versionId, "example-standard-a");
  assert.equal(lastOldDay[0]?.rate.value, "0.10");

  const firstNewDay = resolveTaxAtDate(regime, {
    date: "2024-01-01",
    semanticCode: "standard",
  });
  assert.equal(firstNewDay.length, 1);
  assert.equal(firstNewDay[0]?.rate.kind, "formula");
  assert.equal(firstNewDay[0]?.rate.base_formula, "process.exit(1)");
  assert.equal(firstNewDay[0]?.rate.value, "0.11");
  assert.equal(firstNewDay[0]?.rate.statutory_value, "0.12");
});

test("a date before the encoded window returns nothing", () => {
  const found = resolveTaxAtDate(exampleRegime(), { date: "2019-12-31" });
  assert.deepEqual(found, []);
});

test("a calendar-invalid date is rejected", () => {
  assert.throws(
    () => resolveTaxAtDate(exampleRegime(), { date: "2024-02-31" }),
    TypeError,
  );
});

test("unknown ids, codes, keys and empty strings are errors, with close matches", () => {
  const ask = (query: object) => () =>
    resolveTaxAtDate(exampleRegime(), { date: "2025-01-01", ...query } as ResolveQuery);
  assert.throws(ask({ treatmentId: "example-standart" }), /Did you mean example-standard\?/);
  assert.throws(ask({ taxId: "VAT" }), /Unknown tax "VAT".*Did you mean vat\?/);
  assert.throws(ask({ semanticCode: "standrd" }), /Unknown semantic code.*Did you mean standard\?/);
  assert.throws(ask({ treatment_id: "example-standard" }), /Unknown query key.*Did you mean treatmentId/);
  assert.throws(ask({ treatmentId: "" }), /non-empty string/);
  assert.throws(ask({ taxId: null }), /non-empty string/);
  assert.equal(ask({ taxId: undefined })().length, 1);
  // A code of the vocabulary that the pack does not use is not a mistake.
  assert.deepEqual(ask({ semanticCode: "luxury" })(), []);
});

test("explainNoMatch tells a gap in the data from filters that exclude each other", () => {
  const regime = exampleRegime();
  const rates = regime.taxes[0]!.treatments[0]!.rates;
  rates[0]!.effective_from_bound = "in_force_by";
  const treatmentId = "example-standard";
  assert.equal(explainNoMatch(regime, { date: "2025-01-01" }), undefined);

  const before = explainNoMatch(regime, { date: "2019-12-31", treatmentId });
  assert.equal(before?.treatments[0]?.reason, "before_first_version");
  assert.equal(before?.treatments[0]?.versions.length, 2);
  assert.match(before?.message ?? "", /may have applied earlier/);

  rates[0]!.effective_to = "2022-12-31";
  assert.equal(
    explainNoMatch(regime, { date: "2023-06-01", treatmentId })?.treatments[0]?.reason,
    "between_versions",
  );
  rates[1]!.effective_to = "2024-12-31";
  assert.equal(
    explainNoMatch(regime, { date: "2025-06-01", treatmentId })?.treatments[0]?.reason,
    "after_last_version",
  );
  assert.deepEqual(explainNoMatch(regime, { date: "2025-06-01", semanticCode: "zero" })?.treatments, []);
});

test("a row carries every field of the regime that a caller needs, and is a copy", () => {
  const regime = exampleRegime();
  const treatment = regime.taxes[0]!.treatments[0]!;
  treatment.collection = { method: "invoice", interim: true };
  treatment.authority_codes = ["1"];
  treatment.parameters = [
    { id: "limit", name: "Limit", value: "10", effective_to: "2024-06-30" },
    { id: "limit", name: "Limit", value: "20", effective_from: "2024-07-01" },
    { id: "cap", name: "Cap", value: "5" },
  ];
  regime.instruments = [
    { id: "ex-2", instrument: "EX-2", title: "Two", status: "in_force", status_as_of: "2025-01-01", verification: { status: "unverified" } },
    { id: "ex-9", instrument: "EX-9", title: "Nine", status: "in_force", status_as_of: "2025-01-01", verification: { status: "unverified" } },
  ];
  treatment.rates[1]!.legal_citations[0]!.instrument_id = "ex-2";

  const on = (date: string) => resolveTaxAtDate(regime, { date })[0]!;
  const row = on("2025-01-01");
  assert.equal(row.rule, "Use for the example standard treatment only.");
  assert.equal(row.taxKind, "vat");
  assert.equal(row.currency, "USD");
  assert.deepEqual(row.collection, { method: "invoice", interim: true });
  assert.deepEqual(row.authorityCodes, ["1"]);
  assert.deepEqual(row.verification, { status: "unverified" });
  assert.deepEqual(row.parameters?.map((item) => item.value), ["20", "5"]);
  assert.deepEqual(on("2024-06-30").parameters?.map((item) => item.value), ["10", "5"]);
  assert.deepEqual(row.instruments?.map((item) => item.id), ["ex-2"]);
  assert.equal(on("2021-01-01").instruments, undefined);

  row.rate.value = "9";
  row.instruments![0]!.status = "revoked";
  assert.equal(on("2025-01-01").rate.value, "0.11");
  assert.equal(getInstrument(regime, "ex-2")?.status, "in_force");
  assert.equal(getInstrument(regime, "ex-1"), undefined);
});

test("every treatment field of the schema is returned or left out on purpose", () => {
  const schema = getSchemas().regime as {
    $defs: Record<"treatment" | "rateVersion", { properties: Record<string, unknown> }>;
  };
  const returned = [
    "id", "name", "local_name", "local_code", "semantic_code", "authority_codes", "chargeability",
    "input_credit", "collection", "parameters", "rates", "verification", "notes",
    "effective_from", "effective_to", "effective_from_bound", "rate", "legal_citations",
  ];
  // The links between versions matter to maintainers, not to a lookup on one date.
  const leftOut = ["successor_of", "superseded_by"];
  const fields = new Set([
    ...Object.keys(schema.$defs.treatment.properties),
    ...Object.keys(schema.$defs.rateVersion.properties),
  ]);
  assert.deepEqual([...fields].sort(), [...returned, ...leftOut].sort());
});

test("listTreatments gives the contents of a pack, with rates when a date is given", () => {
  const regime = loadPack("sg");
  const count = regime.taxes.reduce((sum, tax) => sum + tax.treatments.length, 0);
  assert.equal(listTreatments(regime).length, count);
  assert.equal(listTreatments(regime)[0]?.rate, undefined);
  const gst = listTreatments(regime, { taxId: "gst", semanticCode: "standard", date: "2024-06-01" });
  assert.ok(gst.every((row) => row.taxId === "gst" && row.semanticCode === "standard"));
  assert.equal(gst.find((row) => row.treatmentId === "sg-gst-standard")?.rate?.value, "0.09");
  assert.throws(() => listTreatments(regime, { taxId: "vat" }), /Unknown tax/);
});

test("a wrong argument gets a message that says what to pass", () => {
  const loose = resolveTaxAtDate as unknown as (...args: unknown[]) => unknown;
  assert.throws(() => loose("id", { date: "2025-06-01" }), /for example loadPack\("id"\)\. Received the string "id"/);
  assert.throws(() => loose(), /Expected a regime object/);
  assert.throws(() => loose(loadPack("sg")), /Expected a query object/);
});
