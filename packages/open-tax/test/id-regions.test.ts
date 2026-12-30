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
  assert.equal(regions.length, 119);
  // Kota Binjai prints 20% for massage and fitness, above the 10% limit of UU 1/2022. Its note says so.
  const above = new Set(["id-1275 daerah-pbjt-entertainment-massage-reflexology-fitness-centre"]);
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
          if (ceiling !== undefined && !above.has(`${regime.pack_id} ${item.id}`)) assert.ok(Number(value) <= Number(ceiling), where);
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
    // Kota Serang and Kota Tasikmalaya print only a maximum for land and buildings, which their READMEs say.
    const expected = ["daerah-pbjt-food", "daerah-bphtb", ...(["id-3673", "id-3278"].includes(regime.pack_id) ? [] : ["daerah-pbb-p2"])];
    for (const id of expected) assert.ok(ids.some((item) => item.startsWith(id)), `${regime.pack_id} ${id}`);
  }
});

test("an amended regional rate keeps the earlier one", () => {
  const rate = (pack: string, date: string, treatmentId: string) =>
    resolveTaxAtDate(loadPack(pack), { date, treatmentId })[0]?.rate.value;
  assert.equal(rate("id-81", "2026-07-13", "daerah-bbnkb"), "0.12");
  assert.equal(rate("id-81", "2026-07-14", "daerah-bbnkb"), "0.07");
  assert.equal(rate("id-17", "2026-03-31", "daerah-pkb"), "0.012");
  assert.equal(rate("id-17", "2026-04-01", "daerah-pkb"), "0.01");
  assert.equal(rate("id-63", "2024-12-31", "daerah-pkb"), "0.015");
  assert.equal(rate("id-53", "2026-05-03", "daerah-fuel"), "0.10");
  assert.equal(rate("id-53", "2026-05-04", "daerah-fuel"), "0.05");
  assert.equal(rate("id-3402", "2025-07-30", "daerah-mblb"), "0.20");
  assert.equal(rate("id-3402", "2025-07-31", "daerah-mblb"), "0.16");
  // Kabupaten Gowa replaced its fixed nightlife rate by a range, so the later date has no rate.
  assert.equal(rate("id-7306", "2025-09-17", "daerah-pbjt-nightlife"), "0.40");
  assert.equal(rate("id-7306", "2025-09-18", "daerah-pbjt-nightlife"), undefined);
});

test("a Perda that gives only a highest rate has no row for it", () => {
  const ids = (pack: string) => listTreatments(loadPack(pack), { date: "2026-12-30" })
    .filter((row) => row.rate).map((row) => row.treatmentId);
  assert.ok(!ids("id-3278").some((id) => id.startsWith("daerah-pbb-p2")));
  assert.ok(!ids("id-3214").some((id) => id.startsWith("daerah-pbjt-nightlife")));
  assert.ok(!ids("id-7306").some((id) => id.startsWith("daerah-pbjt-nightlife")));
});

test("the code lists have the documented size and well-formed codes", () => {
  const size = new Map(loadDictionaries("id").map((item) => [item.dictionary_id, item.entries]));
  const expected: Array<[string, number, RegExp]> = [
    ["id-kode-objek-pajak", 289, /^\d{2}-\d{3}-\d{2}$/],
    ["id-kode-transaksi-faktur", 10, /^\d{2}$/],
    ["id-hs-pph22-import", 1912, /^\d{8}$/],
    ["id-hs-pph22-export-minerals", 70, /^\d{4,8}$/],
    ["id-hs-ppnbm-goods", 41, /^\d{4,8}$/],
    ["id-hs-ppnbm-vehicles", 264, /^\d{4,8}$/],
    ["id-hs-ppn-basic-goods", 156, /^\d{4,8}$/],
    ["id-hs-ppn-feed-ingredients", 26, /^\d{4,8}$/],
    ["id-hs-ppn-defence-goods", 57, /^\d{4,8}$/],
    ["id-hs-import-duty", 11717, /^\d{8}$/],
    ["id-hs-headings", 1273, /^\d{4}$/],
    ["id-satuan-faktur", 39, /^UM\.\d{4}$/],
  ];
  for (const [id, count, pattern] of expected) {
    const entries = size.get(id);
    assert.equal(entries?.length, count, id);
    for (const entry of entries ?? []) assert.match(entry.code, pattern, id);
  }
});
