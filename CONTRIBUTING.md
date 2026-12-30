# Contributing to Open-Tax

Open-Tax is data plus a small validator. The valuable change is usually a cited rate, a mapping rule, or a policy diff. The risky change is a number with no source.

Pack data is not legal advice. Do not add a rate you cannot point at.

## License

First-party contributions, including code, schemas, documentation, and tax
packs, are provided under the [Mozilla Public License 2.0 (MPL-2.0)](LICENSE).
Preserve applicable copyright and license notices. Third-party dependencies
and official source publications retain their own licenses and rights.

## Become a country pack maintainer

1. Read [benchmarks/global-comparison.md](benchmarks/global-comparison.md). Decide which local rules map to `standard`, `reduced`, `super_reduced`, `zero`, `exempt`, `out_of_scope`, `reverse_charge`, `withholding`, `luxury`, `not_collected`, and `final`. Write that decision down. It becomes `semantic_mappings` in the regime.
2. Open a [new country pack](.github/ISSUE_TEMPLATE/new-country-pack.yml) issue. Name the ISO code, the tax authority, the taxes in the first version, and what you will leave out.
3. Copy the starter:

   ```bash
   cp -R packs/_template packs/<iso>
   ```

   `<iso>` is the lowercase ISO 3166-1 alpha-2 code (`sg`, `de`, `br`). A subdivision pack uses `packs/<iso>-<subdivision>/` and a `pack_id` such as `us-ca`.
4. Replace `xx`, `XX`, `XXX`, and every `REPLACE` marker in `regime.json`. Set:
   - `jurisdiction`, `currency`, `authority`, and `maintainer`
   - one tax object per tax you actually encode
   - one treatment per local rule, with `semantic_code` and a `rule` that says when to pick it
   - at least one rate version per treatment, with `legal_citations`
5. Cite the law on every version you mark `verified` or `verified_starter`. The citation needs an `instrument` (statute, regulation, or gazette, with the article) and a `url`. Use `verified` only when you read the rate, the base and the date in the official text, or in the status record of an official legal database. Use `verified_starter` when you read it partly through extracts or a secondary source, and say so in its `notes`. Use `structure_only` for an entry without a rate. If you know the rate is in force on a date but have not cited the original commencement, set `effective_from_bound` to `in_force_by` and say so in `notes`.
6. Keep history. When a rate changes, add a new version. Set `effective_to` on the old one to the inclusive last day. Link them with `superseded_by` and `successor_of`. Do not overwrite the old number. A threshold or cap is a parameter: give it `effective_from` and `effective_to`, and repeat its `id` for another period. If you can establish the legal status of a cited instrument, add it to `instruments` with `status_as_of`, `source_url`, and `amended_by` or `revoked_by`, and point the citation at it with `instrument_id`. Use `unknown` rather than a guess.
7. Add `packs/<iso>/diffs/<date>-<instrument>.json` when the first version includes a transition. Its `id` is the file name without `.json`. An initial snapshot with no transition does not need a fake diff. Delete `diffs/CHANGELOG.example.json` if you are not using it.
8. Add `packs/<iso>/dictionaries/` when you have filing codes or commodity codes. A code without a cited tax consequence stays out of the file, unless the file is a list of headings or filing codes. A markdown note is enough until the first real code exists. Indonesia's `kbli-tax-hints.sample.json` is an empty structure on purpose.
9. Write `packs/<iso>/README.md`: what is encoded, what is not, and the URLs you used. State that silence is not zero. Reviewers check that it names the non-goals.
10. The validator and the shared tests check, among other things, that:
    - `regime.json` passes `npm run validate`
    - every treatment has a semantic mapping and at least one cited version
    - verified versions include a URL
    - date ranges inside one treatment do not overlap
    - versions that follow each other are linked, without a gap between linked ones
    - a rate is a share, so 11% is `0.11`, and nothing is above 1, except customs and excise duties (up to 2; ask to raise it if a law sets more)
    - a taxable treatment has a rate, and an amount has a `unit`
    - with `statutory_value` alone, `base_formula` describes the base without the rate
    - brackets are in order, carry `bracket_method`, and start at 0 and end open unless the `notes` of the band say why
    - `chargeability` is set and agrees with `semantic_code`
    - a diff agrees with the rates it describes
    - no template text is left, also not in the README
11. Test locally:

    ```bash
    npm ci
    npm test
    npm run typecheck
    npm run validate
    ```

    Node.js 20 or newer. `npm run validate` walks every directory under `packs/`. `npm run validate -- <iso> --strict` checks one pack and fails on warnings too. Paths are relative to the repository root, as in `packs/<iso>/diffs/<file>.json`.
12. Open a pull request. The template requires the legal citation, the effective dates, a green validation run, and a policy diff or an explanation of why there is no diff.
13. After the pack is accepted, a project maintainer adds you to [MAINTAINERS.md](MAINTAINERS.md) and uncomments a CODEOWNERS line:

    ```
    /packs/<iso>/    @your-github-handle
    ```

    `.github/CODEOWNERS` is ready for that line. Do not add yourself as owner in the same pull request that introduces unverified rates.

`packs/_template` uses pack id `xx` so the folder name does not have to match. A real folder must match `pack_id`.

## Report a wrong rate or an outdated rule

Use the [tax error or update](.github/ISSUE_TEMPLATE/tax-error-or-update.yml) form. The issue is not reviewable without all of these:

| Field | What to put |
| --- | --- |
| Jurisdiction | ISO code, and subdivision if the rule is local |
| Code or rule | Semantic code, treatment id, authority code, or the name of the missing rule |
| Legal reference | Statute, regulation, gazette, or tax-authority URL |
| Pinpoint | Article, section, or page |
| Effective date | `YYYY-MM-DD`. Include the end date if the rule is temporary |
| Expected versus actual | What a caller of `resolveTaxAtDate` gets today, and what the source requires |

Also say whether this is a wrong rate, an outdated regulation, a missing effective date, a missing exemption, a wrong semantic mapping, or an edge case (who is selling, what the good is, and which condition the general rate misses).

What happens next is in [MAINTAINERS.md](MAINTAINERS.md). Short version: a correction adds a new rate version and a policy diff. It does not silently edit yesterday's number.

## Change the schema or the library

- Schemas are draft 2020-12 in `schemas/`. The build copies them, the packs and the changelog into the package.
- `packages/open-tax` is ESM and CJS. The public functions are the exports of `src/index.ts`, listed in the [package README](packages/open-tax/README.md#library). `src/resolve.ts` must not read files, because it is also published alone. The `open-tax` command is `src/cli.ts`; `npm run validate` runs it with no arguments.
- `base_formula` is a string for humans and agents. Do not evaluate it.
- Rates in JSON are decimal strings (`0.11` for 11%). Do not put binary floats in the files.
- Run `npm test`, `npm run typecheck`, and `npm run validate` before opening the pull request. Add a line to the unreleased section of [CHANGELOG.md](CHANGELOG.md) when users of the package will notice the change.

## Versions and compatibility

There are two version numbers.

`schema_version` is the format of the JSON files. It is in every regime, diff and dictionary.

- A new optional field, or a new value in an enum, raises the middle number. An older open-tax rejects a file that uses it, because the schemas allow no unknown properties. From 0.2.0 on, the message asks for a newer open-tax.
- Removing or renaming a field, or changing its meaning, raises the first number.
- A new open-tax keeps reading every earlier format with the same first number. This version reads 1.0.0 and 1.1.0.
- A file states the lowest version that has the fields it uses.

`version` in `packages/open-tax/package.json` is the npm package, which holds the packs.

- Patch: corrected or added data, and fixes that keep the interface.
- Minor: new functions, options or format versions. While the version starts with 0, a minor version may also change behaviour. The changelog says so under "Breaking".
- Treatment ids and version ids are part of the interface. Do not rename or remove one in a patch.

Publish the package together with data in a new format, so that `npx open-tax validate` can read `main`.

## Code of conduct

Disagree about a mapping in the open, with the citation attached. Do not present an estimate as a verified rate.
