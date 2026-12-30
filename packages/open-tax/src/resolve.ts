// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// No file access here: this module is also published as open-tax/resolve for
// browsers and single-file bundles.

import { assertIsoDate, dateInRange, parseIsoDate } from "./dates.js";
import { didYouMean } from "./suggest.js";
import {
  SEMANTIC_CODES,
  type Citation,
  type Instrument,
  type NoMatchExplanation,
  type NoMatchReason,
  type RateVersion,
  type Regime,
  type ResolveQuery,
  type ResolvedRate,
  type Tax,
  type Treatment,
  type TreatmentListQuery,
  type TreatmentSummary,
  type UnmatchedTreatment,
} from "./types.js";

export type * from "./types.js";

interface Selection {
  taxId?: string;
  treatmentId?: string;
  semanticCode?: string;
}

const RESOLVE_KEYS = ["date", "taxId", "treatmentId", "semanticCode"];
const LIST_KEYS = ["date", "taxId", "semanticCode"];

function checkRegime(regime: Regime): void {
  if (Array.isArray((regime as Regime | undefined)?.taxes)) return;
  const got = typeof regime === "string" ? `the string "${String(regime)}"` : regime === null ? "null" : typeof regime;
  throw new TypeError(`Expected a regime object, for example loadPack("id"). Received ${got}.`);
}

function checkKeys(query: object, allowed: readonly string[]): void {
  if (typeof query !== "object" || query === null) {
    throw new TypeError('Expected a query object, for example { date: "2025-06-01" }.');
  }
  for (const [key, value] of Object.entries(query)) {
    if (!allowed.includes(key)) {
      throw new TypeError(
        `Unknown query key "${key}".${didYouMean(key, allowed)} Allowed keys: ${allowed.join(", ")}.`,
      );
    }
    if (value === undefined) continue;
    if (typeof value !== "string" || value.trim() === "") {
      throw new TypeError(`query.${key} must be a non-empty string. Leave it out to match everything.`);
    }
  }
}

function checkIds(regime: Regime, query: Selection): void {
  if (query.taxId !== undefined && !regime.taxes.some((tax) => tax.id === query.taxId)) {
    const known = regime.taxes.map((tax) => tax.id);
    throw new RangeError(
      `Unknown tax "${query.taxId}" in pack ${regime.pack_id}.${didYouMean(query.taxId, known)} Taxes: ${known.join(", ")}.`,
    );
  }
  if (query.treatmentId !== undefined) {
    const known = regime.taxes.flatMap((tax) => tax.treatments.map((treatment) => treatment.id));
    if (!known.includes(query.treatmentId)) {
      throw new RangeError(
        `Unknown treatment "${query.treatmentId}" in pack ${regime.pack_id}.${didYouMean(query.treatmentId, known)}`,
      );
    }
  }
  const code = query.semanticCode;
  if (code !== undefined && !SEMANTIC_CODES.some((known) => known === code)) {
    throw new RangeError(
      `Unknown semantic code "${code}".${didYouMean(code, SEMANTIC_CODES)} Expected one of: ${SEMANTIC_CODES.join(", ")}.`,
    );
  }
}

function* select(regime: Regime, query: Selection): Generator<{ tax: Tax; treatment: Treatment }> {
  for (const tax of regime.taxes) {
    if (query.taxId !== undefined && tax.id !== query.taxId) continue;
    for (const treatment of tax.treatments) {
      if (query.treatmentId !== undefined && treatment.id !== query.treatmentId) continue;
      if (query.semanticCode !== undefined && treatment.semantic_code !== query.semanticCode) continue;
      yield { tax, treatment };
    }
  }
}

function inForce(date: string, version: RateVersion): boolean {
  return dateInRange(date, version.effective_from, version.effective_to);
}

function ruleOf(regime: Regime, treatment: Treatment): string | undefined {
  return regime.semantic_mappings?.find((mapping) => mapping.treatment_id === treatment.id)?.rule;
}

function citedInstruments(regime: Regime, citations: readonly Citation[]): Instrument[] {
  const wanted = new Set(citations.map((citation) => citation.instrument_id));
  return (regime.instruments ?? []).filter((instrument) => wanted.has(instrument.id));
}

function toResolvedRate(
  regime: Regime,
  tax: Tax,
  treatment: Treatment,
  version: RateVersion,
  date: string,
): ResolvedRate {
  const notes = [treatment.notes, version.notes].filter(Boolean).join("\n");
  const rule = ruleOf(regime, treatment);
  const verification = version.verification ?? treatment.verification;
  const instruments = citedInstruments(regime, version.legal_citations);
  const parameters = (treatment.parameters ?? []).filter((parameter) =>
    dateInRange(date, parameter.effective_from ?? "0001-01-01", parameter.effective_to),
  );
  return {
    taxId: tax.id,
    taxName: tax.name,
    taxKind: tax.kind,
    treatmentId: treatment.id,
    treatmentName: treatment.name,
    ...(treatment.local_name ? { localName: treatment.local_name } : {}),
    ...(treatment.local_code ? { localCode: treatment.local_code } : {}),
    semanticCode: treatment.semantic_code,
    ...(rule ? { rule } : {}),
    versionId: version.id,
    effectiveFrom: version.effective_from,
    ...(version.effective_to ? { effectiveTo: version.effective_to } : {}),
    effectiveFromBound: version.effective_from_bound ?? "exact",
    rate: version.rate,
    currency: regime.currency,
    ...(parameters.length > 0 ? { parameters } : {}),
    legalCitations: version.legal_citations,
    ...(instruments.length > 0 ? { instruments } : {}),
    ...(verification ? { verification } : {}),
    ...(treatment.chargeability ? { chargeability: treatment.chargeability } : {}),
    ...(treatment.input_credit ? { inputCredit: treatment.input_credit } : {}),
    ...(treatment.collection ? { collection: treatment.collection } : {}),
    ...(treatment.authority_codes ? { authorityCodes: treatment.authority_codes } : {}),
    ...(notes ? { notes } : {}),
  };
}

/**
 * Return every treatment version in force on `query.date`.
 *
 * Throws on an unknown id, semantic code or query key, so an empty list means
 * that the names are right and nothing is encoded for that date.
 * `explainNoMatch` says why.
 *
 * `rate.value` and `rate.base_formula` are returned as published in the pack.
 * This function does not evaluate formulas and does not round money. The rows
 * are copies: changing one does not change the regime.
 */
export function resolveTaxAtDate(regime: Regime, query: ResolveQuery): ResolvedRate[] {
  checkRegime(regime);
  checkKeys(query, RESOLVE_KEYS);
  assertIsoDate(query.date, "query.date");
  checkIds(regime, query);
  const matches: ResolvedRate[] = [];
  for (const { tax, treatment } of select(regime, query)) {
    for (const version of treatment.rates) {
      if (!inForce(query.date, version)) continue;
      matches.push(structuredClone(toResolvedRate(regime, tax, treatment, version, query.date)));
    }
  }
  return matches;
}

function dateOrder(left: string, right: string): number {
  return (parseIsoDate(left) ?? 0) - (parseIsoDate(right) ?? 0);
}

function unmatched(tax: Tax, treatment: Treatment, date: string): UnmatchedTreatment {
  const versions = [...treatment.rates].sort((left, right) =>
    dateOrder(left.effective_from, right.effective_from),
  );
  const started = versions.filter((version) => dateOrder(version.effective_from, date) <= 0).length;
  const reason: NoMatchReason =
    started === 0
      ? "before_first_version"
      : started === versions.length
        ? "after_last_version"
        : "between_versions";
  return {
    taxId: tax.id,
    treatmentId: treatment.id,
    reason,
    versions: versions.map((version) => ({
      versionId: version.id,
      effectiveFrom: version.effective_from,
      ...(version.effective_to ? { effectiveTo: version.effective_to } : {}),
      effectiveFromBound: version.effective_from_bound ?? "exact",
    })),
  };
}

const REASON_TEXT: Record<NoMatchReason, string> = {
  before_first_version: "the date is before the first encoded version",
  between_versions: "the date falls between two encoded versions",
  after_last_version: "the date is after the last encoded version ended",
};

function describeUnmatched(item: UnmatchedTreatment, date: string): string {
  const versions = item.versions
    .map((version) => `${version.versionId} (${version.effectiveFrom} to ${version.effectiveTo ?? "open"})`)
    .join(", ");
  const next = item.versions.find((version) => dateOrder(version.effectiveFrom, date) > 0);
  const bound =
    next?.effectiveFromBound === "in_force_by"
      ? ` ${next.effectiveFrom} is an in_force_by date: the rate was in force by then and may have applied earlier.`
      : "";
  return `${item.treatmentId}: ${REASON_TEXT[item.reason]}. Versions: ${versions}.${bound}`;
}

/**
 * Say why `resolveTaxAtDate` returns nothing for a query. Returns undefined
 * when it does return something. Throws on the same mistakes.
 */
export function explainNoMatch(regime: Regime, query: ResolveQuery): NoMatchExplanation | undefined {
  checkRegime(regime);
  checkKeys(query, RESOLVE_KEYS);
  assertIsoDate(query.date, "query.date");
  checkIds(regime, query);
  const selected = [...select(regime, query)];
  if (selected.some(({ treatment }) => treatment.rates.some((version) => inForce(query.date, version)))) {
    return undefined;
  }
  if (selected.length === 0) {
    return {
      message: `No treatment in pack ${regime.pack_id} fits all the filters at once, on any date.`,
      treatments: [],
    };
  }
  const treatments = selected.map(({ tax, treatment }) => unmatched(tax, treatment, query.date));
  const shown = treatments.slice(0, 5).map((item) => describeUnmatched(item, query.date));
  const rest = treatments.length - shown.length;
  return {
    message: [
      `Nothing is encoded for ${query.date}. This does not mean that no tax applies.`,
      ...shown,
      ...(rest > 0 ? [`${rest} more treatment(s) have no version on that date.`] : []),
    ].join("\n"),
    treatments,
  };
}

/** The status entry of a cited law, by the `instrument_id` of a citation. Undefined when absent. */
export function getInstrument(regime: Regime, id: string): Instrument | undefined {
  checkRegime(regime);
  const found = regime.instruments?.find((instrument) => instrument.id === id);
  return found && structuredClone(found);
}

/** What a pack contains: every treatment, with the rate on `query.date` when a date is given. */
export function listTreatments(regime: Regime, query: TreatmentListQuery = {}): TreatmentSummary[] {
  checkRegime(regime);
  checkKeys(query, LIST_KEYS);
  const { date } = query;
  if (date !== undefined) assertIsoDate(date, "query.date");
  checkIds(regime, query);
  const rows: TreatmentSummary[] = [];
  for (const { tax, treatment } of select(regime, query)) {
    const rule = ruleOf(regime, treatment);
    const version =
      date === undefined ? undefined : treatment.rates.find((item) => inForce(date, item));
    rows.push(
      structuredClone({
        taxId: tax.id,
        taxName: tax.name,
        treatmentId: treatment.id,
        treatmentName: treatment.name,
        ...(treatment.local_name ? { localName: treatment.local_name } : {}),
        semanticCode: treatment.semantic_code,
        ...(rule ? { rule } : {}),
        ...(version ? { versionId: version.id, rate: version.rate } : {}),
      }),
    );
  }
  return rows;
}
