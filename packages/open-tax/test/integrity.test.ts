import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkDictionaryAgainstPack,
  checkPolicyDiffAgainstPack,
  checkUnusedInstruments,
  loadPack,
  validateDictionary,
  validatePack,
  validatePolicyDiff,
} from "../src/index.js";
import type {
  Dictionary,
  Instrument,
  PolicyChange,
  PolicyDiff,
  Rate,
  RateVersion,
  Regime,
  Treatment,
  ValidationIssue,
} from "../src/types.js";
import { exampleRegime } from "./fixtures.js";

function check(change: (treatment: Treatment, regime: Regime) => void): ValidationIssue[] {
  const regime = exampleRegime();
  change(regime.taxes[0]!.treatments[0]!, regime);
  return validatePack(regime).issues;
}

function expectIssue(issues: ValidationIssue[], level: ValidationIssue["level"], message: RegExp): void {
  assert.ok(
    issues.some((item) => item.level === level && message.test(item.message)),
    `${String(message)} not in ${JSON.stringify(issues, null, 2)}`,
  );
}

const withRate = (rate: Rate) => check((treatment) => { treatment.rates[1]!.rate = rate; });

test("the fixture itself has nothing to report", () => {
  assert.deepEqual(check(() => undefined), []);
});

test("a percentage typed as a whole number is an error", () => {
  expectIssue(withRate({ kind: "ad_valorem", value: "11" }), "error", /above 1\. Write 11% as 0\.11/);
  expectIssue(withRate({ kind: "formula", statutory_value: "12", base_formula: "x" }), "error", /above 1/);
  assert.deepEqual(withRate({ kind: "ad_valorem", value: "1.00" }), []);
  assert.deepEqual(withRate({ kind: "specific", value: "25", currency: "USD", unit: "per kg" }), []);
});

test("a customs or excise duty may be above 100%, another tax may not", () => {
  const duty = (kind: "customs" | "excise" | "vat", value: string) => {
    const regime = structuredClone(loadPack("id"));
    const tax = regime.taxes.find((item) => item.id === "bea-masuk")!;
    tax.kind = kind;
    tax.treatments.find((item) => item.id === "bea-masuk-150")!.rates[0]!.rate.value = value;
    return validatePack(regime).issues.filter((item) => item.level === "error");
  };
  assert.deepEqual(duty("customs", "1.5"), []);
  assert.deepEqual(duty("excise", "1.5"), []);
  // 5% or 2.5% typed as a whole number is still caught.
  for (const typed of ["5", "2.5"]) expectIssue(duty("customs", typed), "error", /above 2/);
  expectIssue(duty("vat", "1.5"), "error", /above 1/);
});

test("a rate that leaves its meaning open is reported", () => {
  expectIssue(withRate({ kind: "specific", value: "25", currency: "USD" }), "error", /needs unit/);
  expectIssue(withRate({ kind: "formula", base_formula: " " }), "error", /base_formula is blank/);
  expectIssue(withRate({ kind: "formula", value: "0.1" }), "error", /formula rate needs base_formula/);
  expectIssue(withRate({ kind: "ad_valorem", value: "0.05", statutory_value: "0.11" }), "warning", /Say in base_formula/);
  assert.deepEqual(withRate({ kind: "ad_valorem", value: "0.05", statutory_value: "0.050" }), []);

  const base = (statutory_value: string, base_formula: string) =>
    withRate({ kind: "formula", statutory_value, base_formula });
  expectIssue(base("0.12", "12% x 11/12 x price"), "warning", /repeats the rate 12%/);
  expectIssue(base("0.12", "11/12 * 0.12 * price"), "warning", /repeats the rate/);
  expectIssue(base("0.025", "2.5 % of the price"), "warning", /repeats the rate 2\.5%/);
  for (const text of ["11/12 * price", "0.825 * price", "112% of cost", "0.125 * price", "5.12% of cost"]) {
    assert.deepEqual(base("0.12", text), [], text);
  }
  assert.deepEqual(base("0", "price"), []);
  // With value, the text may show how the law gets there.
  assert.deepEqual(withRate({ kind: "formula", value: "0.02", statutory_value: "0.12", base_formula: "12% less 10 points" }), []);
});

test("a review date in the future is reported", () => {
  const verification = { status: "unverified", reviewed_on: "2099-01-01" } as const;
  expectIssue(check((treatment) => { treatment.verification = verification; }), "warning", /reviewed_on 2099-01-01 is in the future/);
  expectIssue(check((treatment) => { treatment.rates[0]!.verification = verification; }), "warning", /in the future/);
  expectIssue(validatePolicyDiff(diffWith({}, { verification })).issues, "warning", /in the future/);
});

test("a real pack does not leave a rate out", () => {
  const real = (change: (treatment: Treatment) => void) =>
    check((treatment, regime) => {
      regime.pack_id = "de";
      regime.jurisdiction.code = "DE";
      change(treatment);
    });
  assert.deepEqual(real(() => undefined), []);
  expectIssue(real((treatment) => { treatment.rates[0]!.rate = { kind: "none" }; }), "warning", /is standard but its kind is none/);
  expectIssue(real((treatment) => { treatment.verification = { status: "structure_only" }; }), "warning", /structure_only, which means no rate/);
  expectIssue(real((treatment) => { treatment.notes = "Placeholder. Not a rate."; }), "error", /Template text/);
});

test("fields that do not belong to the rate kind are errors", () => {
  const brackets = [{ rate: "0.1" }];
  expectIssue(withRate({ kind: "ad_valorem", value: "0.1", brackets }), "error", /Only a schedule has brackets/);
  expectIssue(withRate({ kind: "ad_valorem", value: "0.1", currency: "USD" }), "error", /has no currency/);
  expectIssue(withRate({ kind: "none", statutory_value: "0.12" }), "error", /none rate/);
  assert.deepEqual(withRate({ kind: "none", value: "0.0" }), []);
});

test("brackets must be ordered, adjacent and say how they apply", () => {
  const bands = (brackets: Rate["brackets"], method: Rate["bracket_method"] = "marginal") =>
    check((treatment, regime) => {
      regime.schema_version = "1.1.0";
      treatment.rates[1]!.rate = { kind: "schedule", brackets: brackets!, bracket_method: method! };
    });
  assert.deepEqual(bands([{ up_to: "100", rate: "0.05" }, { over: "100.0", up_to: "900", rate: "0.1" }, { over: "900", rate: "0.2" }]), []);
  expectIssue(bands([{ over: "100", up_to: "50", rate: "0.1" }]), "error", /band is empty/);
  expectIssue(bands([{ up_to: "100", rate: "0.1" }, { over: "50", rate: "0.2" }]), "error", /overlap/);
  expectIssue(bands([{ rate: "0.1" }, { rate: "0.2" }]), "error", /Only the first band/);
  expectIssue(bands([{ up_to: "100", rate: "0.1" }, { over: "200", rate: "0.2" }]), "warning", /No band covers/);
  expectIssue(bands([{ up_to: "100", rate: "5" }]), "error", /above 1/);
  expectIssue(bands([{ over: "100", rate: "0.1" }]), "warning", /bands start at 100/);
  expectIssue(bands([{ up_to: "5", rate: "0.1" }]), "warning", /No band covers the base above 5/);
  assert.deepEqual(bands([{ over: "0", up_to: "5", rate: "0.1", notes: "Above 5 another table applies." }]), []);
  expectIssue(bands([{ rate: "0.1" }, { label: "b", rate: "0.2" }], "category"), "error", /needs a label/);
  assert.deepEqual(bands([{ label: "a", rate: "0.1" }, { label: "b", rate: "0.2" }], "category"), []);

  const plain: Rate = { kind: "schedule", brackets: [{ rate: "0.1" }] };
  expectIssue(withRate(plain), "warning", /marginal, whole_amount or category/);
  const current = check((treatment, regime) => {
    regime.schema_version = "1.1.0";
    treatment.rates[1]!.rate = plain;
  });
  expectIssue(current, "error", /marginal, whole_amount or category/);
});

test("the semantic code, the rate and chargeability agree", () => {
  const as = (code: Treatment["semantic_code"], chargeability: Treatment["chargeability"], rate: Rate) =>
    check((treatment, regime) => {
      treatment.semantic_code = code;
      regime.semantic_mappings[0]!.semantic_code = code;
      treatment.chargeability = chargeability!;
      treatment.rates.forEach((version) => { version.rate = rate; });
    });
  expectIssue(as("zero", "zero_rated", { kind: "ad_valorem", value: "0.11" }), "error", /carries a positive rate/);
  expectIssue(as("exempt", "exempt", { kind: "ad_valorem", value: "0.11" }), "error", /carries a positive rate/);
  expectIssue(as("exempt", "charged", { kind: "none" }), "warning", /exempt goes with exempt/);
  expectIssue(as("standard", "exempt", { kind: "ad_valorem", value: "0.1" }), "warning", /does not go with standard/);
  assert.deepEqual(as("zero", "zero_rated", { kind: "ad_valorem", value: "0" }), []);
  // The law may print 0% times the ordinary rate.
  assert.deepEqual(
    as("zero", "zero_rated", { kind: "formula", value: "0", statutory_value: "0.11", base_formula: "x" }),
    [],
  );
  expectIssue(check((treatment) => { delete treatment.chargeability; }), "warning", /has no chargeability/);
});

test("neighbouring versions are linked and leave no gap", () => {
  const unlink = (rates: RateVersion[]) => {
    delete rates[0]!.superseded_by;
    delete rates[1]!.successor_of;
  };
  expectIssue(check(({ rates }) => { unlink(rates); }), "warning", /not linked/);
  const early = "2022-12-31";
  expectIssue(check(({ rates }) => { rates[0]!.effective_to = early; }), "warning", /nothing applies between/);
  const apart = check(({ rates }) => { unlink(rates); rates[0]!.effective_to = early; });
  assert.deepEqual(apart.map((item) => item.level), ["info"]);
});

test("a parameter may repeat only for other dates", () => {
  const limit = { id: "limit", name: "Limit" };
  expectIssue(
    check((treatment) => { treatment.parameters = [limit, limit]; }),
    "error",
    /Duplicate parameter id limit/,
  );
  const dated = check((treatment, regime) => {
    regime.schema_version = "1.1.0";
    treatment.parameters = [
      { ...limit, effective_to: "2023-12-31" },
      { ...limit, effective_from: "2024-01-01" },
    ];
  });
  assert.deepEqual(dated, []);
});

test("two treatments of a tax with one name are reported", () => {
  const issues = check((treatment, regime) => {
    const twin = structuredClone(treatment);
    twin.id = "example-twin";
    twin.rates = [{ ...twin.rates[0]!, id: "example-twin-a" }];
    delete twin.rates[0]!.superseded_by;
    regime.taxes[0]!.treatments.push(twin);
    regime.semantic_mappings.push({ ...regime.semantic_mappings[0]!, treatment_id: twin.id });
  });
  assert.equal(issues.length, 1);
  expectIssue(issues, "warning", /example-twin has the same name as example-standard/);
});

test("messages name the property, the values and the item", () => {
  const issues = check((treatment) => {
    const version = treatment.rates[0] as unknown as Record<string, unknown>;
    version.efective_to = "2023-12-31";
    version.effective_to = "2023-02-30";
    (version.rate as { kind: string }).kind = "percent";
  });
  expectIssue(issues, "error", /^Unknown property "efective_to"\. Did you mean effective_to/);
  expectIssue(issues, "error", /^Must be one of: ad_valorem, .*Got "percent"/);
  expectIssue(issues, "error", /YYYY-MM-DD\. Got "2023-02-30"/);
  assert.equal(issues[0]?.path.split("/rates/")[0], "/taxes/vat/treatments/example-standard");
  assert.match(issues[0]?.pointer ?? "", /^\/taxes\/0\/treatments\/0\/rates\/0/);
});

test("a newer format asks for a newer open-tax, and 1.0.0 may not use 1.1.0 fields", () => {
  const newer = { ...exampleRegime(), schema_version: "1.2.0", something_new: true };
  assert.deepEqual(
    validatePack(newer).issues.map((item) => item.message),
    ["This file uses format 1.2.0. This open-tax reads 1.0.0 and 1.1.0. Install a newer open-tax."],
  );
  expectIssue(validatePack({ ...exampleRegime(), schema_version: "0.9.0" }).issues, "error", /1\.0\.0, 1\.1\.0/);
  expectIssue(
    withRate({ kind: "schedule", bracket_method: "marginal", brackets: [{ rate: "0.1" }] }),
    "warning",
    /bracket_method came with format 1\.1\.0/,
  );
});

const act: Instrument = {
  id: "act-1",
  instrument: "Act 1/2020",
  title: "Example act",
  status: "in_force",
  status_as_of: "2025-01-01",
  in_force_from: "2020-01-01",
  verification: { status: "unverified", reviewed_on: "2025-01-01" },
};
const revoked: Instrument = {
  ...act,
  status: "revoked",
  in_force_to: "2023-12-31",
  revoked_by: [{ instrument: "Act 2/2024", instrument_id: "act-2", effective_from: "2024-01-01", scope: "whole" }],
};
const second: Instrument = { ...act, id: "act-2", instrument: "Act 2/2024", in_force_from: "2024-01-01" };

const withInstruments = (...instruments: Instrument[]) =>
  check((_, regime) => {
    regime.schema_version = "1.1.0";
    regime.instruments = instruments;
  });

test("instrument dates, links and statuses that contradict each other are found", () => {
  assert.deepEqual(withInstruments(revoked, second), []);
  expectIssue(withInstruments({ ...revoked, in_force_to: "2024-06-30" }, second), "error", /makes 2023-12-31 the last day/);
  assert.deepEqual(withInstruments({ ...revoked, in_force_to: "2024-06-30", notes: "Why." }, second), []);
  expectIssue(withInstruments({ ...act, status_as_of: "2024-02-02", verification: { status: "unverified", reviewed_on: "2024-01-01" } }), "error", /later than verification\.reviewed_on/);
  expectIssue(withInstruments({ ...act, status_as_of: "2099-01-01", verification: { status: "unverified" } }), "error", /in the future/);
  expectIssue(withInstruments({ ...act, in_force_from: "2025-06-01" }), "info", /starts on 2025-06-01, after status_as_of/);
  expectIssue(withInstruments({ ...act, status: "amended", amended_by: [{ instrument: "Act 2/2024", effective_from: "1990-01-01" }] }), "warning", /before in_force_from/);
  expectIssue(withInstruments({ ...act, status: "amended", amended_by: [{ instrument: "Act 2/2024" }], revoked_by: [{ instrument: "Act 3/2024", scope: "part" }] }), "error", /has the status partly_revoked/);
  expectIssue(withInstruments({ ...act, status: "unknown", amended_by: [{ instrument: "Act 2/2024" }] }), "error", /status unknown/);
  const back: Instrument = {
    ...revoked,
    id: "act-2",
    instrument: "Act 2/2024",
    revoked_by: [{ instrument: "Act 1/2020", instrument_id: "act-1", scope: "whole" }],
  };
  expectIssue(withInstruments(revoked, back), "error", /form a circle/);
});

test("a citation that points to another law is reported", () => {
  const cite = (instrument: string) =>
    check((treatment, regime) => {
      regime.schema_version = "1.1.0";
      regime.instruments = [act];
      Object.assign(treatment.rates[1]!.legal_citations[0]!, { instrument, instrument_id: "act-1" });
    });
  assert.deepEqual(cite("Act No. 1 of 2020, section 4"), []);
  assert.deepEqual(cite("Example Act section 4"), []);
  expectIssue(cite("Act 99/1999"), "warning", /reads "Act 99\/1999" but act-1 is Act 1\/2020/);
});

function diffWith(change: Partial<PolicyChange>, more: Partial<PolicyDiff> = {}): PolicyDiff {
  return {
    schema_version: "1.1.0",
    id: "2024-01-01-ex-2",
    jurisdiction: "XX",
    title: "Example",
    legal_basis: [{ title: "Example", instrument: "EX-2" }],
    changes: [
      {
        id: "rate",
        effective_from: "2024-01-01",
        change_type: "rate_change",
        summary: "Rate change.",
        affected: { treatment_ids: ["example-standard"], tax_ids: ["vat"], semantic_codes: ["standard"] },
        after: { effective_rate: "0.110" },
        migration_impact: { severity: "low", summary: "Update the rate." },
        ...change,
      },
    ],
    ...more,
  };
}

test("a policy diff is compared with the rates it describes", () => {
  const compare = (diff: PolicyDiff) => checkPolicyDiffAgainstPack(diff, exampleRegime());
  assert.deepEqual(compare(diffWith({})), []);
  expectIssue(compare(diffWith({ after: { effective_rate: "0.99" } })), "warning", /states an effective rate of 0\.99/);
  expectIssue(compare(diffWith({ after: { statutory_rate: "0.99" } })), "warning", /states a statutory rate of 0\.99/);
  assert.deepEqual(compare(diffWith({ before: { effective_rate: "0.1" }, after: { statutory_rate: "0.12" } })), []);
  expectIssue(compare(diffWith({ before: { effective_rate: "0.5" } })), "info", /0\.5 before the change, .* ended with 0\.10/);
  expectIssue(compare(diffWith({ effective_from: "1999-01-01" })), "warning", /no listed treatment has a version that starts then/);
  expectIssue(
    compare(diffWith({ affected: { treatment_ids: ["example-standard"], semantic_codes: ["luxury"] } })),
    "warning",
    /example-standard is standard, which is not listed/,
  );
  expectIssue(
    compare(diffWith({}, { legal_basis: [{ title: "Example", instrument: "EX-2", instrument_id: "ex-2" }] })),
    "error",
    /Unknown instrument ex-2/,
  );
  const twice = diffWith({});
  twice.changes.push(twice.changes[0]!);
  expectIssue(validatePolicyDiff(twice).issues, "error", /Duplicate change id rate/);
});

test("a dictionary code repeats only for other dates, and its citations link to the pack", () => {
  const dictionary: Dictionary = {
    schema_version: "1.1.0",
    dictionary_id: "xx-codes",
    jurisdiction: "XX",
    kind: "authority_filing",
    name: "Codes",
    entries: [
      { code: "1", name: "Old", effective_to: "2023-12-31" },
      { code: "1", name: "New", effective_from: "2024-01-01" },
    ],
  };
  assert.deepEqual(validateDictionary(dictionary).issues, []);
  delete dictionary.entries[1]!.effective_from;
  expectIssue(validateDictionary(dictionary).issues, "error", /Code 1 appears twice/);
  dictionary.entries[0]!.legal_citations = [{ title: "A", instrument: "A", instrument_id: "a-1" }];
  expectIssue(checkDictionaryAgainstPack(dictionary, exampleRegime()), "error", /Unknown instrument a-1/);
});

test("an instrument that only a diff cites is in use", () => {
  const regime = { ...exampleRegime(), instruments: [act] };
  expectIssue(checkUnusedInstruments(regime, [], []), "info", /Nothing cites act-1/);
  const diff = diffWith({}, { legal_basis: [{ title: "A", instrument: "A", instrument_id: "act-1" }] });
  assert.deepEqual(checkUnusedInstruments(regime, [diff], []), []);
});
