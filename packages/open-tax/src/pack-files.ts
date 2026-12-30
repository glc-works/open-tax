// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { parseIsoDate } from "./dates.js";
import { checkCitationLinks, compareDecimals, instrumentMap } from "./integrity.js";
import { issue, nameIssues } from "./issues.js";
import type {
  Citation,
  Dictionary,
  PolicyChange,
  PolicyDiff,
  Regime,
  Treatment,
  ValidationIssue,
} from "./types.js";

type Treatments = Map<string, { taxId: string; treatment: Treatment }>;

function treatmentMap(regime: Regime): Treatments {
  return new Map(
    regime.taxes.flatMap((tax) =>
      tax.treatments.map((treatment) => [treatment.id, { taxId: tax.id, treatment }] as const),
    ),
  );
}

const DAY = 86_400_000;

/** The change log should agree with the rates it describes. */
function checkChange(change: PolicyChange, treatments: Treatments, path: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const warn = (at: string, message: string): void => {
    issues.push(issue("warning", `${path}/${at}`, message));
  };
  const listed = (change.affected.treatment_ids ?? [])
    .map((id) => treatments.get(id))
    .filter((found) => found !== undefined);
  if (listed.length === 0) return issues;

  const { semantic_codes: codes, tax_ids: taxes } = change.affected;
  for (const { taxId, treatment } of listed) {
    if (codes && !codes.includes(treatment.semantic_code)) {
      warn("affected/semantic_codes", `${treatment.id} is ${treatment.semantic_code}, which is not listed.`);
    }
    if (taxes && !taxes.includes(taxId)) {
      warn("affected/tax_ids", `${treatment.id} belongs to tax ${taxId}, which is not listed.`);
    }
  }
  for (const code of codes ?? []) {
    if (!listed.some(({ treatment }) => treatment.semantic_code === code)) {
      warn("affected/semantic_codes", `No listed treatment is ${code}.`);
    }
  }
  for (const tax of taxes ?? []) {
    if (!listed.some(({ taxId }) => taxId === tax)) {
      warn("affected/tax_ids", `No listed treatment belongs to tax ${tax}.`);
    }
  }

  const { before, after, computation } = change;
  const versions = listed.flatMap(({ treatment }) => treatment.rates);
  const day = parseIsoDate(change.effective_from) ?? 0;
  const starting = versions.filter((version) => version.effective_from === change.effective_from);
  const ending = versions.filter(
    (version) =>
      version.effective_to !== undefined && (parseIsoDate(version.effective_to) ?? 0) + DAY === day,
  );
  const dated = ["rate_change", "treatment_added", "treatment_removed"].includes(change.change_type);
  if (dated && starting.length === 0 && ending.length === 0) {
    warn(
      "effective_from",
      `${change.id} is a ${change.change_type} on ${change.effective_from}, but no listed treatment has a version that starts then or ends the day before.`,
    );
  }
  if (change.change_type !== "rate_change") return issues;

  /** The rates of these versions when none of them is the stated one, otherwise an empty text. */
  const others = (stated: string | undefined, rates: ReadonlyArray<string | undefined>): string => {
    const found = [...new Set(rates.filter((rate) => rate !== undefined))];
    const same = stated === undefined || found.some((rate) => compareDecimals(rate, stated) === 0);
    return same ? "" : found.join(", ");
  };
  const effective = (list: typeof versions) => list.map(({ rate }) => rate.value);
  const printed = (list: typeof versions) => list.map(({ rate }) => rate.statutory_value ?? rate.value);

  for (const field of ["effective_rate", "statutory_rate"] as const) {
    const kind = field === "effective_rate" ? "an effective" : "a statutory";
    const rates = field === "effective_rate" ? effective : printed;
    const stated = after?.[field] ?? computation?.[field];
    const started = others(stated, rates(starting));
    if (started) {
      warn(
        after?.[field] === undefined ? `computation/${field}` : `after/${field}`,
        `${change.id} states ${kind} rate of ${stated}, but the listed treatments start ${change.effective_from} with ${started}.`,
      );
    }
    // Only a note: goods can move here from a treatment that the change does not list.
    const ended = others(before?.[field], rates(ending));
    if (ended) {
      const message = `${change.id} states ${kind} rate of ${before?.[field]} before the change, but the listed treatments ended with ${ended}.`;
      issues.push(issue("info", `${path}/before/${field}`, message));
    }
  }
  return issues;
}

export function checkPolicyDiffAgainstPack(diff: PolicyDiff, regime: Regime): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (diff.jurisdiction !== regime.jurisdiction.code) {
    issues.push(
      issue(
        "error",
        "/jurisdiction",
        `Diff jurisdiction ${diff.jurisdiction} does not match pack ${regime.jurisdiction.code}.`,
      ),
    );
  }
  if (diff.pack_id && diff.pack_id !== regime.pack_id) {
    issues.push(
      issue("error", "/pack_id", `Diff pack_id ${diff.pack_id} does not match ${regime.pack_id}.`),
    );
  }
  const instruments = instrumentMap(regime);
  issues.push(...checkCitationLinks(diff.legal_basis, instruments, "/legal_basis"));
  const taxIds = new Set(regime.taxes.map((tax) => tax.id));
  const treatments = treatmentMap(regime);
  diff.changes.forEach((change, index) => {
    for (const taxId of change.affected.tax_ids ?? []) {
      if (!taxIds.has(taxId)) {
        issues.push(
          issue("error", `/changes/${index}/affected/tax_ids`, `Unknown tax ${taxId}.`),
        );
      }
    }
    for (const treatmentId of change.affected.treatment_ids ?? []) {
      if (!treatments.has(treatmentId)) {
        issues.push(
          issue(
            "error",
            `/changes/${index}/affected/treatment_ids`,
            `Unknown treatment ${treatmentId}.`,
          ),
        );
      }
    }
    issues.push(...checkChange(change, treatments, `/changes/${index}`));
  });
  return nameIssues(diff, issues);
}

export function checkDictionaryAgainstPack(dictionary: Dictionary, regime: Regime): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (dictionary.jurisdiction !== regime.jurisdiction.code) {
    issues.push(
      issue(
        "error",
        "/jurisdiction",
        `Dictionary jurisdiction ${dictionary.jurisdiction} does not match pack ${regime.jurisdiction.code}.`,
      ),
    );
  }
  if (dictionary.pack_id && dictionary.pack_id !== regime.pack_id) {
    issues.push(
      issue(
        "error",
        "/pack_id",
        `Dictionary pack_id ${dictionary.pack_id} does not match ${regime.pack_id}.`,
      ),
    );
  }
  const instruments = instrumentMap(regime);
  const treatments = treatmentMap(regime);
  const taxIds = new Set(regime.taxes.map((tax) => tax.id));
  dictionary.entries.forEach((entry, index) => {
    issues.push(
      ...checkCitationLinks(entry.legal_citations ?? [], instruments, `/entries/${index}/legal_citations`),
    );
    const target = entry.maps_to;
    if (!target) return;
    if (target.tax_id && !taxIds.has(target.tax_id)) {
      issues.push(
        issue("error", `/entries/${index}/maps_to/tax_id`, `Unknown tax ${target.tax_id}.`),
      );
    }
    if (!target.treatment_id) return;
    const found = treatments.get(target.treatment_id);
    if (!found) {
      issues.push(
        issue(
          "error",
          `/entries/${index}/maps_to/treatment_id`,
          `Unknown treatment ${target.treatment_id}.`,
        ),
      );
      return;
    }
    if (target.tax_id && found.taxId !== target.tax_id) {
      issues.push(
        issue(
          "error",
          `/entries/${index}/maps_to/treatment_id`,
          `Treatment ${target.treatment_id} belongs to tax ${found.taxId}, not ${target.tax_id}.`,
        ),
      );
    }
    if (target.semantic_code && found.treatment.semantic_code !== target.semantic_code) {
      issues.push(
        issue(
          "error",
          `/entries/${index}/maps_to/semantic_code`,
          `Treatment ${target.treatment_id} is ${found.treatment.semantic_code}, not ${target.semantic_code}.`,
        ),
      );
    }
  });
  return nameIssues(dictionary, issues);
}

/**
 * Instruments that no rate, parameter, diff or dictionary cites and that no
 * other instrument names. Needs the whole pack, so validatePack cannot do it.
 */
export function checkUnusedInstruments(
  regime: Regime,
  diffs: readonly PolicyDiff[],
  dictionaries: readonly Dictionary[],
): ValidationIssue[] {
  const used = new Set<string | undefined>();
  const cite = (citations: readonly Citation[] | undefined): void => {
    for (const citation of citations ?? []) used.add(citation.instrument_id);
  };
  for (const treatment of regime.taxes.flatMap((tax) => tax.treatments)) {
    treatment.rates.forEach((version) => cite(version.legal_citations));
    treatment.parameters?.forEach((parameter) => cite(parameter.legal_citations));
  }
  diffs.forEach((diff) => cite(diff.legal_basis));
  dictionaries.forEach((dictionary) => dictionary.entries.forEach((entry) => cite(entry.legal_citations)));
  for (const instrument of regime.instruments ?? []) {
    for (const change of [...(instrument.amended_by ?? []), ...(instrument.revoked_by ?? [])]) {
      used.add(change.instrument_id);
    }
  }
  const issues = (regime.instruments ?? []).flatMap((instrument, index) =>
    used.has(instrument.id)
      ? []
      : [issue("info", `/instruments/${index}`, `Nothing cites ${instrument.id}.`)],
  );
  return nameIssues(regime, issues);
}
