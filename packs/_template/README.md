# Country pack template

Copy this folder to `packs/<iso>/`, using the lowercase ISO 3166-1 alpha-2 code (`sg`, `id`, `de`). Then replace every `REPLACE` marker and the `xx` / `XX` identifiers.

`XX` is not a country. The `none` rates in `regime.json` are placeholders so the file validates before you have a citation. Do not publish them as law: in a real pack the validator warns about a taxable treatment without a rate.

## Minimum contents

1. `regime.json` with the authority, maintainer, one semantic mapping per treatment, and at least one cited rate version.
2. `README.md` stating what the pack covers and what it deliberately leaves out. The validator requires it, and rejects this text and markers such as `REPLACE` outside this folder.
3. `diffs/` when you encode a change over time. An initial snapshot with no transition does not need a fake diff; delete `CHANGELOG.example.json` in that case.
4. `dictionaries/` when you map filing codes or commodity codes. A markdown note is enough until the first verified code exists.

## Dates

- `effective_from` is inclusive.
- `effective_to` is the inclusive last day. Omit it while the version is still open.
- Use `effective_from_bound: "in_force_by"` only when you have verified the rate on that date but have not yet cited the original commencement.
- When the law changes, add a new version. Point `superseded_by` and `successor_of` at each other. Do not edit the old number.

## Status of laws and regulations (optional)

A rate version says when a number applies. `instruments` says whether the law behind it still stands. List each cited law or regulation once and point citations at it with `instrument_id`:

```json
{
  "id": "act-1-2020",
  "instrument": "Act 1/2020",
  "title": "Example act",
  "status": "revoked",
  "status_as_of": "2026-01-01",
  "in_force_from": "2020-01-01",
  "in_force_to": "2025-06-30",
  "revoked_by": [
    { "instrument": "Act 2/2025", "effective_from": "2025-07-01", "scope": "whole", "pinpoint": "s 9" }
  ],
  "source_url": "https://example.org/act-2-2025",
  "verification": { "status": "verified", "reviewed_on": "2026-01-01" }
}
```

The statuses are `in_force`, `amended`, `partly_revoked`, `revoked`, `lapsed` (its period ended without a revocation) and `unknown`. A law that is both amended and partly revoked is `partly_revoked` and carries both lists. The validator rejects a status that contradicts its dates or links, and warns when a rate runs past the last day of every instrument it cites.

## Check

From the repository root:

```bash
npm run validate
npm test
npm run typecheck
```

The validator reads every folder under `packs/`.
