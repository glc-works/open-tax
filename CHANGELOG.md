# Changelog

Versions of the [`open-tax`](https://www.npmjs.com/package/open-tax) package. The package holds the packs, so a corrected rate reaches users with a new version. The compatibility policy is in [CONTRIBUTING.md](https://github.com/glc-works/open-tax/blob/main/CONTRIBUTING.md#versions-and-compatibility).

## 0.4.0 (2026-12-30)

Versions 0.2.0 and 0.3.0 were not published on npm. If you come from 0.1.0, read their sections below too: 0.2.0 changes the licence to MPL-2.0 and has breaking changes.

### Data

- Indonesia: import duty. The new tax `bea-masuk` holds 22 rates and amounts, and `hs-import-duty.json` gives all 11,702 lines of the tariff book BTKI 2022 with their general duty and dates. `hs-headings.json` lists the 1,273 headings. Preferential and additional duties are not included.
- Regional taxes of Indonesia: 36 more cities and regencies, Kabupaten Badung among them, so 119 packs in all. A second reader compared the packs with the regulations, except five rates in Maluku and Kota Ternate that were read once. Corrected: the vehicle transfer duty of Maluku is 7% from 14 July 2026, not 12%; the land-tax base of Kota Jayapura; four missing taxes of Kota Ternate; start dates in Kalimantan Selatan, Bengkulu and Nusa Tenggara Timur; some limits by one rupiah.
- Rows that rested on a highest rate, not a fixed one, are gone in Kota Serang and Kabupaten Sleman: `daerah-pbjt-electricity-industry` and `daerah-pbjt-electricity-own`.
- Indonesia: the tax object code for book royalties (28-103-01) and the official names of the other codes that PER-12/PJ/2026 added. Code 21-100-39 had a wrong name from the press. 39 unit codes of the tax invoice, marked `unverified`.

### Changed

- The validator accepts a rate above 100% for a tax of kind `customs` or `excise`, up to 200%.
- `--semantic standard` and `--semantic zero` now also return import duty for `id`. Name the tax to leave it out.

## 0.3.0 (2026-12-30)

Version 0.2.0 was not published on npm. If you come from 0.1.0, read its section below too: it changes the licence to MPL-2.0 and has breaking changes.

### Data

- Regional taxes of Indonesia: 83 new packs for 35 provinces and 48 cities and regencies, such as `id-31` (DKI Jakarta) and `id-3578` (Kota Surabaya). They hold the rates that each region sets: restaurants (PBJT, once PB1), hotels, parking, entertainment, electricity, land and buildings, vehicles, fuel, advertising and more.
- Indonesia: 288 tax object codes for withholding slips, 10 transaction codes of the tax invoice, and seven lists with the HS codes that a regulation ties to PPh 22, PPnBM or a PPN exemption.

### Changed

- `listPacks()` also returns the regional packs. The message for an unknown pack id names the country packs and counts the regional ones.

## 0.2.0 (2026-12-30)

### Licence

- The licence changes from Apache-2.0 to MPL-2.0. Version 0.1.0 stays under Apache-2.0. You can use the package, packs included, in a closed product; if you distribute changed versions of its files, those files stay under MPL-2.0.

### Breaking

- `resolveTaxAtDate` throws on an unknown tax, treatment, semantic code or query key, and on an empty string. The message names close matches. An empty list now only means that nothing is encoded for that date. The command exits with 1 in the same cases.
- `open-tax resolve` validates the pack first. `--no-validate` skips that.
- Paths in validation issues use ids, as in `/taxes/ppn/treatments/ppn-standard`. The JSON Pointer is in `pointer`.
- `effective_from_bound: in_force_by` is reported at the new level `info`, not as a warning.
- `from` and `to` in `diffPolicyChanges` select changes that start in the period. Before, they also returned every older change still in effect.
- `diffPolicyChanges` throws on an invalid filter date or an unknown filter key.
- The filter of `diffPolicyChanges` also rejects an unknown semantic code, a value that is not a list, and a `from` after `to`.
- Resolved rows, filtered diffs and `getSchemas()` are copies. Changing one no longer changes the data behind it.
- A bare name on the command line is a pack id. Write a folder or file with a slash, as in `./id`.
- Without a checkout, `open-tax` with no arguments prints the help and does not fail.

### Data

The first version with tax data. 315 treatments with 401 dated rate versions, each with citations. 58 treatments have more than one version:

- Indonesia: 250 treatments and the status of 97 laws and regulations, with dictionaries for payment codes, PTKP statuses, PPh 23 services and the PPh 21 incentive.
- Singapore 22, Malaysia 22, China 13 and India 8 treatments, as starters.

What each pack leaves out is listed in its README. If you used the packs from the repository before this version:

- China: withholding on non-residents is 10% (Implementation Regulations, Art. 91), not the statutory 20%.
- Singapore: the brackets of the partial and start-up exemptions hold tax rates (0.0425, 0.085, 0.17), not the exempt share.
- Renamed: `meterai-exempt` is `meterai-non-objek`, `in-gst-zero` is part of `in-gst-exempt`, and `in-gst-demerit-deferred` is `in-gst-tobacco-pan-masala`.
- Rate versions that are gone: `cn-eit-nr-passive-20` (now `-10`), `pph23-no-npwp-15-20261114` and `pph23-no-npwp-2-20261114` (now `-20090101`), `pph4-2-dividend-individual-20090101` (now `pph4-2-dividend-individual-withheld-20090101`), and `in-gst-luxury-40-tobacco` (now `in-gst-tobacco-pan-masala-40`).

### Format 1.1.0

- `instruments`: the legal status of the laws a pack cites, linked with `instrument_id`.
- `bracket_method` says how to apply brackets: `marginal`, `whole_amount` or `category`.
- The meaning of `value`, `statutory_value`, `base_formula` and the verification statuses is defined in the schemas and the README.
- Parameters can carry `effective_from`, `effective_to` and `legal_citations`.
- Files in format 1.0.0 are still accepted. open-tax 0.1.0 rejects files in format 1.1.0.

### Added

- The packs are in the npm package: `listPacks()`, `loadPack("id")`, `loadPolicyDiffs("id")`, `loadDictionaries("id")`, and the files under `open-tax/packs/`.
- Resolved rows carry `rule`, `parameters` in force on the date, `instruments`, `verification`, `collection`, `authorityCodes`, `taxKind` and `currency`.
- `explainNoMatch`, `getInstrument`, `listTreatments` and `parsePack`. All types are exported.
- `open-tax/resolve`: the lookup functions and types without file access, for browsers and single-file bundles.
- `open-tax list`, pack ids in place of paths, and `validate --json`, `--strict` and `--verbose`. `validate` also accepts one diff or dictionary. A date in the future gives a line on stderr.
- `diffPolicyChanges` filters by `treatmentIds` and names the instruments that changed between two regimes.
- The validator checks rates above 100%, bracket order, contradicting codes and rates, gaps and missing links between versions, dates and links of instruments, diffs and dictionaries against the rates, leftover template text, taxable treatments without a rate, amounts without a unit, and open ends of a tax scale. Schema messages name the property and the allowed values.

## 0.1.0

First version on npm, under Apache-2.0. Schemas, validator, `resolveTaxAtDate`, `diffPolicyChanges` and the `open-tax` command, without tax data.
