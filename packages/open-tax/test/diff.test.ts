import assert from "node:assert/strict";
import { test } from "node:test";
import { parseIsoDate } from "../src/dates.js";
import { diffPolicyChanges } from "../src/index.js";
import type { PolicyDiff } from "../src/types.js";
import { exampleRegime } from "./fixtures.js";

const diffs: PolicyDiff[] = [
  {
    schema_version: "1.0.0",
    id: "sample-diff",
    jurisdiction: "XX",
    title: "Sample",
    legal_basis: [{ title: "Example", instrument: "EX-2" }],
    changes: [
      {
        id: "rate",
        effective_from: "2024-01-01",
        change_type: "rate_change",
        summary: "Rate change.",
        affected: { semantic_codes: ["standard"], tax_ids: ["vat"] },
        migration_impact: { severity: "low", summary: "Update the rate." },
      },
      {
        id: "other",
        effective_from: "2020-01-01",
        effective_to: "2020-01-31",
        change_type: "clarification",
        summary: "Old note.",
        affected: { semantic_codes: ["exempt"] },
        migration_impact: { severity: "low", summary: "No system change." },
      },
    ],
  },
];

test("diffPolicyChanges filters authored diffs by date and semantic code", () => {
  const found = diffPolicyChanges(diffs, {
    from: "2024-01-01",
    to: "2024-12-31",
    semanticCodes: ["standard"],
  });
  assert.equal(found.length, 1);
  assert.deepEqual(
    found[0]?.changes.map((change) => change.id),
    ["rate"],
  );
  assert.equal(diffs[0]?.changes.length, 2);
});

test("a to-only filter includes changes inside the period", () => {
  assert.notEqual(parseIsoDate("0001-01-01"), undefined);
  const found = diffPolicyChanges(diffs, { to: "2020-12-31" });
  assert.deepEqual(
    found[0]?.changes.map((change) => change.id),
    ["other"],
  );
});

test("regime comparison reports manifest and mapping edits", () => {
  const before = exampleRegime();
  const after = exampleRegime();
  after.currency = "EUR";
  const mapping = after.semantic_mappings[0];
  assert.ok(mapping);
  mapping.rule = "A different selection rule for the same treatment.";
  const changes = diffPolicyChanges(before, after);
  assert.deepEqual(
    changes.map((change) => change.path).sort(),
    ["/", "/semantic_mappings"],
  );
});

test("diffPolicyChanges reports a regime edit without inventing a citation", () => {
  const before = exampleRegime();
  const after = exampleRegime();
  const version = after.taxes[0]?.treatments[0]?.rates[1];
  assert.ok(version);
  version.rate = { ...version.rate, value: "0.12" };
  const changes = diffPolicyChanges(before, after);
  assert.equal(changes.length, 1);
  assert.equal(changes[0]?.changeType, "modified");
  assert.equal(changes[0]?.versionId, "example-standard-b");
  assert.equal("legal_basis" in changes[0], false);
});

test("a filter rejects a date that does not exist and an unknown key, and takes treatment ids", () => {
  assert.throws(() => diffPolicyChanges(diffs, { from: "2025-13-01" }), TypeError);
  assert.throws(
    () => diffPolicyChanges(diffs, { treatmentId: ["a"] } as object),
    /Unknown filter key "treatmentId"\. Did you mean treatmentIds/,
  );
  assert.throws(() => diffPolicyChanges(diffs, { from: "2026-01-01", to: "2020-01-01" }), /later than filter\.to/);
  assert.throws(() => diffPolicyChanges(diffs, { treatmentIds: "a" } as object), /treatmentIds must be a list/);
  assert.throws(() => diffPolicyChanges(diffs, { semanticCodes: ["Standard"] } as object), /Did you mean standard/);
  assert.notEqual(diffPolicyChanges(diffs)[0]?.changes[0], diffs[0]?.changes[0]);
  const listed = structuredClone(diffs);
  listed[0]!.changes[0]!.affected.treatment_ids = ["example-standard"];
  const found = diffPolicyChanges(listed, { treatmentIds: ["example-standard"] });
  assert.deepEqual(found[0]?.changes.map((change) => change.id), ["rate"]);
  assert.deepEqual(diffPolicyChanges(listed, { treatmentIds: ["other"] }), []);
});

test("regime comparison names the instruments that changed", () => {
  const instrument = (id: string, status: "in_force" | "unknown" = "in_force") => ({
    id,
    instrument: id,
    title: id,
    status,
    status_as_of: "2025-01-01",
    verification: { status: "unverified" as const },
  });
  const before = { ...exampleRegime(), instruments: [instrument("a1"), instrument("b1"), instrument("c1")] };
  const after = { ...exampleRegime(), instruments: [instrument("a1"), instrument("b1", "unknown"), instrument("d1")] };
  assert.deepEqual(
    diffPolicyChanges(before, after).map((change) => [change.changeType, change.path]),
    [["modified", "/instruments/b1"], ["removed", "/instruments/c1"], ["added", "/instruments/d1"]],
  );
});

test("from and to select changes that start in the period, not older ones still in effect", () => {
  assert.deepEqual(
    diffPolicyChanges(diffs, { from: "2023-01-01" })[0]?.changes.map((change) => change.id),
    ["rate"],
  );
});
