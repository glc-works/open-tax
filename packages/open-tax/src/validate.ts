// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import { parseIsoDate, rangesOverlap } from "./dates.js";
import {
  checkInstruments,
  checkMissingRates,
  checkPlaceholders,
  checkReviewDate,
  checkTreatment,
  checkTreatmentNames,
} from "./integrity.js";
import { issue, nameIssues } from "./issues.js";
import { readSchemaDocument, type SchemaName } from "./schema-path.js";
import { didYouMean } from "./suggest.js";
import { SCHEMA_VERSIONS } from "./types.js";
import type {
  Dictionary,
  DictionaryEntry,
  PolicyDiff,
  Regime,
  Treatment,
  ValidationIssue,
  ValidationResult,
  ValidateOptions,
  Verification,
} from "./types.js";

export { checkDictionaryAgainstPack, checkPolicyDiffAgainstPack } from "./pack-files.js";

const validators = new Map<SchemaName, ValidateFunction>();

function compile(name: SchemaName): ValidateFunction {
  const cached = validators.get(name);
  if (cached) return cached;
  const ajv = new Ajv2020({ allErrors: true, strict: true, verbose: true });
  ajv.addFormat("date", {
    type: "string",
    validate: (value: string) => parseIsoDate(value) !== undefined,
  });
  ajv.addFormat("uri", {
    type: "string",
    validate: (value: string) => {
      try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
      } catch {
        return false;
      }
    },
  });
  const validate = ajv.compile(readSchemaDocument(name));
  validators.set(name, validate);
  return validate;
}

function formatAjvPath(error: ErrorObject): string {
  const base = error.instancePath || "";
  const missing =
    error.keyword === "required" && "missingProperty" in error.params
      ? String(error.params.missingProperty)
      : "";
  const joined = missing ? `${base}/${missing}` : base;
  return joined.length > 0 ? joined : "/";
}

function shown(value: unknown): string {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}

/** Ajv's own text leaves out the offending property, the allowed values and the value found. */
function schemaMessage(error: ErrorObject): string {
  const params = error.params as Record<string, unknown>;
  const got = ` Got ${shown(error.data)}.`;
  switch (error.keyword) {
    case "additionalProperties": {
      const name = String(params.additionalProperty);
      const known = Object.keys(
        (error.parentSchema as { properties?: object } | undefined)?.properties ?? {},
      );
      return `Unknown property "${name}".${didYouMean(name, known)}`;
    }
    case "required":
      return `Required property "${String(params.missingProperty)}" is missing.`;
    case "enum":
      return `Must be one of: ${(params.allowedValues as unknown[]).join(", ")}.${got}`;
    case "format":
      return params.format === "date"
        ? `Must be a real calendar date, YYYY-MM-DD.${got}`
        : `Must be an http or https URL.${got}`;
    case "pattern":
      return `Must match ${String(params.pattern)}.${got}`;
    case "type":
      return `Must be ${String(params.type)}.${got}`;
    default:
      return `${error.message ?? "Schema validation failed"}.`;
  }
}

/** A file from a later format fails on many fields. Say the one thing that helps instead. */
function newerVersionIssue(data: unknown): ValidationIssue | undefined {
  const version = (data as { schema_version?: unknown } | null)?.schema_version;
  const parts = typeof version === "string" ? /^(\d+)\.(\d+)\.(\d+)$/.exec(version) : null;
  const latest = SCHEMA_VERSIONS[SCHEMA_VERSIONS.length - 1]?.split(".").map(Number) ?? [];
  if (!parts) return undefined;
  for (let index = 0; index < 3; index += 1) {
    const step = Number(parts[index + 1]) - (latest[index] ?? 0);
    if (step < 0) return undefined;
    if (step > 0) {
      return issue(
        "error",
        "/schema_version",
        `This file uses format ${version}. This open-tax reads ${SCHEMA_VERSIONS.join(" and ")}. Install a newer open-tax.`,
      );
    }
  }
  return undefined;
}

function schemaIssues(name: SchemaName, data: unknown): ValidationIssue[] {
  const newer = newerVersionIssue(data);
  if (newer) return [newer];
  const validate = compile(name);
  if (validate(data)) return [];
  return (validate.errors ?? []).map((error) =>
    issue("error", formatAjvPath(error), schemaMessage(error)),
  );
}

const NEW_FIELDS = /"(instruments|instrument_id|bracket_method|dated_parameter)":/;

function isDated(parameter: unknown): boolean {
  return (
    typeof parameter === "object" &&
    parameter !== null &&
    ["effective_from", "effective_to", "legal_citations"].some((key) => key in parameter)
  );
}

function result(data: unknown, found: ValidationIssue[]): ValidationResult {
  const issues = [...found];
  if ((data as { schema_version?: unknown } | null)?.schema_version === "1.0.0") {
    const text = JSON.stringify(data, (key, value: unknown) =>
      key === "parameters" && Array.isArray(value)
        ? value.map((item: unknown) => ({ dated_parameter: isDated(item) || undefined }))
        : value,
    );
    const field = NEW_FIELDS.exec(text)?.[1];
    if (field) {
      issues.push(issue("warning", "/schema_version", `${field} came with format 1.1.0. Set schema_version to 1.1.0.`));
    }
  }
  return {
    valid: issues.every((item) => item.level !== "error"),
    issues: nameIssues(data, issues),
  };
}

function verificationOf(versionStatus: Verification | undefined, treatment?: Treatment): Verification | undefined {
  return versionStatus ?? treatment?.verification;
}

function requireVerifiedCitation(
  issues: ValidationIssue[],
  path: string,
  verification: Verification | undefined,
  citations: Array<{ url?: string; instrument?: string }> | undefined,
): void {
  if (verification?.status !== "verified" && verification?.status !== "verified_starter") return;
  if (!citations || citations.length === 0) {
    issues.push(issue("error", path, "Verified entries need at least one legal citation."));
    return;
  }
  const cited = citations.some((citation) => Boolean(citation.url) && Boolean(citation.instrument));
  if (!cited) {
    issues.push(
      issue(
        "error",
        path,
        "Verified entries need a citation that has both an instrument and a URL.",
      ),
    );
  }
}

export function checkPackIntegrity(regime: Regime, options: ValidateOptions = {}): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (options.expectedPackId && regime.pack_id !== options.expectedPackId) {
    issues.push(
      issue(
        "error",
        "/pack_id",
        `pack_id is ${regime.pack_id} but the folder expects ${options.expectedPackId}.`,
      ),
    );
  }
  const countryPrefix = regime.pack_id.split("-")[0] ?? regime.pack_id;
  if (countryPrefix !== regime.jurisdiction.code.toLowerCase()) {
    issues.push(
      issue(
        "error",
        "/jurisdiction/code",
        `jurisdiction.code ${regime.jurisdiction.code} does not match the country prefix of pack_id ${regime.pack_id}.`,
      ),
    );
  }

  if (regime.pack_id !== "xx") {
    if (regime.currency === "XXX") {
      issues.push(issue("error", "/currency", "XXX is the template's placeholder, not a currency."));
    }
    issues.push(...checkPlaceholders(regime), ...checkMissingRates(regime));
  }

  const taxIds = new Set<string>();
  const treatmentById = new Map<string, { taxId: string; treatment: Treatment; path: string }>();
  const versionIds = new Set<string>();

  regime.taxes.forEach((tax, taxIndex) => {
    const taxPath = `/taxes/${taxIndex}`;
    if (taxIds.has(tax.id)) {
      issues.push(issue("error", `${taxPath}/id`, `Duplicate tax id ${tax.id}.`));
    }
    taxIds.add(tax.id);
    issues.push(...checkTreatmentNames(tax, taxPath));

    tax.treatments.forEach((treatment, treatmentIndex) => {
      const treatmentPath = `${taxPath}/treatments/${treatmentIndex}`;
      if (treatmentById.has(treatment.id)) {
        issues.push(issue("error", `${treatmentPath}/id`, `Duplicate treatment id ${treatment.id}.`));
      }
      treatmentById.set(treatment.id, { taxId: tax.id, treatment, path: treatmentPath });

      issues.push(...checkTreatment(treatment, treatmentPath, regime.schema_version, tax.kind));

      const versionsById = new Map(treatment.rates.map((version) => [version.id, version]));
      const openEnded = treatment.rates.filter((version) => version.effective_to === undefined);
      if (openEnded.length > 1) {
        issues.push(
          issue(
            "error",
            `${treatmentPath}/rates`,
            `Treatment ${treatment.id} has more than one open-ended rate version.`,
          ),
        );
      }

      const ranges: Array<{ id: string; from: number; to: number; path: string }> = [];
      treatment.rates.forEach((version, versionIndex) => {
        const versionPath = `${treatmentPath}/rates/${versionIndex}`;
        if (versionIds.has(version.id)) {
          issues.push(issue("error", `${versionPath}/id`, `Duplicate rate version id ${version.id}.`));
        }
        versionIds.add(version.id);

        const from = parseIsoDate(version.effective_from);
        const to = version.effective_to ? parseIsoDate(version.effective_to) : undefined;
        if (from === undefined) {
          issues.push(issue("error", `${versionPath}/effective_from`, "Invalid effective_from."));
        } else if (version.effective_to && to === undefined) {
          issues.push(issue("error", `${versionPath}/effective_to`, "Invalid effective_to."));
        } else if (from !== undefined && to !== undefined && to < from) {
          issues.push(
            issue("error", versionPath, "effective_to is earlier than effective_from."),
          );
        } else if (from !== undefined) {
          ranges.push({
            id: version.id,
            from,
            to: to ?? Number.POSITIVE_INFINITY,
            path: versionPath,
          });
        }

        if (version.effective_from_bound === "in_force_by") {
          issues.push(
            issue(
              "info",
              `${versionPath}/effective_from_bound`,
              "effective_from is an in-force bound. The legal commencement may be earlier than this date.",
            ),
          );
        }

        if (version.successor_of) {
          const previous = versionsById.get(version.successor_of);
          if (!previous) {
            issues.push(
              issue(
                "error",
                `${versionPath}/successor_of`,
                `successor_of ${version.successor_of} is not a version of treatment ${treatment.id}.`,
              ),
            );
          } else if (previous.superseded_by !== version.id) {
            issues.push(
              issue(
                "error",
                `${versionPath}/successor_of`,
                `${version.id} names ${previous.id} as predecessor, but ${previous.id} does not name ${version.id} as superseded_by.`,
              ),
            );
          } else {
            const previousFrom = parseIsoDate(previous.effective_from);
            if (from !== undefined && previousFrom !== undefined && previousFrom >= from) {
              issues.push(
                issue(
                  "error",
                  `${versionPath}/successor_of`,
                  `${version.id} must start after ${previous.id}. A successor link cannot be a self-link or run backwards.`,
                ),
              );
            }
          }
        }
        if (version.superseded_by) {
          const next = versionsById.get(version.superseded_by);
          if (!next) {
            issues.push(
              issue(
                "error",
                `${versionPath}/superseded_by`,
                `superseded_by ${version.superseded_by} is not a version of treatment ${treatment.id}.`,
              ),
            );
          } else if (next.successor_of !== version.id) {
            issues.push(
              issue(
                "error",
                `${versionPath}/superseded_by`,
                `${version.id} names ${next.id} as successor, but ${next.id} does not name ${version.id} as successor_of.`,
              ),
            );
          }
        }

        const status = verificationOf(version.verification, treatment);
        requireVerifiedCitation(issues, `${versionPath}/legal_citations`, status, version.legal_citations);

        if (
          version.rate.kind === "schedule" &&
          (!version.rate.brackets || version.rate.brackets.length === 0) &&
          (!version.rate.notes || version.rate.notes.trim().length < 20)
        ) {
          issues.push(
            issue(
              "error",
              `${versionPath}/rate`,
              "A schedule with no brackets must explain, in notes, why the table is not transcribed.",
            ),
          );
        }
        if (version.rate.kind === "ad_valorem" && version.rate.value === undefined) {
          issues.push(issue("error", `${versionPath}/rate/value`, "An ad valorem rate needs value."));
        }
        if (version.rate.kind === "formula" && version.rate.base_formula === undefined) {
          issues.push(
            issue("error", `${versionPath}/rate/base_formula`, "A formula rate needs base_formula."),
          );
        }
        if (
          version.rate.kind === "specific" &&
          (version.rate.value === undefined || version.rate.currency === undefined)
        ) {
          issues.push(
            issue("error", `${versionPath}/rate`, "A specific rate needs value and currency."),
          );
        }
      });

      ranges.sort((left, right) => left.from - right.from);
      for (let index = 1; index < ranges.length; index += 1) {
        const previous = ranges[index - 1];
        const current = ranges[index];
        if (!previous || !current) continue;
        if (current.from <= previous.to) {
          issues.push(
            issue(
              "error",
              current.path,
              `Rate version ${current.id} overlaps ${previous.id} in treatment ${treatment.id}.`,
            ),
          );
        }
      }
    });
  });

  const mapped = new Set<string>();
  regime.semantic_mappings.forEach((mapping, index) => {
    const path = `/semantic_mappings/${index}`;
    if (mapped.has(mapping.treatment_id)) {
      issues.push(
        issue("error", path, `Treatment ${mapping.treatment_id} is mapped more than once.`),
      );
    }
    mapped.add(mapping.treatment_id);
    const found = treatmentById.get(mapping.treatment_id);
    if (!found) {
      issues.push(
        issue("error", `${path}/treatment_id`, `Unknown treatment ${mapping.treatment_id}.`),
      );
      return;
    }
    if (found.treatment.semantic_code !== mapping.semantic_code) {
      issues.push(
        issue(
          "error",
          `${path}/semantic_code`,
          `Mapping says ${mapping.semantic_code} but treatment ${mapping.treatment_id} is ${found.treatment.semantic_code}.`,
        ),
      );
    }
  });

  for (const [treatmentId, found] of treatmentById) {
    if (!mapped.has(treatmentId)) {
      issues.push(
        issue(
          "error",
          `${found.path}/id`,
          `Treatment ${treatmentId} has no semantic_mappings rule.`,
        ),
      );
    }
  }

  issues.push(...checkInstruments(regime));
  return nameIssues(regime, issues);
}

export function validatePack(data: unknown, options: ValidateOptions = {}): ValidationResult {
  const schema = schemaIssues("regime", data);
  if (schema.some((item) => item.level === "error") || options.integrity === false) {
    return result(data, schema);
  }
  const integrity = checkPackIntegrity(data as Regime, options);
  return result(data, [...schema, ...integrity]);
}

/** Validate and return the data typed as a regime. Throws with every error in the message. */
export function parsePack(data: unknown, options: ValidateOptions = {}): Regime {
  const checked = validatePack(data, options);
  if (!checked.valid) {
    const errors = checked.issues.filter((item) => item.level === "error");
    throw new Error(errors.map((item) => `${item.path}: ${item.message}`).join("\n"));
  }
  return data as Regime;
}

export function validatePolicyDiff(data: unknown): ValidationResult {
  const issues = schemaIssues("policyDiff", data);
  if (issues.some((item) => item.level === "error")) return result(data, issues);
  const diff = data as PolicyDiff;
  issues.push(...checkReviewDate(diff.verification, ""));
  const changeIds = new Set<string>();
  diff.changes.forEach((change, index) => {
    if (changeIds.has(change.id)) {
      issues.push(issue("error", `/changes/${index}/id`, `Duplicate change id ${change.id}.`));
    }
    changeIds.add(change.id);
    if (!change.effective_to) return;
    const from = parseIsoDate(change.effective_from);
    const to = parseIsoDate(change.effective_to);
    if (from !== undefined && to !== undefined && to < from) {
      issues.push(
        issue(
          "error",
          `/changes/${index}`,
          "effective_to is earlier than effective_from.",
        ),
      );
    }
  });
  return result(data, issues);
}

export function validateDictionary(data: unknown): ValidationResult {
  const issues = schemaIssues("dictionaryEntry", data);
  if (issues.some((item) => item.level === "error")) return result(data, issues);
  const dictionary = data as Dictionary;
  issues.push(...checkReviewDate(dictionary.verification, ""));
  if (
    (dictionary.verification?.status === "verified" ||
      dictionary.verification?.status === "verified_starter") &&
    dictionary.entries.length === 0
  ) {
    issues.push(issue("error", "/entries", "A verified dictionary needs at least one entry."));
  }
  const byCode = new Map<string, DictionaryEntry[]>();
  dictionary.entries.forEach((entry, index) => {
    const same = byCode.get(entry.code) ?? [];
    const overlaps = same.some((other) =>
      rangesOverlap(
        other.effective_from ?? "0001-01-01",
        other.effective_to,
        entry.effective_from ?? "0001-01-01",
        entry.effective_to,
      ),
    );
    if (overlaps) {
      issues.push(
        issue("error", `/entries/${index}/code`, `Code ${entry.code} appears twice for the same dates.`),
      );
    }
    byCode.set(entry.code, [...same, entry]);
    issues.push(...checkReviewDate(entry.verification, `/entries/${index}`));
    const status = entry.verification ?? dictionary.verification;
    requireVerifiedCitation(issues, `/entries/${index}/legal_citations`, status, entry.legal_citations);
    if (entry.effective_from && entry.effective_to) {
      const from = parseIsoDate(entry.effective_from);
      const to = parseIsoDate(entry.effective_to);
      if (from !== undefined && to !== undefined && to < from) {
        issues.push(issue("error", `/entries/${index}`, "effective_to is earlier than effective_from."));
      }
    }
  });
  return result(data, issues);
}
