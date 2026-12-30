import assert from "node:assert/strict";
import { test } from "node:test";
import { loadDictionaries, loadPack, resolveTaxAtDate } from "../src/index.js";

const entries = loadDictionaries("id").find((item) => item.dictionary_id === "id-hs-import-duty")!.entries;

/** The general import duty of a tariff line on a date, as a consumer would look it up. */
function duty(code: string, date: string) {
  const lines = entries.filter(
    (entry) =>
      entry.code === code &&
      (entry.effective_from ?? "") <= date &&
      (entry.effective_to === undefined || date <= entry.effective_to),
  );
  assert.ok(lines.length < 2, `${code} has ${lines.length} lines on ${date}`);
  const target = lines[0]?.maps_to;
  if (!target) return undefined;
  return resolveTaxAtDate(loadPack("id"), { date, taxId: target.tax_id!, treatmentId: target.treatment_id! })[0]?.rate;
}

test("a tariff line leads to its import duty", () => {
  assert.equal(duty("01012100", "2026-12-30")?.value, "0");
  assert.equal(duty("33021010", "2026-12-30")?.value, "1.5");
  assert.equal(duty("63090000", "2026-12-30")?.value, "0.35");
  // The regulation prints an amount for all beer; a US copy of the schedule prints 90% for three lines.
  for (const code of ["22030011", "22030019", "22030091", "22030099"]) {
    const rate = duty(code, "2026-12-30");
    assert.deepEqual([rate?.kind, rate?.value, rate?.unit], ["specific", "14000", "per liter"]);
  }
});

test("later amendments of the tariff book change a line on their date", () => {
  assert.equal(duty("85176210", "2025-09-14")?.value, "0.1");
  assert.equal(duty("85176210", "2025-09-15")?.value, "0");
  assert.equal(duty("39011012", "2026-10-08")?.value, "0.1");
  assert.equal(duty("39011012", "2026-10-09")?.value, "0");
  assert.equal(duty("39011012", "2027-04-09")?.value, "0.1");
  assert.equal(duty("98451000", "2026-07-27"), undefined);
  assert.equal(duty("98451000", "2026-07-28")?.value, "0");
});

test("the tariff book is complete and every line has a heading", () => {
  const first = new Set(entries.filter((entry) => entry.effective_from === "2022-04-01").map((entry) => entry.code));
  assert.equal(first.size, 11552);
  assert.equal(new Set(entries.map((entry) => entry.code)).size, 11702);
  const headings = new Set(
    loadDictionaries("id").find((item) => item.dictionary_id === "id-hs-headings")!.entries.map((entry) => entry.code),
  );
  for (const entry of entries) assert.ok(headings.has(entry.code.slice(0, 4)), entry.code);
});

test("every line of chapter 98 says who may use it", () => {
  for (const entry of entries) {
    if (entry.code.startsWith("98")) assert.match(entry.maps_to?.notes ?? "", /^Only for /, entry.code);
  }
});

test("the HS lists of other taxes use lines of the tariff book", () => {
  const lines = new Set(entries.map((entry) => entry.code));
  // Two feed ingredients follow an older edition of the book.
  const old = new Set(["10059090", "29232010"]);
  for (const list of loadDictionaries("id")) {
    if (!/^id-hs-(pph|ppn)/.test(list.dictionary_id)) continue;
    for (const entry of list.entries) {
      if (entry.code.length === 8 && !old.has(entry.code)) assert.ok(lines.has(entry.code), `${list.dictionary_id} ${entry.code}`);
    }
  }
});
