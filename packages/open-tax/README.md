# open-tax

Tax rules of [Open-Tax](https://github.com/glc-works/open-tax) as data: jurisdiction packs with dated rates and legal citations, a lookup by date, and a validator.

**Not legal advice.** A pack is a coded reference. It is not a filing position or a complete statement of the law. Where a number is missing, the pack is silent. Do not read silence as zero.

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

The country packs are `cn`, `id`, `in`, `my` and `sg`. Indonesia also has regional packs, such as `id-31` for Jakarta: `open-tax list` shows them all. Rates change with new versions of the package, so keep it up to date and see the [changelog](https://github.com/glc-works/open-tax/blob/main/CHANGELOG.md).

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

## Command line

```bash
open-tax list [<pack>] [--tax <id>] [--semantic <code>] [--date YYYY-MM-DD] [--json]
open-tax resolve <pack> --date YYYY-MM-DD [--tax <id>] [--treatment <id>] [--semantic <code>]
open-tax validate [path] [--strict] [--json] [--verbose]
```

`<pack>` is a pack id, a pack folder or a `regime.json` file. A bare name is always a pack id, so write a folder as `./id`. `list` uses today's date unless you give one. `resolve` checks the pack first and prints the JSON of `resolveTaxAtDate`.

`validate` checks a checkout, a pack, one diff or one dictionary. With no path it searches upward for a checkout. `--strict` also fails on warnings, and `--verbose` prints notes, such as start dates that are only bounds.

To install the command, run `npm install -g open-tax` or `pnpm add -g open-tax`.

## Library

| Function | Result |
| --- | --- |
| `listPacks()`, `loadPack(id)` | The bundled packs; one regime |
| `loadPolicyDiffs(id)`, `loadDictionaries(id)` | Its change log; its filing and commodity codes |
| `resolveTaxAtDate(regime, { date, taxId, treatmentId, semanticCode })` | The rows in force on that day, both ends inclusive. Only `date` is required |
| `explainNoMatch(regime, query)` | Why a query returns nothing |
| `listTreatments(regime, { date, taxId, semanticCode })` | What a pack contains |
| `getInstrument(regime, id)` | The status entry of a law |
| `validatePack(data)`, `parsePack(data)` | The issues found; the typed regime, or an error |
| `validatePolicyDiff`, `checkPolicyDiffAgainstPack`, `validateDictionary`, `checkDictionaryAgainstPack` | The same for diffs and dictionaries |
| `diffPolicyChanges(diffs, filter)`, `diffPolicyChanges(before, after)` | The change log, filtered; the edits between two regimes |
| `checkPackIntegrity(regime)`, `checkUnusedInstruments(regime, diffs, dictionaries)` | Parts of `validatePack` and of the command, on data that already fits the schema |
| `getSchemas()` | The three JSON Schemas |

`SEMANTIC_CODES` and `SCHEMA_VERSIONS` list the codes and the format versions of this release. The filter of `diffPolicyChanges` takes `from` and `to`, which select changes that start in that period, and the lists `semanticCodes`, `authorityCodes`, `taxIds` and `treatmentIds`. An id that no change names gives an empty list, not an error.

`open-tax/resolve` has the lookup functions and the types alone, without file access, for browsers and single-file bundles. Import the data as JSON (Node.js needs the `with` part, and 20.10 or newer for it):

```ts
import { resolveTaxAtDate, type Regime } from "open-tax/resolve";
import data from "open-tax/packs/id/regime.json" with { type: "json" };

const rows = resolveTaxAtDate(data as Regime, { date: "2025-06-01", taxId: "ppn" });
```

In plain JavaScript, leave out `type Regime` and `as Regime`. The schemas are at `open-tax/schemas/regime.schema.json` and its siblings.

## Versions and licence

The [compatibility policy](https://github.com/glc-works/open-tax/blob/main/CONTRIBUTING.md#versions-and-compatibility) says what a new version may change. Report a wrong or outdated rate with the [tax error form](https://github.com/glc-works/open-tax/issues/new/choose).

Licensed under the [Mozilla Public License 2.0](LICENSE). Attribution is in [NOTICE](NOTICE). You can use the package, packs included, in a closed product; if you distribute changed versions of its files, those files stay under MPL-2.0.
