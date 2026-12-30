import assert from "node:assert/strict";
import { test } from "node:test";
import { listPacks, listTreatments, loadDictionaries, loadPack, resolveTaxAtDate } from "../src/index.js";
import type { Treatment } from "../src/types.js";

const national = new Map<string, Treatment>(
  loadPack("id").taxes.filter((tax) => tax.id === "pajak-daerah")
    .flatMap((tax) => tax.treatments.map((item) => [item.id, item] as const)),
);
/** The national treatment that a regional one refines: the longest id that it starts with. */
function parent(id: string): Treatment | undefined {
  return [...national.values()]
    .filter((item) => id === item.id || id.startsWith(`${item.id}-`))
    .sort((a, b) => b.id.length - a.id.length)[0];
}
const regions = listPacks().filter((pack) => pack.id.startsWith("id-")).map((pack) => loadPack(pack.id));

test("every regional treatment refines a national one and keeps its limits", () => {
  assert.equal(regions.length, 83);
  // DKI Jakarta has no autonomous cities, so UU 1/2022 lets it go higher on vehicles. So do provinces with progressive rates.
  const higher = new Set(["daerah-pkb", "daerah-bbnkb"]);
  for (const regime of regions) {
    for (const item of regime.taxes.flatMap((tax) => tax.treatments)) {
      const base = parent(item.id);
      assert.ok(base, `${regime.pack_id} ${item.id}`);
      const limit = (id: string) => base.parameters?.find((parameter) => parameter.id === id)?.value;
      const ceiling = higher.has(base.id) ? "0.20" : limit("ceiling-rate");
      for (const { rate } of item.rates) {
        for (const value of rate.brackets?.map((band) => band.rate) ?? [rate.value!]) {
          const where = `${regime.pack_id} ${item.id} ${value}`;
          if (ceiling !== undefined) assert.ok(Number(value) <= Number(ceiling), where);
          if (limit("floor-rate") !== undefined) assert.ok(Number(value) >= Number(limit("floor-rate")), where);
        }
      }
    }
  }
});

test("a restaurant in Jakarta or Surabaya charges 10%", () => {
  for (const pack of ["id-31", "id-3578"]) {
    const [row] = resolveTaxAtDate(loadPack(pack), { date: "2026-12-30", treatmentId: "daerah-pbjt-food" });
    assert.equal(row?.rate.value, "0.10", pack);
    assert.ok(row?.parameters?.some((item) => item.id === "turnover-limit"), pack);
  }
});

test("every city states its restaurant tax, land tax and transfer duty", () => {
  for (const regime of regions.filter((item) => /^id-\d{4}$/.test(item.pack_id))) {
    const ids = listTreatments(regime, { date: "2026-12-30" }).map((row) => row.treatmentId);
    // Serang prints only a maximum for land and buildings, which its README says.
    const expected = ["daerah-pbjt-food", "daerah-bphtb", ...(regime.pack_id === "id-3673" ? [] : ["daerah-pbb-p2"])];
    for (const id of expected) assert.ok(ids.some((item) => item.startsWith(id)), `${regime.pack_id} ${id}`);
  }
});

test("the code lists have the documented size and well-formed codes", () => {
  const size = new Map(loadDictionaries("id").map((item) => [item.dictionary_id, item.entries]));
  const expected: Array<[string, number, RegExp]> = [
    ["id-kode-objek-pajak", 288, /^\d{2}-\d{3}-\d{2}$/],
    ["id-kode-transaksi-faktur", 10, /^\d{2}$/],
    ["id-hs-pph22-import", 1912, /^\d{8}$/],
    ["id-hs-pph22-export-minerals", 70, /^\d{4,8}$/],
    ["id-hs-ppnbm-goods", 41, /^\d{4,8}$/],
    ["id-hs-ppnbm-vehicles", 264, /^\d{4,8}$/],
    ["id-hs-ppn-basic-goods", 156, /^\d{4,8}$/],
    ["id-hs-ppn-feed-ingredients", 26, /^\d{4,8}$/],
    ["id-hs-ppn-defence-goods", 57, /^\d{4,8}$/],
  ];
  for (const [id, count, pattern] of expected) {
    const entries = size.get(id);
    assert.equal(entries?.length, count, id);
    for (const entry of entries ?? []) assert.match(entry.code, pattern, id);
  }
});
