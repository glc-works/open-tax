# Changelog

Versions of the [`open-tax`](https://www.npmjs.com/package/open-tax) package. The package holds the packs, so a corrected rate reaches users with a new version. The compatibility policy is in [CONTRIBUTING.md](https://github.com/glc-works/open-tax/blob/main/CONTRIBUTING.md#versions-and-compatibility).

## 0.2.0 (unreleased)

### Licence

- The licence changes from Apache-2.0 to MPL-2.0. Version 0.1.0 stays under Apache-2.0. You can use the package, packs included, in a closed product; if you distribute changed versions of its files, those files stay under MPL-2.0.

### Breaking

- `resolveTaxAtDate` throws on an unknown tax, treatment, semantic code or query key, and on an empty string. The message names close matches. An empty list now only means that nothing is encoded for that date. The command exits with 1 in the same cases.
- `open-tax resolve` validates the pack first. `--no-validate` skips that.
- Paths in validation issues use ids, as in `/taxes/ppn/treatments/ppn-standard`. The JSON Pointer is in `pointer`.
- `effective_from_bound: in_force_by` is reported at the new level `info`, not as a warning.
- `diffPolicyChanges` throws on an invalid filter date or an unknown filter key.
- Resolved rows and `getSchemas()` are copies. Changing one no longer changes the data behind it.

### Data

The first version with tax data. 314 treatments, each with citations and a history of rates:

- Indonesia: 249 treatments and the status of 95 laws and regulations, with dictionaries for payment codes, PTKP statuses, PPh 23 services and the PPh 21 incentive.
- Singapore 22, Malaysia 21, China 13 and India 9 treatments, as starters.

What each pack leaves out is listed in its README. If you used the packs from the repository before this version:

- China: withholding on non-residents is 10% (Implementation Regulations, Art. 91), not the statutory 20%.
- Singapore: the brackets of the partial and start-up exemptions hold tax rates (0.0425, 0.085, 0.17), not the exempt share.
- Renamed: `meterai-exempt` is `meterai-non-objek`, `in-gst-zero` is `in-gst-nil-rated` with the code `exempt`, and `in-gst-demerit-deferred` is `in-gst-tobacco-pan-masala`.

### Format 1.1.0

- `instruments`: the legal status of the laws a pack cites, linked with `instrument_id`.
- `bracket_method` says how to apply brackets: `marginal`, `whole_amount` or `category`.
- Parameters can carry `effective_from`, `effective_to` and `legal_citations`.
- Files in format 1.0.0 are still accepted. open-tax 0.1.0 rejects files in format 1.1.0.

### Added

- The packs are in the npm package: `listPacks()`, `loadPack("id")`, `loadPolicyDiffs("id")`, `loadDictionaries("id")`, and the files under `open-tax/packs/`.
- Resolved rows carry `rule`, `parameters` in force on the date, `instruments`, `verification`, `collection`, `authorityCodes`, `taxKind` and `currency`.
- `explainNoMatch`, `getInstrument`, `listTreatments` and `parsePack`. All types are exported.
- `open-tax/resolve`: the lookup functions without file access, for browsers and single-file bundles.
- `open-tax list`, pack ids in place of paths, and `validate --json`, `--strict` and `--verbose`. `validate` also accepts one diff or dictionary.
- `diffPolicyChanges` filters by `treatmentIds` and names the instruments that changed between two regimes.
- The validator checks rates above 100%, bracket order, contradicting codes and rates, gaps and missing links between versions, dates and links of instruments, diffs and dictionaries against the rates, and leftover template text. Schema messages name the property and the allowed values.

## 0.1.0

First version on npm, under Apache-2.0. Schemas, validator, `resolveTaxAtDate`, `diffPolicyChanges` and the `open-tax` command, without tax data.
