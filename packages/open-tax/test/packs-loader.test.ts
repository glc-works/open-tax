import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  getSchemas,
  listPacks,
  loadDictionaries,
  loadPack,
  loadPolicyDiffs,
  parsePack,
} from "../src/index.js";

const packsDir = join(dirname(fileURLToPath(import.meta.url)), "../../../packs");

test("listPacks names every pack of the repository except the template", () => {
  const folders = readdirSync(packsDir).filter((name) => !name.startsWith("_")).sort();
  assert.deepEqual(listPacks().map((pack) => pack.id), folders);
  assert.equal(listPacks().find((pack) => pack.id === "sg")?.name, "Singapore");
});

test("loadPack reads a fresh regime and rejects an unknown id", () => {
  const regime = loadPack("id");
  assert.equal(regime.pack_id, "id");
  regime.taxes.length = 0;
  assert.ok(loadPack("id").taxes.length > 0);
  for (const wrong of ["xy", "_template", "../packs/id", "ID"]) {
    assert.throws(() => loadPack(wrong), /Unknown pack .*Packs in this version: .*id/);
  }
  assert.throws(() => (loadPack as () => unknown)(), /Expected a pack id/);
});

test("diffs and dictionaries load by pack id", () => {
  const diffs = loadPolicyDiffs("sg");
  assert.ok(diffs.length > 0 && diffs.every((diff) => diff.jurisdiction === "SG"));
  assert.ok(loadDictionaries("sg").some((item) => item.dictionary_id === "sg-gst-f5-boxes"));
});

test("parsePack returns a valid regime and throws the errors of a bad one", () => {
  assert.equal(parsePack(loadPack("sg")).pack_id, "sg");
  assert.throws(() => parsePack({ schema_version: "1.1.0" }), /\/taxes: Required property "taxes" is missing/);
});

test("getSchemas returns copies", () => {
  (getSchemas().regime as { title: string }).title = "changed";
  assert.notEqual((getSchemas().regime as { title: string }).title, "changed");
});

test("the definitions that the three schemas share are the same", () => {
  const { regime, policyDiff, dictionaryEntry } = getSchemas() as Record<
    "regime" | "policyDiff" | "dictionaryEntry",
    { $defs: Record<string, { enum?: string[]; properties?: object; required?: string[] }> }
  >;
  for (const other of [policyDiff, dictionaryEntry]) {
    assert.deepEqual(other.$defs.semanticCode, regime.$defs.semanticCode);
    assert.deepEqual(other.$defs.verification, regime.$defs.verification);
    assert.deepEqual(
      Object.keys(other.$defs.citation?.properties ?? {}).sort(),
      Object.keys(regime.$defs.citation?.properties ?? {}).sort(),
    );
    assert.deepEqual(other.$defs.citation?.required, regime.$defs.citation?.required);
  }
});
