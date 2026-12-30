import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { listPacks, listTreatments, loadPack } from "../src/index.js";

const changelog = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../../../CHANGELOG.md"),
  "utf8",
);
const { version } = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf8"),
) as { version: string };

// The counts belong to 0.2.0. Later versions keep that section as history.
test("the 0.2.0 notes state the real size of the data", { skip: version !== "0.2.0" }, () => {
  const regimes = listPacks().map((pack) => loadPack(pack.id));
  const treatments = regimes.flatMap((regime) => regime.taxes.flatMap((tax) => tax.treatments));
  const versions = treatments.reduce((sum, treatment) => sum + treatment.rates.length, 0);
  const several = treatments.filter((treatment) => treatment.rates.length > 1).length;
  assert.ok(
    changelog.includes(
      `${treatments.length} treatments with ${versions} dated rate versions, each with citations. ${several} treatments have more than one version`,
    ),
  );
  const count = (id: string) => listTreatments(loadPack(id)).length;
  assert.ok(changelog.includes(`Indonesia: ${count("id")} treatments`));
  assert.ok(
    changelog.includes(
      `Singapore ${count("sg")}, Malaysia ${count("my")}, China ${count("cn")} and India ${count("in")} treatments`,
    ),
  );
});
