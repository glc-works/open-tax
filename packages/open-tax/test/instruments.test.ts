import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveTaxAtDate, validatePack } from "../src/index.js";
import type { Instrument, Regime } from "../src/types.js";
import { exampleRegime } from "./fixtures.js";

const base: Instrument = {
  id: "act-1",
  instrument: "Act 1",
  title: "Example act",
  status: "in_force",
  status_as_of: "2026-01-01",
  in_force_from: "2020-01-01",
  source_url: "https://example.org/act-1",
  verification: { status: "verified" },
};

function check(instruments: Instrument[], citedId = "act-1") {
  const regime = exampleRegime();
  regime.instruments = instruments;
  for (const version of regime.taxes[0]!.treatments[0]!.rates) {
    version.legal_citations[0]!.instrument_id = citedId;
  }
  return validatePack(regime);
}

test("each status validates with the fields it needs", () => {
  const cases: Array<Partial<Instrument>> = [
    {},
    { in_force_to: "2026-12-31" },
    { status: "amended", amended_by: [{ instrument: "Act 2" }] },
    { status: "partly_revoked", revoked_by: [{ instrument: "Act 2", scope: "part" }] },
    { status: "revoked", in_force_to: "2025-06-30", revoked_by: [{ instrument: "Act 2", scope: "whole" }] },
    { status: "lapsed", in_force_to: "2025-12-31" },
    { status: "unknown" },
  ];
  for (const change of cases) {
    const result = check([{ ...base, ...change }]);
    assert.equal(result.valid, true, JSON.stringify([change, result.issues]));
  }
});

test("a status that contradicts its own fields fails", () => {
  const cases: Array<Partial<Instrument>> = [
    { status: "amended" },
    { status: "partly_revoked" },
    { status: "revoked" },
    { status: "revoked", in_force_to: "2025-06-30" },
    { status: "lapsed" },
    { in_force_to: "2025-12-31" },
    { amended_by: [{ instrument: "Act 2" }] },
    { revoked_by: [{ instrument: "Act 2", scope: "whole" }] },
    { status: "amended", amended_by: [{ instrument: "Act 2", instrument_id: "act-2" }] },
    { status: "amended", amended_by: [{ instrument: "Act 1", instrument_id: "act-1" }] },
    { in_force_from: "2027-01-01", in_force_to: "2026-12-31" },
    { source_url: undefined },
  ];
  for (const change of cases) {
    const instrument = JSON.parse(JSON.stringify({ ...base, ...change })) as Instrument;
    assert.equal(check([instrument]).valid, false, JSON.stringify(change));
  }
  assert.equal(check([base, base]).valid, false);
  assert.equal(check([base], "act-9").valid, false);
});

test("an open rate that rests only on a revoked instrument is flagged", () => {
  const revoked: Instrument = {
    ...base,
    status: "revoked",
    in_force_to: "2025-06-30",
    revoked_by: [{ instrument: "Act 2", scope: "whole" }],
  };
  const flagged = check([revoked]).issues.filter((item) => item.message.includes("runs past"));
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0]?.level, "warning");
});

const id = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../packs/id/regime.json"), "utf8"),
) as Regime;
const status = (key: string) => id.instruments?.find((item) => item.id === key);

test("the Indonesia pack states what replaced each revoked regulation", () => {
  assert.equal(status("pmk-68-03-2022")?.status, "revoked");
  assert.equal(status("pmk-68-03-2022")?.in_force_to, "2024-12-31");
  assert.equal(status("pmk-68-03-2022")?.revoked_by?.[0]?.instrument_id, "pmk-81-2024");
  assert.equal(status("pp-30-2020")?.revoked_by?.[0]?.instrument_id, "pp-55-2022");
  assert.equal(status("pp-55-2022")?.amended_by?.[0]?.instrument_id, "pp-20-2026");
  assert.equal(status("pmk-10-2025")?.status, "lapsed");
  assert.equal(status("pmk-105-2025")?.in_force_to, "2026-12-31");
});

test("a resolved Indonesian rate leads to the status of its regulation", () => {
  const [rate] = resolveTaxAtDate(id, { treatmentId: "ppn-crypto-registered", date: "2023-01-01" });
  const cited = rate?.legalCitations.map((citation) => citation.instrument_id);
  assert.ok(cited?.includes("pmk-68-03-2022"));
});

test("no Indonesian rate outlives the regulations it cites", () => {
  const stale = validatePack(id).issues.filter((item) => item.message.includes("runs past"));
  assert.deepEqual(stale, []);
});
