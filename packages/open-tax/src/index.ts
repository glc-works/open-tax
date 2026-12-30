// Copyright GLC Works and Open-Tax contributors.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { readSchemaDocument } from "./schema-path.js";
import type { SchemaBundle } from "./types.js";

export { diffPolicyChanges } from "./diff.js";
export { checkUnusedInstruments } from "./pack-files.js";
export { listPacks, loadDictionaries, loadPack, loadPolicyDiffs } from "./packs.js";
export { explainNoMatch, getInstrument, listTreatments, resolveTaxAtDate } from "./resolve.js";
export { SCHEMA_VERSIONS, SEMANTIC_CODES } from "./types.js";
export {
  checkDictionaryAgainstPack,
  checkPackIntegrity,
  checkPolicyDiffAgainstPack,
  parsePack,
  validateDictionary,
  validatePack,
  validatePolicyDiff,
} from "./validate.js";

export type {
  Bracket,
  ChangeType,
  Chargeability,
  Citation,
  Collection,
  Dictionary,
  DictionaryCorrelation,
  DictionaryEntry,
  InputCredit,
  Instrument,
  InstrumentChange,
  InstrumentStatus,
  IssueLevel,
  NoMatchExplanation,
  NoMatchReason,
  PackSummary,
  PolicyChange,
  PolicyDiff,
  PolicyDiffFilter,
  Rate,
  RateKind,
  RateSnapshot,
  RateVersion,
  Regime,
  RegimeChange,
  ResolveQuery,
  ResolvedRate,
  SchemaBundle,
  SchemaVersion,
  SemanticCode,
  SemanticMapping,
  Tax,
  TaxKind,
  Treatment,
  TreatmentListQuery,
  TreatmentParameter,
  TreatmentSummary,
  UnmatchedTreatment,
  ValidateOptions,
  ValidationIssue,
  ValidationResult,
  Verification,
  VerificationStatus,
} from "./types.js";

let schemaCache: SchemaBundle | undefined;

/** Parsed JSON Schema documents shipped with the package. Each call returns a copy. */
export function getSchemas(): SchemaBundle {
  if (!schemaCache) {
    schemaCache = {
      regime: readSchemaDocument("regime"),
      policyDiff: readSchemaDocument("policyDiff"),
      dictionaryEntry: readSchemaDocument("dictionaryEntry"),
    };
  }
  return structuredClone(schemaCache);
}
