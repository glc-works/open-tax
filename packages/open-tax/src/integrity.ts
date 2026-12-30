// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { parseIsoDate, rangesOverlap } from "./dates.js";
import { issue } from "./issues.js";
import type {
  Bracket,
  Chargeability,
  Citation,
  Instrument,
  Rate,
  RateVersion,
  Regime,
  SchemaVersion,
  SemanticCode,
  Tax,
  Treatment,
  TreatmentParameter,
  ValidationIssue,
  Verification,
} from "./types.js";

const DAY = 86_400_000;
const EARLIEST = "0001-01-01";

/** Compare two non-negative decimal strings without floating point. */
export function compareDecimals(left: string, right: string): number {
  const [leftWhole = "0", leftPart = ""] = left.split(".");
  const [rightWhole = "0", rightPart = ""] = right.split(".");
  const width = Math.max(leftPart.length, rightPart.length);
  const difference =
    BigInt(leftWhole + leftPart.padEnd(width, "0")) - BigInt(rightWhole + rightPart.padEnd(width, "0"));
  return difference === 0n ? 0 : difference > 0n ? 1 : -1;
}

/** "0.075" becomes "7.5%", by moving the decimal point. */
export function percent(value: string): string {
  const [whole = "0", part = ""] = value.split(".");
  const digits = part.padEnd(2, "0");
  const integer = `${whole}${digits.slice(0, 2)}`.replace(/^0+(?=\d)/, "");
  const fraction = digits.slice(2).replace(/0+$/, "");
  return `${integer}${fraction ? `.${fraction}` : ""}%`;
}

function isPositive(value: string | undefined): boolean {
  return value !== undefined && compareDecimals(value, "0") > 0;
}

function dayBefore(date: string): string | undefined {
  const day = parseIsoDate(date);
  return day === undefined ? undefined : new Date(day - DAY).toISOString().slice(0, 10);
}

// One day of slack, because the reviewer's calendar day can be ahead of UTC.
function isFuture(date: string): boolean {
  return date > new Date(Date.now() + DAY).toISOString().slice(0, 10);
}

export function checkReviewDate(verification: Verification | undefined, path: string): ValidationIssue[] {
  const reviewed = verification?.reviewed_on;
  if (reviewed === undefined || !isFuture(reviewed)) return [];
  return [issue("warning", `${path}/verification/reviewed_on`, `reviewed_on ${reviewed} is in the future.`)];
}

const PLACEHOLDER = new RegExp(
  [
    "\\bREPLACE\\b",
    "\\bReplace (?:with|this)\\b",
    "\\breplace-with-",
    "\\(replace (?:with|or) ",
    "^xxxx-",
    "^Placeholder\\b",
    "^Starter shape only\\b",
    "^Example value-added tax$",
    "^# Country pack template\\b",
  ].join("|"),
);

/** Text left over from packs/_template. */
export function checkPlaceholders(data: unknown, path = ""): ValidationIssue[] {
  if (typeof data === "string") {
    const found = PLACEHOLDER.exec(data);
    if (!found) return [];
    const shown = data.slice(found.index, found.index + 60).split("\n", 1)[0] ?? "";
    return [issue("error", path, `Template text is still in place: "${shown}".`)];
  }
  if (typeof data !== "object" || data === null) return [];
  return Object.entries(data).flatMap(([key, value]) => checkPlaceholders(value, `${path}/${key}`));
}

const NEEDS_RATE: readonly SemanticCode[] = [
  "standard",
  "reduced",
  "super_reduced",
  "luxury",
  "withholding",
  "final",
];

/** Entries that look unfinished. Not for the template, which has no real rate. */
export function checkMissingRates(regime: Regime): ValidationIssue[] {
  return regime.taxes.flatMap((tax, taxIndex) =>
    tax.treatments.flatMap((treatment, treatmentIndex) =>
      treatment.rates.flatMap((version, index) => {
        const path = `/taxes/${taxIndex}/treatments/${treatmentIndex}/rates/${index}/rate`;
        const { rate } = version;
        const code = treatment.semantic_code;
        if (rate.kind === "none" && NEEDS_RATE.includes(code)) {
          return [issue("warning", `${path}/kind`, `${version.id} is ${code} but its kind is none. Give the rate.`)];
        }
        const status = (version.verification ?? treatment.verification)?.status;
        const stated = rate.value ?? rate.statutory_value ?? rate.brackets?.[0]?.rate;
        if (status === "structure_only" && stated !== undefined) {
          return [issue("warning", path, `${version.id} is structure_only, which means no rate, but it has one.`)];
        }
        return [];
      }),
    ),
  );
}

export function checkTreatmentNames(tax: Tax, path: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Map<string, string>();
  tax.treatments.forEach((treatment, index) => {
    const name = treatment.name.trim().toLowerCase();
    const first = seen.get(name);
    if (first === undefined) {
      seen.set(name, treatment.id);
      return;
    }
    issues.push(
      issue(
        "warning",
        `${path}/treatments/${index}/name`,
        `${treatment.id} has the same name as ${first}: "${treatment.name}". Say what separates them.`,
      ),
    );
  });
  return issues;
}

const EXPECTED_CHARGEABILITY: Partial<Record<SemanticCode, readonly Chargeability[]>> = {
  zero: ["zero_rated"],
  exempt: ["exempt"],
  out_of_scope: ["out_of_scope"],
  not_collected: ["not_collected"],
  reverse_charge: ["reverse_charged"],
  withholding: ["withheld", "final_withheld"],
  final: ["final_withheld"],
};

function checkChargeability(treatment: Treatment, path: string): ValidationIssue[] {
  const { chargeability, semantic_code: code } = treatment;
  if (chargeability === undefined) {
    return [issue("warning", path, `${treatment.id} has no chargeability.`)];
  }
  const expected = EXPECTED_CHARGEABILITY[code];
  const reserved = Object.entries(EXPECTED_CHARGEABILITY).find(
    ([, values]) => values.length === 1 && values.includes(chargeability),
  );
  if (expected ? expected.includes(chargeability) : reserved === undefined) return [];
  const wanted = expected ? `${code} goes with ${expected.join(" or ")}` : `${chargeability} does not go with ${code}`;
  return [
    issue("warning", `${path}/chargeability`, `${treatment.id} is ${code} and ${chargeability}, but ${wanted}.`),
  ];
}

function checkBrackets(
  rate: Rate,
  brackets: readonly Bracket[],
  path: string,
  highest: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const fail = (index: number, message: string): void => {
    issues.push(issue("error", `${path}/brackets/${index}`, message));
  };
  brackets.forEach((bracket, index) => {
    if (compareDecimals(bracket.rate, highest) > 0) {
      fail(index, `Rate ${bracket.rate} is above ${highest}. Write 11% as 0.11.`);
    }
    if (
      bracket.over !== undefined &&
      bracket.up_to !== undefined &&
      compareDecimals(bracket.over, bracket.up_to) >= 0
    ) {
      fail(index, `The band is empty: over ${bracket.over}, up_to ${bracket.up_to}.`);
    }
  });

  if (rate.bracket_method === "category") {
    const labels = new Set<string>();
    brackets.forEach((bracket, index) => {
      if (bracket.label === undefined) fail(index, "A category band needs a label.");
      else if (labels.has(bracket.label)) fail(index, `Label "${bracket.label}" is used twice.`);
      else labels.add(bracket.label);
    });
    return issues;
  }

  for (let index = 1; index < brackets.length; index += 1) {
    const before = brackets[index - 1]?.up_to;
    const over = brackets[index]?.over;
    if (before === undefined || over === undefined) {
      fail(index, "Only the first band may leave out over, and only the last may leave out up_to.");
      continue;
    }
    const step = compareDecimals(over, before);
    if (step < 0) fail(index, `Bands overlap or are out of order: over ${over} after up_to ${before}.`);
    if (step > 0) {
      issues.push(
        issue("warning", `${path}/brackets/${index}`, `No band covers the base from ${before} to ${over}.`),
      );
    }
  }

  const first = brackets[0];
  const last = brackets[brackets.length - 1];
  if (first?.over !== undefined && isPositive(first.over) && !first.notes) {
    issues.push(
      issue("warning", `${path}/brackets/0`, `The bands start at ${first.over}. Add the band below it, or explain in its notes.`),
    );
  }
  if (last?.up_to !== undefined && !last.notes) {
    issues.push(
      issue(
        "warning",
        `${path}/brackets/${brackets.length - 1}`,
        `No band covers the base above ${last.up_to}. Add it, or explain in the notes of the last band.`,
      ),
    );
  }
  return issues;
}

/** Without value, the tax is statutory_value times base_formula, so the base must not hold the rate too. */
function repeatsRate(formula: string, rate: string): boolean {
  const asPercent = percent(rate).slice(0, -1).replace(".", "[.,]");
  const asShare = rate.replace(/0+$/, "").replace(".", "[.,]");
  return new RegExp(`(?<![\\d.,])(?:${asPercent}\\s?%|${asShare}0*(?![\\d%]))`).test(formula);
}

function checkRate(
  treatment: Treatment,
  version: RateVersion,
  path: string,
  schemaVersion: SchemaVersion,
  taxKind: Tax["kind"] | undefined,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { rate } = version;
  // Import and excise duties above 100% exist, such as 150% on spirits.
  const highest = taxKind === "customs" || taxKind === "excise" ? "2" : "1";
  const fail = (field: string, message: string): void => {
    issues.push(issue("error", field ? `${path}/${field}` : path, message));
  };
  const code = treatment.semantic_code;

  if (rate.kind === "ad_valorem" || rate.kind === "formula") {
    for (const field of ["value", "statutory_value"] as const) {
      const value = rate[field];
      if (value !== undefined && compareDecimals(value, highest) > 0) {
        fail(field, `Rate ${value} is above ${highest}. Write 11% as 0.11.`);
      }
    }
  }
  const { value, statutory_value: statutory, base_formula: formula } = rate;
  if (formula !== undefined && formula.trim() === "") fail("base_formula", "base_formula is blank.");
  if (rate.kind === "specific" && !rate.unit?.trim()) {
    fail("unit", "A specific rate needs unit: what the amount is charged on.");
  }
  if (statutory !== undefined && value !== undefined && formula === undefined && compareDecimals(statutory, value) !== 0) {
    issues.push(
      issue("warning", path, `value ${value} and statutory_value ${statutory} differ. Say in base_formula how the law gets from one to the other.`),
    );
  }
  if (statutory !== undefined && value === undefined && formula !== undefined && isPositive(statutory) && repeatsRate(formula, statutory)) {
    issues.push(
      issue(
        "warning",
        `${path}/base_formula`,
        `Without value, the tax is statutory_value times base_formula, but base_formula repeats the rate ${percent(statutory)}. Describe the base alone.`,
      ),
    );
  }
  if (rate.kind === "none" && (isPositive(rate.value) || isPositive(rate.statutory_value))) {
    fail("value", "A none rate cannot carry a positive value.");
  }
  if (code === "zero" || code === "exempt" || code === "out_of_scope") {
    // A stated value of 0 settles it: some formulas print 0% times the statutory rate.
    const positive =
      isPositive(rate.value ?? rate.statutory_value) ||
      (rate.brackets ?? []).some((bracket) => isPositive(bracket.rate));
    if (positive) fail("", `${treatment.id} is ${code} but carries a positive rate.`);
  }
  if (code === "zero" && rate.value === undefined) {
    issues.push(issue("warning", `${path}/value`, `${treatment.id} is zero. State the value 0.`));
  }

  const brackets = rate.brackets ?? [];
  if (brackets.length > 0 && rate.kind !== "schedule") {
    fail("brackets", `Only a schedule has brackets, not kind ${rate.kind}.`);
  }
  if (rate.bracket_method !== undefined && brackets.length === 0) {
    fail("bracket_method", "bracket_method needs brackets.");
  }
  if (rate.kind === "schedule" && brackets.length > 0 && rate.bracket_method === undefined) {
    issues.push(
      issue(
        schemaVersion === "1.0.0" ? "warning" : "error",
        `${path}/bracket_method`,
        "Say how to apply the brackets: marginal, whole_amount or category.",
      ),
    );
  }
  if (rate.kind === "formula" && rate.value !== undefined && rate.statutory_value === undefined) {
    issues.push(
      issue(
        "warning",
        `${path}/kind`,
        "A formula with value alone reads as a rate on the full price. Use ad_valorem and name the base in base_formula, or add statutory_value.",
      ),
    );
  }
  if (rate.kind === "ad_valorem" && /%\s*[x*]\s|[x*]\s*\d+(\.\d+)?%/.test(rate.base_formula ?? "")) {
    issues.push(
      issue(
        "warning",
        `${path}/base_formula`,
        "The rate applies to this base, so a percentage in it counts twice. Name the base alone and put the arithmetic in notes.",
      ),
    );
  }
  if ((rate.kind === "ad_valorem" || rate.kind === "none") && rate.currency !== undefined) {
    fail("currency", `A rate of kind ${rate.kind} has no currency.`);
  }
  issues.push(...checkBrackets(rate, brackets, path, highest));
  return issues;
}

function checkParameters(parameters: readonly TreatmentParameter[], path: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  parameters.forEach((parameter, index) => {
    const from = parameter.effective_from ?? EARLIEST;
    if (parameter.effective_to !== undefined && parameter.effective_to < from) {
      issues.push(issue("error", `${path}/${index}`, "effective_to is earlier than effective_from."));
    }
    const clash = parameters
      .slice(0, index)
      .some(
        (other) =>
          other.id === parameter.id &&
          rangesOverlap(other.effective_from ?? EARLIEST, other.effective_to, from, parameter.effective_to),
      );
    if (clash) {
      issues.push(
        issue(
          "error",
          `${path}/${index}/id`,
          `Duplicate parameter id ${parameter.id}. Two values of one parameter need dates that do not overlap.`,
        ),
      );
    }
  });
  return issues;
}

/** Neighbouring versions should follow each other and be linked. */
function checkSequence(treatment: Treatment, path: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const versions = treatment.rates
    .map((version, index) => ({ version, index }))
    .sort((left, right) => (left.version.effective_from < right.version.effective_from ? -1 : 1));
  for (let index = 1; index < versions.length; index += 1) {
    const before = versions[index - 1]?.version;
    const current = versions[index];
    if (!before || !current || before.effective_to === undefined) continue;
    const { version } = current;
    const linked = version.successor_of === before.id;
    const gap = before.effective_to < (dayBefore(version.effective_from) ?? "");
    const at = `${path}/rates/${current.index}`;
    const period = `between ${before.effective_to} and ${version.effective_from}`;
    if (linked && gap) {
      issues.push(issue("warning", at, `${version.id} succeeds ${before.id}, but nothing applies ${period}.`));
    } else if (gap) {
      issues.push(issue("info", at, `${treatment.id} has no version ${period}.`));
    } else if (!linked) {
      issues.push(
        issue(
          "warning",
          at,
          `${version.id} follows ${before.id} but they are not linked. Set successor_of and superseded_by.`,
        ),
      );
    }
  }
  return issues;
}

export function checkTreatment(
  treatment: Treatment,
  path: string,
  schemaVersion: SchemaVersion,
  taxKind?: Tax["kind"],
): ValidationIssue[] {
  return [
    ...checkChargeability(treatment, path),
    ...checkParameters(treatment.parameters ?? [], `${path}/parameters`),
    ...treatment.rates.flatMap((version, index) =>
      checkRate(treatment, version, `${path}/rates/${index}/rate`, schemaVersion, taxKind),
    ),
    ...checkSequence(treatment, path),
    ...checkReviewDate(treatment.verification, path),
    ...treatment.rates.flatMap((version, index) => checkReviewDate(version.verification, `${path}/rates/${index}`)),
  ];
}

/** Starts with a type and a number, as "UU 7/2021". "UU PPN Pasal 7" names the law another way. */
const NUMBERED = /^[\p{L}.-]+\s*(?:No\.?\s*|Nomor\s*)?\d/u;

function digits(text: string): string[] {
  return (text.match(/\d+/g) ?? []).map((item) => item.replace(/^0+(?=\d)/, ""));
}

/** Check instrument_id: it must exist, and the citation should name the same number and year. */
export function checkCitationLinks(
  citations: readonly Citation[],
  instruments: ReadonlyMap<string, Instrument>,
  path: string,
): ValidationIssue[] {
  return citations.flatMap((citation, index) => {
    if (citation.instrument_id === undefined) return [];
    const at = `${path}/${index}/instrument_id`;
    const instrument = instruments.get(citation.instrument_id);
    if (!instrument) return [issue("error", at, `Unknown instrument ${citation.instrument_id}.`)];
    if (!NUMBERED.test(citation.instrument) || !NUMBERED.test(instrument.instrument)) return [];
    const numbers = digits(instrument.instrument);
    const found = new Set(digits(`${citation.instrument} ${citation.title}`));
    const wanted = [numbers[0], numbers[numbers.length - 1]].filter((item) => item !== undefined);
    if (wanted.every((item) => found.has(item))) return [];
    return [
      issue(
        "warning",
        at,
        `The citation reads "${citation.instrument}" but ${instrument.id} is ${instrument.instrument}.`,
      ),
    ];
  });
}

export function instrumentMap(regime: Regime): Map<string, Instrument> {
  return new Map((regime.instruments ?? []).map((instrument) => [instrument.id, instrument]));
}

function revokesItself(start: Instrument, byId: ReadonlyMap<string, Instrument>): boolean {
  const seen = new Set<string>();
  const queue = [start];
  for (let current = queue.pop(); current; current = queue.pop()) {
    for (const change of current.revoked_by ?? []) {
      if (change.scope !== "whole" || change.instrument_id === undefined) continue;
      if (change.instrument_id === start.id) return true;
      const next = byId.get(change.instrument_id);
      if (!next || seen.has(next.id)) continue;
      seen.add(next.id);
      queue.push(next);
    }
  }
  return false;
}

function checkInstrument(
  instrument: Instrument,
  byId: ReadonlyMap<string, Instrument>,
  path: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const fail = (message: string): void => {
    issues.push(issue("error", path, `${instrument.id}: ${message}`));
  };
  const warn = (message: string): void => {
    issues.push(issue("warning", path, `${instrument.id}: ${message}`));
  };
  const { status, status_as_of: asOf, in_force_from: from, in_force_to: to } = instrument;
  const revocations = instrument.revoked_by ?? [];
  const changes = [...(instrument.amended_by ?? []), ...revocations];
  for (const change of changes) {
    if (from !== undefined && change.effective_from !== undefined && change.effective_from < from) {
      warn(`${change.instrument} changes it on ${change.effective_from}, before in_force_from ${from}.`);
    }
    if (change.instrument_id === undefined) continue;
    if (change.instrument_id === instrument.id) fail("an instrument cannot amend or revoke itself.");
    else if (!byId.has(change.instrument_id)) fail(`unknown instrument ${change.instrument_id}.`);
  }

  const whole = revocations.filter((change) => change.scope === "whole");
  const ended = to !== undefined && to < asOf;
  if (whole.length > 0 !== (status === "revoked")) {
    fail("status revoked and a revoked_by entry with scope whole go together.");
  }
  if (status === "partly_revoked" && revocations.length === 0) {
    fail("status partly_revoked needs a revoked_by entry with scope part.");
  }
  if (status === "amended" && !instrument.amended_by) fail("status amended needs amended_by.");
  if (status === "amended" && revocations.length > 0) {
    fail("a law that is both amended and partly revoked has the status partly_revoked.");
  }
  if (status === "in_force" && changes.length > 0) {
    fail("status in_force cannot carry amended_by or revoked_by.");
  }
  if (status === "unknown" && changes.length > 0) {
    fail("status unknown cannot carry amended_by or revoked_by.");
  }
  if ((status === "revoked" || status === "lapsed") !== ended) {
    fail("status revoked or lapsed needs an in_force_to before status_as_of, and no other status may have one.");
  }
  if (from !== undefined && to !== undefined && to < from) {
    fail("in_force_to is earlier than in_force_from.");
  }
  if (status !== "unknown" && from !== undefined && from > asOf) {
    // The format has no status for a law that is enacted but has not started, so this is only a note.
    issues.push(issue("info", path, `${instrument.id}: it starts on ${from}, after status_as_of ${asOf}.`));
  }
  const last = whole
    .map((change) => change.effective_from && dayBefore(change.effective_from))
    .find((day) => day !== undefined);
  if (last && to !== undefined && last !== to && !instrument.notes) {
    fail(`in_force_to is ${to}, but the revocation makes ${last} the last day. Correct it or explain it in notes.`);
  }
  if (revokesItself(instrument, byId)) fail("the revoked_by entries form a circle.");

  const { verification } = instrument;
  if (verification.reviewed_on !== undefined && asOf > verification.reviewed_on) {
    fail(`status_as_of ${asOf} is later than verification.reviewed_on ${verification.reviewed_on}.`);
  }
  if (isFuture(asOf)) fail(`status_as_of ${asOf} is in the future.`);
  issues.push(...checkReviewDate(verification, path));
  if (
    (verification.status === "verified" || verification.status === "verified_starter") &&
    !instrument.source_url
  ) {
    fail("a verified status needs source_url.");
  }
  return issues;
}

export function checkInstruments(regime: Regime): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const instruments = regime.instruments ?? [];
  const byId = instrumentMap(regime);
  const seen = new Set<string>();
  instruments.forEach((instrument, index) => {
    if (seen.has(instrument.id)) {
      issues.push(issue("error", `/instruments/${index}/id`, `Duplicate instrument id ${instrument.id}.`));
    }
    seen.add(instrument.id);
    issues.push(...checkInstrument(instrument, byId, `/instruments/${index}`));
  });

  regime.taxes.forEach((tax, taxIndex) => {
    tax.treatments.forEach((treatment, treatmentIndex) => {
      const path = `/taxes/${taxIndex}/treatments/${treatmentIndex}`;
      treatment.parameters?.forEach((parameter, index) => {
        const at = `${path}/parameters/${index}/legal_citations`;
        issues.push(...checkCitationLinks(parameter.legal_citations ?? [], byId, at));
      });
      treatment.rates.forEach((version, index) => {
        const at = `${path}/rates/${index}`;
        issues.push(...checkCitationLinks(version.legal_citations, byId, `${at}/legal_citations`));
        const cited = version.legal_citations
          .map((citation) => byId.get(citation.instrument_id ?? ""))
          .filter((instrument) => instrument !== undefined);
        const outlived = cited.every(
          (instrument) =>
            instrument.in_force_to !== undefined &&
            (version.effective_to === undefined || version.effective_to > instrument.in_force_to),
        );
        if (cited.length > 0 && outlived) {
          issues.push(
            issue(
              "warning",
              at,
              `Rate version ${version.id} runs past the last day of every instrument it cites. Close it or cite the successor.`,
            ),
          );
        }
      });
    });
  });
  return issues;
}
