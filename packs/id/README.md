# Indonesia (`id`)

National pack for PPN, PPnBM, PPh, import duty, stamp duty and the ceilings of regional taxes. The actual rates of 35 provinces and 84 cities and regencies are in [packs of their own](#regional-packs). It is a software reference. It is not a filing position and not a complete Indonesian tax engine.

Reviewed against the cited instruments between 2026-11-13 and 2026-12-30. Each row carries its own date in `reviewed_on`. Coverage remains partial as itemised below.

## What is encoded

| Local rule | Semantic key | What the numbers are |
| --- | --- | --- |
| PPN 10% through 2022-03-31, 11% from 2022-04-01, then 12% × DPP Nilai Lain 11/12 from 2025-01-01 | `standard` | Cited rates. The 11/12 path is not `reduced`. |
| Ekspor, tarif 0% | `zero` | Input VAT stays creditable. Not `exempt`. |
| PPN dibebaskan | `exempt` | Category only. Input VAT is not creditable (Pasal 16B ayat (3)). PP 49/2022 holds the lists. |
| PPN tidak dipungut | `not_collected` | Category only. The tax is still due. Input VAT can be credited (Pasal 16B ayat (2)). PP 49/2022 holds the lists. |
| Pasal 4A | `out_of_scope` | The groups in the UU HPP text of Pasal 4A. Later amendments are not certified. |
| Pemanfaatan BKP tidak berwujud / JKP dari luar Daerah Pabean | `reverse_charge` | Same rate path as standard. The recipient accounts for it. |
| BKP mewah yang dikenai PPnBM, from 2025-01-01 | `luxury` | 12% on the full base. Final consumers use 11/12 only during January 2025. |
| PPh 21 TER bulanan, pegawai tetap and pensioner, except the last period | `withholding` | Categories A/B/C and the effective date. Complete A/B/C percentage tables; one rate applies to the whole monthly gross amount. |
| PPh 21 TER bulanan, monthly-paid pegawai tidak tetap, including December | `withholding` | Same A/B/C tables. Not the daily bands and not the December Pasal 17 switch. |
| PPh 21 TER harian | `withholding` | Non-monthly non-permanent employees. 0% up to Rp450,000; 0.5% above that up to Rp2,500,000. Above that band, a separate PMK 168 treatment applies Pasal 17 to 50% of gross. |
| PPh 21 Pasal 17 | `withholding` | Layer schedules for tax year 2021 and from tax year 2022 in `pph21-annual`. `pph21-last-period` applies them in the last period of permanent employees and pensioners. |
| PPh 22 | `withholding` / `final` | 28 PMK 51/2025 base-rate classes, including separate fuel/gas finality, plus crypto, gold sales, marketplace collection, phone credit and very luxurious goods. |
| PPh 23 | `withholding` | Ordinary 15%/2%, the doubled rates for a recipient without NPWP, 6% on royalties of individuals who use the net-income norm, and domestic dividends that are not taxed. The 62 services are in a dictionary. |
| PPh 4 ayat (2) | `final` | Separately scoped UMKM, property, construction, bond, treasury-bill, deposit, dividend, share, prize, cooperative, severance, retirement, honorarium, revaluation and participating-interest classes; no universal final-tax percentage. |
| PPh 15 | `final` / `withholding` | Domestic shipping, foreign shipping and airlines, domestic charter flights, foreign trade representative offices. |
| PPh Badan and Pasal 31E | `standard` / `reduced` | 22% on taxable income since tax year 2020; 19% for qualifying listed companies; conditional 50% rate reduction on the eligible Article 31E taxable-income portion. |
| PPN special bases/amounts, PMK 11/53 | `standard` | 43 separately scoped formulas, plus gold, crypto services and foreign digital purchases, collected by the seller (PMSE) or by the card or wallet issuer (SPP-TDLN). |
| Government-borne tax (DTP) | see each row | Housing PPN, electric-vehicle PPN, air-ticket PPN in the two 2026 holiday windows, PPnBM on hybrids in 2025, and PPh 21 for listed industries and the graduate internship programme. Each has its end date. |
| PPnBM | `luxury` on tax ID `ppnbm` | Seven PP 61 non-vehicle groups and 40 vehicle classes: passenger, bus, double cabin, electric, hybrid and the low-carbon programme, flexy engines included. Homes count as luxury from IDR 30 billion. Classification remains conditional. |
| PPh 26 | `withholding` | General statutory 20% plus separately scoped bond interest, branch profit, unlisted and conduit shares, and insurance premiums; treaty rates remain external. |
| Bea Masuk | `standard` / `zero` | The general import duty of every line of the tariff book BTKI 2022: 11,702 lines, 22 rates and amounts from 0% to 150%. The line-by-line list is `dictionaries/hs-import-duty.json`. |
| Bea Meterai | `standard` / `out_of_scope` / `exempt` | IDR 10,000 per document from 2021-01-01, the documents of Pasal 7 that are outside the tax, and the exemptions of PP 3/2022 with their value limits. |
| Pajak daerah | `standard` / `out_of_scope` | 23 regional tax rows under UU 1/2022, and two rows for vehicles based on renewable energy. The law sets ceilings, so most rows state the limit and **no rate**. |

The PTKP amounts are parameters of `pph21-last-period`, and the IDR 4.8 billion PKP threshold is a parameter of `ppn-standard`.

## What is not encoded

Central taxes and duties that the pack does not cover at all:

- Excise (cukai)
- Import duty other than the general rate: preferential rates under trade agreements, anti-dumping, safeguard and
  other additional duties, exemptions, and the rates for consignments and passengers. Export duty
- Carbon tax (UU 7/2021)
- Central land and building tax on plantation, forestry and mining land (PBB-P5L). Its payment codes are in the dictionary, its rates are not
- Global minimum tax (PMK 136/2024)

PPN, PPnBM and regional taxes:

- The goods and services that PP 49/2022 exempts or leaves uncollected, item by item, such as medical services and education. Basic goods, feed ingredients and defence goods have HS lists
- Whether the government has switched on the higher PPnBM rates that PP 74/2021 ties to electric-vehicle investment. The rates encoded are those that apply before that decision
- PPN borne by the government on garments donated for the Sumatra disaster, tax periods December 2025 to February 2026 (PMK 5/2026)
- The 2025 air-ticket rounds, which covered part of the PPN (PMK 18/2025, PMK 36/2025, PMK 71/2025)
- PPN rates before PMK 11/2025 for the special bases and specific amounts, and standard PPN before 2021
- The rates of the regions without a pack of their own: 3 provinces and more than 420 cities and regencies

Income tax:

- Tax-treaty withholding tables
- PPh 21 withholding methods before 1 January 2024. Only the Article 17 layers go further back, to 2021
- PPh 26 on bond interest before 2 August 2021, and any PPh 26 before 2009
- The 0% final tax on share grants and restructuring in the Danantara group, 19 October 2026 to 31 December 2029 (PP 41/2026). Only secondary sources were read
- Benefits in kind (PMK 66/2023), monthly PPh 25 instalments, and the incentives for the new capital IKN (PMK 28/2024)
- PPh 22 history before PMK 51/2025. For gold and crypto the history is encoded
- Income tax on crypto miners between August and December 2025
- Venture-capital share sales, and PP 23/2018 for UMKM
- A KBLI-to-tax map. The only KBLI list is the closed annex of the PPh 21 DTP incentive

UU 6/2026 on the Indonesian international financial centre (PFII) brings its own tax incentives. They are not encoded either; see "What to check next".

If a field is missing, the pack is silent. Do not infer zero.

## Code lists

| File in `dictionaries/` | Codes | Source |
| --- | --- | --- |
| `kap-kjs.json` | 203 payment codes (KAP-KJS), plus six retired ones marked as deprecated | PER-8/PJ/2026 |
| `kode-objek-pajak.json` | 289 tax object codes for withholding slips | PER-11/PJ/2025 and PER-12/PJ/2026 |
| `kode-transaksi-faktur.json` | 10 transaction codes of the tax invoice | PER-11/PJ/2025 |
| `satuan-faktur.json` | 39 unit codes of e-Faktur, marked `unverified` | Help pages and tax news; the tax office's own list did not open |
| `hs-import-duty.json` | 11,702 tariff lines with their general import duty and dates | PMK 26/PMK.010/2022, changed by PMK 62/2025, PMK 50/2026 and PMK 68/2026 |
| `hs-headings.json` | The 1,273 headings above those lines | the same |
| `hs-pph22-import.json` | 1,912 HS codes with their own PPh 22 import rate | PMK 51/2025 |
| `hs-pph22-export-minerals.json` | 70 HS codes, PPh 22 on exports | PMK 51/2025 |
| `hs-ppnbm-goods.json`, `hs-ppnbm-vehicles.json` | 41 and 264 HS codes | PMK 15/PMK.03/2023, PMK 42/PMK.010/2022 |
| `hs-ppn-basic-goods.json`, `hs-ppn-feed-ingredients.json`, `hs-ppn-defence-goods.json` | 156, 26 and 57 HS codes exempt from PPN | PP 49/2022, PMK 142/PMK.010/2017, PMK 157/2023 with PMK 45/2025 |
| `pph23-services.json` | The 62 services of PPh 23 | PMK 141/PMK.03/2015 |
| `ptkp-status.json` | The 12 PTKP statuses and their TER category | PMK 101/PMK.010/2016, PP 58/2023 |
| `kbli-pph21-dtp.json` | The 133 KBLI codes of the PPh 21 incentive, tourism from October 2025 and the rest from January 2025 | see the file |
| `kbli-tax-hints.sample.json` | An empty, labelled structure | |

Missing: the goods and services codes and the facility codes (TD) of e-Faktur, which could only
partly be confirmed, and withdrawn tax object codes. The goods codes appear to be the heading of the
tariff book followed by 00; `correlates_to` in `hs-headings.json` marks where that was confirmed.

To find the import duty of a good, take its line in `hs-import-duty.json` for the import date, then the
rate of the treatment that the line names:

```ts
import { loadDictionaries, loadPack, resolveTaxAtDate } from "open-tax";

const date = "2026-12-30";
const lines = loadDictionaries("id").find((list) => list.dictionary_id === "id-hs-import-duty")!.entries;
const line = lines.find(
  (item) =>
    item.code === "39011012" && // 8 digits, no dots
    item.effective_from! <= date &&
    (!item.effective_to || date <= item.effective_to), // the last day is included
);
const { tax_id: taxId, treatment_id: treatmentId } = line!.maps_to!;
resolveTaxAtDate(loadPack("id"), { date, taxId, treatmentId })[0]!.rate; // 0%; 10% before 2026-10-09, and from 2027-04-09 unless extended
```

- An `ad_valorem` rate is a share of the customs value. A `specific` rate is an amount per kg, litre or minute.
- Nine codes have a row per period, so always filter by date. A code without a row has no answer here; that is not 0%.
- The 283 lines of chapter 98, nearly all at 0%, are only for importers that the notes to the chapter designate, such as
  shipyards and aircraft maintenance companies. `maps_to.notes` says who. Everyone else uses chapters 1 to 97.
- PPN, PPnBM and PPh 22 on import are charged on the customs value plus this duty.

All 11,552 lines of 2022 were read in
page images of the regulation and compared with the MFN rates of 2025 in the tariff schedule that the
[US Trade Representative published](https://ustr.gov/sites/default/files/files/Press/Releases/2026/02.19.26%20US-IDN%20ART%20Schedules%201%20and%202%20-%20As%20Printed%20and%20for%20Website%20sanitized.pdf)
in February 2026: 11,549 agree, and for three beer lines the regulation is followed.

A HS code rarely decides alone. A code marked `ex` covers only the goods described, and
for many vehicles the rate depends on engine size, fuel use or CO2.

## Regional packs

A pack `id-` plus the region code of the Ministry of Home Affairs holds the rates of one region:
`id-31` is DKI Jakarta, `id-32` Jawa Barat, `id-3273` Kota Bandung, `id-3578` Kota Surabaya.
Provinces levy the vehicle, fuel, heavy equipment and surface water taxes and the opsen on the
minerals tax. Cities and regencies levy PBB-P2, BPHTB and PBJT, which includes the restaurant tax
once called PB1, and smaller taxes. DKI Jakarta levies both. The cigarette tax and the opsen on vehicle
taxes are the same everywhere, so they are only in this pack. The treatment ids are those of this pack, such as `daerah-pbjt-food`, with an
addition where a region has more than one rate.

```bash
open-tax resolve id-3578 --date 2026-12-30 --treatment daerah-pbjt-food
```

More than a third of the rates were read in the copy of a legal database, not in the official file. A second reader
compared the rates of every pack with the regulation on 30 December 2026, except five rates in Maluku and Kota
Ternate that were read once. Some rates could not be read, so those packs have no row for them: swallow nests in
Kabupaten Gowa, and groundwater, minerals and swallow nests in Kota Bitung, Kabupaten Sukabumi and Kota Pangkalpinang. The README of
each pack says how it was read, and names the Perda, the amendments that were found and the limits. The
packs start from the rates in force on 30 December 2026; rates that an amendment replaced are mostly not encoded. Where a Perda gives only a
highest rate, the pack has no row and its README names that rate.

Mayors and regents can cut a tax by decree. The packs do not encode that. It matters most for nightlife and
spas: Badung cut that tax from 40% to 15% in February 2024, and the notes of that row say so.

The other cities and regencies, more than 420, have no pack yet. Nor have Maluku Utara, Papua
Pegunungan and Papua Barat Daya, because the text of their Perda could not be read.
`jurisdiction.subdivision` holds the ISO 3166-2 code for a province and the ministry's code for a
city or regency.

## Sources used for the numbers

- [UU PPN consolidation with UU HPP marks](https://pajak.go.id/sites/default/files/2021-12/SDSN%20UU%20PPN%20Indo-%20dengan%20tanda%20perubahan_UU%20HPP.pdf) (DJP PDF)
- [PMK 131/2024 PDF](https://jdih.kemenkeu.go.id/api/download/f128868e-3cf6-4596-8407-c34eeca0e7be/2024pmkeuangan131.pdf)
- [DJP on PMK 131/2024](https://www.pajak.go.id/id/artikel/pmk-1312024-tarif-ppn-sebelas-dua-belas)
- [DJP on the 10% to 11% change](https://www.pajak.go.id/id/artikel/penyesuaian-tarif-ppn-tidak-bikin-masyarakat-susah-ini-penjelasannya)
- [DJP press release on UU HPP, including Pasal 17 layers](https://www.pajak.go.id/id/siaran-pers/presiden-ri-sahkan-uu-harmonisasi-peraturan-perpajakan)
- [PP 58/2023 on the DJP regulations page](https://www.pajak.go.id/id/peraturan/tarif-pemotongan-pajak-penghasiian-pasal-21-atas-penghasilan-sehubungan-dengan-pekerjaan)
- [PMK 168/2023 explainer PDF](https://pajak.go.id/sites/default/files/2024-02/PMK%20168%20Tahun%202023%20Tentang%20PPh%20Pasal%2021%20TER.pdf)
- [DJP on TER](https://www.pajak.go.id/id/artikel/yuk-taaruf-dengan-ter)
- [DJP PPh Pasal 23/26](https://www.pajak.go.id/id/pph-pasal-2326) and [Pasal 26](https://www.pajak.go.id/id/pemotongan-pajak-penghasilan-pasal-26)
- [DJP KAP/KJS list](https://www.pajak.go.id/id/kode-jenis-pajak-dan-kode-jenis-setoran)

## History

Old rate versions stay in `regime.json` and point at their successor. Records in
`diffs/` describe selected law changes. For PPN, PPnBM, stamp duty and regional
taxes there is a record for every encoded version with a known start date from
2020 on, and a test checks this. Older income-tax rules do not all have one, and import duty has none: its dates are on the lines of `hs-import-duty.json`.

## Monthly TER schedules

`pph21-ter-monthly` and `pph21-ter-monthly-tidak-tetap` retain the employment
scope rules. Select `pph21-ter-monthly-a`, `pph21-ter-monthly-b`, or
`pph21-ter-monthly-c` using PTKP status. The [official PP 58/2023 annex](https://www.pajak.go.id/sites/default/files/lampiran/Lampiran%20PP58TAHUN2023.pdf)
contains 44, 40, and 41 bands respectively, effective 1 January 2024.
`over` is exclusive and `up_to` inclusive. Apply the selected percentage to
the entire monthly gross income; these are not progressive marginal layers.
Permanent employees and pensioners switch to Pasal 17 in their last tax period:
use `pph21-last-period`.
Monthly-paid non-permanent employees continue monthly TER through December.
The library returns the schedule and does not select a gross-income band or
calculate tax.

## Corporate income tax

`corporate-standard` records the general rate of 22% on taxable income, from tax
year 2020 and confirmed by UU HPP from tax year 2022. `corporate-31e` records a
50% reduction of that rate only on the qualifying taxable-income portion for domestic corporate taxpayers whose
annual turnover does not exceed IDR 50 billion. The qualifying turnover portion
is capped at IDR 4.8 billion. The stated 11% is not a tax on turnover and does
not apply to all profits when turnover exceeds the qualifying portion.
See [UU HPP](https://pajak.go.id/id/peraturan/harmonisasi-peraturan-perpajakan)
and [DJP's Article 31E explanation](https://www.pajak.go.id/index.php/en/node/94054).
`corporate-listed` holds the lower rate for qualifying listed companies: 19%
since tax year 2020. Rates before 2020, the global minimum tax and other special
regimes are not encoded. The date-only resolver returns candidate
treatments; the caller must determine eligibility and the taxable-income
allocation.

## UMKM final turnover tax

`pph4-2-umkm` encodes the 0.5% final rate under
[PP 55/2022](https://pajak.go.id/id/peraturan/penyesuaian-pengaturan-di-bidang-pajak-penghasilan)
from 20 December 2022, followed by a linked scope version from 22 April 2026
under [PP 20/2026](https://pajak.go.id/id/peraturan/perubahan-atas-peraturan-pemerintah-nomor-55-tahun-2022-tentang-penyesuaian-pengaturan-di).
The original version ends inclusively on 21 April 2026. The rate is unchanged.
The turnover eligibility limit is IDR 4.8 billion. The annual cumulative
IDR 500 million excluded turnover portion applies to individuals only.
Article 61 retains the final regime through the tax year of an in-year ceiling
crossing; it does not impose an immediate switch on the crossing transaction.

The new ordinary entry scope covers individuals, single-person companies and
cooperatives, with additional exclusions, turnover aggregation and cooperative
time limits. Existing CV/firms, other PT and BUM Desa may retain eligibility
under Article II grandfathering. That article also provides specific relief
for tax years 2025/2026 and cooperatives. The resolver models instrument
commencement, not retrospective eligibility or an as-known-at legal state.
The notes and citations must accompany the rate; a date and turnover amount
alone cannot establish eligibility. PP 23/2018 history is not reconstructed.

For payment, `kap-kjs.json` lists 411128-420 for self-payment. Code 411128-423, once
used for withholding/collection, was withdrawn on 1 January 2025 and has meant
book royalties since 28 July 2026 (PER-8/PJ/2026). Older use is described in the
[Ministry of Finance billing explanation](https://mediakeuangan.kemenkeu.go.id/article/show/kewajiban-bendahara-memotong-pph-final-umkm).
These codes identify payment types, not tax eligibility, commencement dates or
current filing deadlines. The generic PPh 4(2) category still has no universal
rate; each encoded final-tax family has a separate scoped treatment.

## PPh 22 collection classes

[PMK 51/2025](https://www.pajak.go.id/index.php/id/peraturan/pemungutan-pajak-penghasilan-pasal-22-sehubungan-dengan-pembayaran-atas-penyerahan-1)
Pasal 15 starts the encoded classes on 1 August 2025. There are 28 scoped
treatments: seven import/auction classes, mining exports, government and
specified-body purchases, five producer/distributor industries, motor-vehicle
agents, raw materials, mining purchases, bullion purchases, eight fuel/gas
final/non-final variants, and lubricants. Import value includes the cited CIF,
duty and other customs levies; auction price is a different base.

Apply the Article 4 exceptions before choosing a rate. Government and
specified-body/bullion purchase limits require that payments are not split
from a larger transaction. The raw-material IDR 20 million exception is a
tax-period aggregate. Annex goods/HS membership must be checked against the
original annex; no unverified tariff lines are vendored. Fuel/gas collection
is final only for distributors/agents; lubricants remain non-final. These
are the rates for a payer with a tax number; the surcharge without one is not
encoded.

Outside PMK 51/2025 the pack also has crypto, gold sales, marketplace
collection, phone credit (PMK 6/2021) and very luxurious goods (PMK 92/2019).

## Other final income tax and withholding scope

The pack adds land/building rent under PP 34/2017 (2 January 2018), three
land-transfer classes under PP 34/2016 (7 September 2016), seven construction
classes under PP 9/2022 (21 February 2022), and resident/BUT bond interest
under PP 91/2021 (30 August 2021). Each treatment and policy diff cites its
statute. Collection can be withholding or self-payment. Rental includes the
related gross charges but excludes accommodation. Land-transfer exceptions
and simple-housing/public-interest qualifications must be checked first.
Construction follows payment dates even for earlier contracts; the three-year
evaluation clause is not an automatic expiry. Prior numeric histories, PPJB
special computation, and venture-capital share sales remain absent.

PPh 23 has separate rows for a recipient without NPWP, at double the rate, and
for royalties of an individual who uses the net-income norm. There the 15% is
taken on 40% of the royalty, if the payer receives proof of the norm notice
first. The rows carry notes on the bank, lease-option, dividend, profit-share,
cooperative and financial-service exclusions. The ordinary rows assume a
recipient with NPWP. The 62 services of PMK 141/2015 are in
`pph23-services.json`; the documents needed to leave costs out of the base are
not encoded.

PPh 26 separately records the PP 9/2021 non-resident bond-interest rate from
2 August 2021, after the regulation's six-month delay, with its bond-specific
base. It is distinct from PP 91/2021 resident/BUT final bond tax and the
general Article 26(1) gross-income class. Branch profit, share transfers and
insurance premiums have their own bases and their own treatments; do not apply
the gross-income percentage to them. Treaty eligibility remains unencoded.

## Specific PPN bases and non-vehicle PPnBM

The base file for PMK 11/2025 has 22 treatments: nine special DPP
paths, specified agricultural/used-vehicle regimes, selected PMK 71 services,
insurance commissions, self-building, tobacco and LPG margins. Article 22
applies the calculations to collections since 1 January 2025; promulgation
was 4 February 2025. PMK 53/2025 restates insurance/self-building from
1 August 2025; those treatments have linked versions with an inclusive
31 July end date. Gold and crypto are separate treatments, described below.
All formulas remain text; a missing decimal value is not zero. Each citation
names the one article for its row and the regulation it amends.

`input_credit` speaks about the seller. It is `not_creditable` where the
regulation bars it: farm products, used vehicles, the PMK 71/2022 services,
insurance commissions, repossessed collateral and the LPG margins. A buyer who is
a PKP may still credit the tax charged. `see_citation` means that the answer was
not read in an official text or depends on facts.

PP 61/2020 contributes seven **non-vehicle PPnBM** groups from 15 December
2020, after its 60-day delay. PPnBM has its own tax ID and is separate from
the PPN luxury base. A home is a luxury good from a selling price of
IDR 30 billion (PMK 15/2023), stored as `luxury-housing-threshold` on
`ppnbm-housing`. That regulation was promulgated on 1 March 2023 and applies from tax
period April 2022. The same line decides whether PPN is due on the full 12% base.
The HS codes of the goods are in `dictionaries/hs-ppnbm-goods.json` and `hs-ppnbm-vehicles.json`. Vehicle classes are below. The tourism-yacht exception has a four-year
recapture condition; no unverified zero-rate exemption is asserted.

Sources: [PMK 11](https://www.pajak.go.id/index.php/id/peraturan/ketentuan-nilai-lain-sebagai-dasar-pengenaan-pajak-dan-besaran-tertentu-pajak-pertambahan),
[PMK 53](https://jdih.kemenkeu.go.id/download/f5252d58-c4a6-45c3-87b7-cb3b6c3abbf9/2025pmkeuangan053.pdf),
[PP 61](https://www.pajak.go.id/id/peraturan/barang-kena-pajak-yang-tergolong-mewah-selain-kendaraan-bermotor-yang-dikenai-pajak).

## PMK 168 recipient classes and final-period reconciliation

Seven scoped treatments add the Article 17 bases for non-monthly non-permanent
employees above the daily IDR 2.5 million cutoff, Bukan Pegawai, event
participants, employed pension-program withdrawals, and irregular former-employee
payments; irregular commissioners instead use the monthly TER grid. The
Bukan Pegawai path is for resident individuals, not a company service invoice.
Its 50% base and documentary exclusions differ from participant/former-employee
whole-gross bases; catering does not receive the other-service cost exclusions.

`pph21-last-period` expresses annual/part-year Article 17 liability less earlier
withholding, using net income minus eligible PTKP, rounded down to IDR thousands.
It records separate capped job/pension costs and the subjective-liability
annualisation condition. It is not a tax on December gross and does not apply
to monthly-paid non-permanent employees. The library does not execute formulas.
All begin on 1 January 2024 under [PMK 168](https://pajak.go.id/id/peraturan/petunjuk-pelaksanaan-pemotongan-pajak-atas-penghasilan-sehubungan-dengan-pekerjaan-jasa-1).

## Additional PMK 11 base paths

The other 21 PMK 11/2025 treatments encode imported-film copy bases, telecom
distribution levels, token/voucher fees or margins, the no-fee/no-margin voucher
path, LPG retail DPP, both fertiliser price portions, member-to-KSO contributions,
creditor disposals of repossessed collateral and six KPBPB movement/classification
bases. DPP multipliers are distinguished from tax-due formulas; token face value
is not the service commission. The cinema-copy VAT is collected once per copy.

KPBPB location does not itself mean `not_collected`: origin, processing, temporary
movement deadlines, luxury status and any specific facility determine treatment.
The six base paths encode PPN only; PPnBM is determined separately. All are
subject to [PMK 11](https://www.pajak.go.id/index.php/id/peraturan/ketentuan-nilai-lain-sebagai-dasar-pengenaan-pajak-dan-besaran-tertentu-pajak-pertambahan)
Article 22's January 2025 application.

## Crypto and gold

Crypto has two regimes. From 1 May 2022 to 31 July 2025 (PMK 68/2022, then PMK
11/2025) a sale carried both PPN and final PPh 22, at double rates when the
platform was not licensed. From 1 August 2025
[PMK 50/2025](https://jdih.kemenkeu.go.id/api/download/66a7633b-9e1b-4a54-9046-5320aa96c7e1/2025pmkeuangan050.pdf) treats the asset like a security: no
PPN on the transfer, and final PPh 22 of 0.21% on a domestic platform or 1% on a
foreign one. `ppn-crypto-asset` is therefore `out_of_scope`, not `zero` and not
`exempt`. Platform fees and mining services still carry PPN.

Gold jewellery follows PMK 48/2023 from 1 May 2023: 1.1% or 1.65% PPN depending
on who buys and whether tax invoices are complete, and a separate 0.25% PPh 22
on the sale. From 1 August 2025 PMK 52/2025 also leaves out gold bars sold to
licensed bullion institutions.

## PPnBM vehicle classes

Passenger classes follow [PMK 42/2022](https://jdih.kemenkeu.go.id/download/9d340161-7cda-41d6-aec2-b4fe66a2d66b/42~PMK.010~2022Per.pdf)
from 1 April 2022, the amended-annex date: eight CO2-based classes for fewer than
ten persons including the driver, and six other vehicle classes. Buses for 10 to
15 persons, double cabins, electric vehicles, hybrids and the low-carbon
programme follow PP 73/2019 as amended by PP 74/2021, from 16 October 2021.
Flexy-engine vehicles pay 15% on 53 1/3% of the price, but only once Bio Fuel 100
is available nationwide. No statement that this has happened was found.

Check the programme rows first. They need a ministerial programme decision and
multiply the 15% rate by a reduced base, so a vehicle that misses the decision
falls back to its ordinary class. The reduced bases apply for 10 years from
16 October 2021 (PP 73/2019 Pasal 44, as amended by PP 74/2021). The CO2 rows are
one of two alternative tests;
the fuel-economy test stays in the instrument. Missing test evidence triggers the
highest rate of the group, never a favourable assumed class. The HS `Ex.`
descriptions are not a universal vehicle-code map.

## Foreign digital purchases

Three rows cover the same kind of purchase, so use one of them:

1. `ppn-pmse` when the foreign seller or platform is an appointed collector.
2. `ppn-spp-tdln` when it is not and an appointed card or wallet issuer collects
   11/111 of the price, PPN included. DJP states that
   [SPP-TDLN](https://www.pajak.go.id/sites/default/files/2026-10/SP-22_2026%20Pemerintah%20Mulai%20Terapkan%20SPP-TDLN.pdf)
   has applied since 25 September 2026 with six issuers; news reports put the first
   collection on 1 October 2026.
3. `ppn-inbound` when nobody collects and the user in Indonesia accounts for the tax.

## Marketplace collection

PMK 37/2025 lets DJP appoint marketplaces to collect 0.5% PPh 22 from domestic
sellers. It has been in force since 14 July 2025, but nobody collected until
marketplaces were appointed. A first start on 1 August 2026 was stopped and the
money returned, so `pph22-marketplace` starts on 1 October 2026. DJP states that
date and the four marketplaces in press release
[SP-23/2026](https://www.pajak.go.id/sites/default/files/2026-10/SP-23_2026%20Pemungutan%20PPh%20Pasal%2022%20melalui%20marketplace%20mulai%20dilaksanakan%201%20Oktober%202026.pdf).
The appointment decisions were not read.

## Government-borne incentives

DTP rows end when the instrument ends. After that `resolveTaxAtDate` returns
nothing for them. For homes and air tickets `ppn-standard` then applies in full, for
employees the ordinary PPh 21 rows, and for battery electric cars and buses `ppn-luxury`.

| Incentive | Ends |
| --- | --- |
| PPN on economy air tickets, Lebaran 2026 | flights to 29 March 2026 |
| PPN on electric cars and buses | 31 December 2025 |
| PPnBM on hybrids in the low-carbon programme | 31 December 2025 |
| PPN on homes | handover to 31 December 2026 |
| PPh 21 for listed industries, and for graduate interns | 31 December 2026 |
| PPN on economy air tickets, Christmas and New Year 2026-2027 | flights to 10 January 2027 |

The dates of the home rows are handover dates (BAST). The first payment must fall
in the same period: from 1 July 2025 for a handover in 2025, from 1 January 2026
for a handover in 2026. Homes first paid from January to June 2025 have their own
row. Air tickets also need the right purchase date, which is a parameter of the row.
No successor to the housing, industry or electric-vehicle rules was found on the
review date. News reports of December 2026 say a new electric-vehicle rule was
still being prepared.

## Regional taxes

UU 1/2022 sets ceilings for most regional taxes. Those rows carry the ceiling as a
parameter and leave `value` out, so software cannot mistake a limit for a rate.
Three opsen and the cigarette tax are fixed nationally and do carry a value.
Vehicle tax, transfer duty, minerals and their opsen start on 5 January 2025; the
rest on 5 January 2024. Provinces without regencies, such as DKI Jakarta, have
higher vehicle ceilings and no opsen.

Electric vehicles need care. UU 1/2022 takes vehicles based on renewable energy
out of PKB and BBNKB, and the two `-renewable` rows record that. Permendagri
11/2026, in force since 1 April 2026, speaks of an exemption or a reduction for
battery electric vehicles instead. The amount then depends on the province, so
check the governor's decision.

Spas are not in the 40-75% nightlife row. On 3 January 2025 the Constitutional
Court (19/PUU-XXII/2024) read steam baths and spas in Pasal 55 as traditional
health services. It rejected the challenge to the 40-75% band in Pasal 58, whose
text still names them. Which rate a spa pays is a question for the Perda.

## Status of laws and regulations

`instruments` lists the 107 laws and regulations the pack relies on, checked on
2026-12-29 or 2026-12-30. Citations on rates point there with `instrument_id`.

| Status | Count | Meaning |
| --- | --- | --- |
| `in_force` | 56 | No later change found |
| `amended` | 25 | In force, as changed by `amended_by` |
| `partly_revoked` | 12 | Some provisions revoked, the rest in force |
| `revoked` | 8 | Replaced as a whole. Kept because older rates cite it |
| `lapsed` | 6 | Incentives whose period ended without a revocation |

Read the status together with its date:

- `in_force_from` follows the regulation's own commencement clause. That day can
  be before the regulation was issued: PP 51/2008 was issued in July 2008 and says
  it applies from 1 January 2008. PMK 16/PMK.03/2010 does the same.
- A rate can also start before `in_force_from` when a transitional article applies
  it backwards, as PMK 11/2025 does.
- PMK 90/2025 and PMK 105/2025 are in force until 31 December 2026, PMK 77/2026
  until 10 January 2027. They need a new status in January.
- The Ministry database labels some expired or revoked regulations as in force,
  PMK 68/PMK.03/2022 among them. Where the closing article of a later regulation
  says otherwise, the pack follows the article.
- Ten entries rest on a secondary legal database or a stored copy and are marked
  `verified_starter`: UU 10/2020, PER-10/PJ/2024, PER-12/PJ/2025, PER-1/PJ/2023,
  PER-11/PJ/2025, PER-12/PJ/2026, PMK 267/PMK.010/2015, PMK 142/PMK.010/2017,
  PMK 157/2023 and PMK 45/2025.
- Explanations, press releases, court rulings and news items have no
  `instrument_id`. A few citations in diffs and dictionaries are not linked.

## What to check next

- Early January 2027: successors to the DTP incentives, and any PMK that raises PTKP.
- UU 6/2026 (PFII): final tax of 0% for financial experts and lower corporate tax,
  to take effect by February 2027 at the latest according to secondary sources.
- PP 41/2026 (Danantara) in the official text.
- The 2027 Permendagri with the vehicle tax base, and further SPP-TDLN issuers.
- UMKM: some individuals and single-person companies leave the 0.5% rate on 1 January 2027.
- Regional rates: the regions without a pack, such as Kabupaten Karawang and Kabupaten Malang, whose
  amendments could not be read; Kota Pontianak, whose amendment was read only as an abstract; and the
  amendments that Kabupaten Serang, Pasuruan, Jember and Banyuwangi were preparing.
- The rest of the annex of PER-12/PJ/2026: only its new tax object codes were compared.
- Whether the 0% import duty is extended: on LPG (ends 27 January 2027) and on six plastics (ends 8 April 2027).
  The government announced it on 10 December 2026; no regulation was found.
- Early 2027: the planned government regulation on a 1.5% final tax on authors'
  royalties (payment code 411128-423, tax object code 28-103-01), according to news reports. Until then PPh 23 applies:
  `pph23-15` or `pph23-royalty-nppn`.
- Treaty tables, one treaty at a time.
