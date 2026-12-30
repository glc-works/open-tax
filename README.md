# Open-Tax

Open-Tax is an open, machine-readable standard for tax codification: versioned jurisdiction packs and regulatory policy diffs for accounting systems and AI agents. An npm package holds the packs, a lookup by date and a validator.

The first-party code, schemas, documentation, and tax packs are published under the [Mozilla Public License 2.0 (MPL-2.0)](LICENSE). Attribution and source availability information live in [NOTICE](NOTICE).

**Not legal advice.** A pack is a coded reference so software can apply a cited rule on a cited date. It is not a filing position, a tax opinion, or a complete statement of the law. Where a number is missing, the pack is silent. Do not read silence as zero.

## Quick start

Requires Node.js 20 or newer. The packs are inside the npm package.

```bash
npx open-tax list
npx open-tax list id --tax ppn --date 2025-06-01
npx open-tax resolve id --date 2025-06-01 --treatment ppn-standard
```

The last command prints Indonesia's standard VAT on that day: `"value": "0.11"`, which is 11%.

The same in code, after `npm install open-tax`:

```js
import { loadPack, resolveTaxAtDate } from "open-tax";

const [row] = resolveTaxAtDate(loadPack("id"), {
  date: "2025-06-01",
  treatmentId: "ppn-standard",
});

row.rate.value; // "0.11": 11% of the full price
row.rate.statutory_value; // "0.12": the 12% printed in the law
row.rate.base_formula; // "11/12 * (nilai impor | harga jual | penggantian)"
row.rule; // when to use this treatment
row.instruments[0].status; // "in_force", as of row.instruments[0].status_as_of
```

The country packs are `cn`, `id`, `in`, `my` and `sg`. Indonesia also has regional packs, such as `id-31` for Jakarta: `open-tax list` shows them all. Rates change with new versions of the package, so keep it up to date and see the [changelog](CHANGELOG.md).

## Reading a result

- **Rates are decimal strings.** `"0.11"` means 11%. Use a decimal library for money.
- **With `value`, the tax is `value` times the full price**, or for `ad_valorem` times the base that `base_formula` names, if any. The full price is the price before the tax itself. `statutory_value` is then only the rate printed in the law, and `base_formula` (for `ad_valorem`, the notes) shows how the law gets from it to `value`. For PPN on 1,200,000, 11% of the price and 12% of 11/12 of the price are both 132,000. 12% of the full price is wrong.
- **Without `value`, the tax is `statutory_value` times the base in `base_formula`.** `ppn-nilai-lain-film` has only `statutory_value` 0.12 and a base that depends on the facts: work out the base and multiply. The library never evaluates `base_formula`.
- **An empty list is not a zero rate.** It means that nothing is encoded for that date. `explainNoMatch` gives the reason, and the command prints it on stderr. A wrong id is an error.
- **`effectiveFromBound: "in_force_by"`** means that the rate was in force on `effectiveFrom` and may have started earlier.
- **A future date is an assumption.** A row without `effectiveTo` had no known end on `verification.reviewed_on`. The command says so on stderr when the date is later than today.

`rate.kind` says which fields to read:

| Kind | Read |
| --- | --- |
| `ad_valorem` | `value`, a share of the full price, or of the base that `base_formula` names |
| `formula` | `value` or `statutory_value`, as above. With neither, `base_formula` describes the whole calculation |
| `specific` | `value`, an amount in `currency` per `unit` |
| `schedule` | `brackets`, applied as `bracket_method` says to the base that `base_formula` names, if any. The notes say so when the band is chosen by another amount. When brackets are absent, `notes` says what to use instead |
| `none` | no rate, for example an exempt supply. `rule` and the notes say why |

`over` is exclusive and `up_to` is inclusive. `bracket_method` is one of:

- `marginal`: each rate applies to the part of the base inside its band, as in an income tax scale.
- `whole_amount`: one band gives the rate for the whole base. In `pph21-ter-monthly-a`, a monthly wage of 5,500,000 falls in the band over 5,400,000 up to 5,650,000, so the tax is 0.25% of 5,500,000 = 13,750.
- `category`: the bands are classes named by `label`, not amounts.

`parameters` holds the thresholds and caps in force on the date. `verification.status` says how far the entry was checked:

| Status | Meaning |
| --- | --- |
| `verified` | Rate, base and date were read in the official text, or in the status record of an official legal database |
| `verified_starter` | Read by one reviewer, partly through extracts or a secondary source. Check the citation before filing |
| `structure_only` | No rate is given, on purpose |
| `unverified` | Not checked |

Most Indonesian entries are `verified_starter`.

`instruments` gives the legal status of the cited laws: `in_force`, `amended`, `partly_revoked`, `revoked`, `lapsed` or `unknown`. A status was true on its `status_as_of`, so show that date next to it. A past rate often cites a law that has since been revoked. Indonesia lists every law it relies on. The starter packs list only those whose status was established, so a missing entry means not checked. `getInstrument(regime, id)` looks one up by the `instrument_id` of a citation.

More functions are listed in the [package README](packages/open-tax/README.md#library).

## Command line

```bash
open-tax list [<pack>] [--tax <id>] [--semantic <code>] [--date YYYY-MM-DD] [--json]
open-tax resolve <pack> --date YYYY-MM-DD [--tax <id>] [--treatment <id>] [--semantic <code>]
open-tax validate [path] [--strict] [--json] [--verbose]
```

`<pack>` is a pack id, a pack folder or a `regime.json` file. A bare name is always a pack id, so write a folder as `./id`. `list` uses today's date unless you give one. `resolve` checks the pack first and prints the JSON of `resolveTaxAtDate`.

`validate` checks a checkout, a pack, one diff or one dictionary. With no path it searches upward for a checkout. `--strict` also fails on warnings, and `--verbose` prints notes, such as start dates that are only bounds.

To install the command, run `npm install -g open-tax` or `pnpm add -g open-tax`.

## Four layers

1. **Jurisdiction tax regime.** `packs/<iso>/regime.json` names the country, currency, tax authority, and maintainer, then lists each tax and its treatments. Every rate version has `effective_from`, an optional inclusive `effective_to`, legal citations, and `successor_of` / `superseded_by` links. History stays in the file. An optional `instruments` list gives the legal status of each cited law or regulation: in force, amended, partly revoked, revoked or lapsed, with what changed it and when. A citation points to it with `instrument_id`.
2. **Semantic tax treatment codes.** Local rules map onto a small universal vocabulary: `standard`, `reduced`, `super_reduced`, `zero`, `exempt`, `out_of_scope`, `reverse_charge`, `withholding`, `luxury`, `not_collected`, and `final`. The mapping rule on each treatment says when to choose it. Local names stay in `local_name` and `local_code`.
3. **Authority, filing, and commodity dictionaries.** KAP/KJS, HS, BTKI, HSN/SAC, NCM, and similar codes are identifiers. A dictionary entry may point at a treatment. The code itself is not a rate.
4. **Regulatory policy diffs.** `packs/<iso>/diffs/*.json` is the change log: legal basis, effective date, affected codes, the base formula in words, and the migration impact on invoicing, payroll, or filing.

The library loads, looks up and checks this data. It does not evaluate `base_formula` and it does not compute money.

## Develop from a checkout

```bash
git clone https://github.com/glc-works/open-tax.git
cd open-tax
npm ci
npm test
npm run typecheck
npm run validate
```

`npm run validate` checks every pack under `packs/` against the JSON Schemas and the integrity rules: links and dates of versions, rates and brackets, citations, and the diffs and dictionaries against the rates.

`npm test` also builds the package and checks the packed tarball. The build copies `schemas/`, `packs/` (without `_template`) and `CHANGELOG.md` into it. How a release works is in [MAINTAINERS.md](MAINTAINERS.md#release-of-the-npm-package).

## Country packs

Copy [`packs/_template`](packs/_template) to `packs/<iso>/`. The step-by-step maintainer guide is [CONTRIBUTING.md](CONTRIBUTING.md#become-a-country-pack-maintainer). How a local rule lands on a universal key is [benchmarks/global-comparison.md](benchmarks/global-comparison.md).

The deepest pack is [Indonesia](packs/id/README.md): PPN and PPnBM with their history, PPh 4(2), 15, 21 (including the full TER tables), 22, 23, 26 and corporate income tax, import duty for every line of the tariff book, stamp duty, regional-tax ceilings, the DJP code lists and the HS codes that a tax regulation names. The rates that 35 provinces and 84 cities and regencies set themselves, such as the restaurant tax (PBJT, once PB1), are in packs such as [`id-31`](packs/id-31/README.md) for Jakarta and [`id-3578`](packs/id-3578/README.md) for Surabaya. What is left out, such as treaty rates and preferential duties, is listed there. A gap is never filled with an invented number.

Starter packs cover [Singapore](packs/sg/README.md), [Malaysia](packs/my/README.md), [China](packs/cn/README.md) and [India](packs/in/README.md): the main consumption-tax rates and, except for India, headline income tax.

## Corrections

Wrong rate, outdated regulation, missing effective date, or an edge case: open a [tax error or update](.github/ISSUE_TEMPLATE/tax-error-or-update.yml) issue. Required fields are the jurisdiction, the code or rule, a legal reference or gazette URL, the effective date, and expected versus actual. The review path is [MAINTAINERS.md](MAINTAINERS.md).

A pull request that changes a regulated rule must cite the source, keep `effective_from` / `effective_to`, pass validation, and add a policy diff. The checklist is in the [pull request template](.github/PULL_REQUEST_TEMPLATE.md).

## Repository map

| Path | Role |
| --- | --- |
| `schemas/` | JSON Schema draft 2020-12 for regimes, policy diffs, and dictionary entries |
| `packs/_template/` | Copy-paste starter |
| `packs/id/` | Indonesia |
| `packs/id-<region>/` | Regional taxes of Indonesian provinces, cities and regencies |
| `packs/sg/`, `packs/my/`, `packs/cn/`, `packs/in/` | Singapore, Malaysia, China and India starters |
| `benchmarks/` | How other administrations and open projects relate to the four layers |
| `packages/open-tax/` | TypeScript ESM and CJS library, and the `open-tax` command |
| `CHANGELOG.md` | What changed in each version of the package |
| `packaging/homebrew/` | Homebrew formula template. Not published yet |
| `NOTICE` | Attribution and source availability information |

## Inspiration

Open-Tax does not copy these projects. They shaped the design, and they keep their own licenses:

- [GOBL](https://github.com/invopop/gobl) (`invopop/gobl`): a regime-and-category model for business documents. Open-Tax is a dated reference pack and diff log, not an invoice schema.
- Singapore IRAS GST categories (standard-rated, zero-rated, exempt, out of scope), which line up with the semantic keys.
- China's 税收分类编码: a classification code on the VAT invoice, which belongs in the dictionary layer.
- India's HSN and SAC codes: commodity and service identifiers that a notification then attaches to a slab.
- WCO Harmonized System correlations, including Indonesia's BTKI. The code classifies the good. A regulation, not the code, sets the tax.
- [OpenFisca](https://openfisca.org/): parameters that carry a start date and a legal reference. Open-Tax keeps that idea in JSON and does not ship an executable formula engine.
- [datasets/harmonized-system](https://github.com/datasets/harmonized-system): an open HS dataset. Open-Tax lists only the HS codes that a tax regulation names, from that regulation, and does not vendor the nomenclature.

The comparison is written out in [benchmarks/global-comparison.md](benchmarks/global-comparison.md).
