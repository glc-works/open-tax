# Malaysia (`my`)

Starter pack for Sales Tax, Service Tax, corporate income tax, and selected non-resident withholding. It is a software reference. It is not a filing position and not a complete Malaysian tax engine.

The pack's primary authority is the Royal Malaysian Customs Department (RMCD), which administers SST. Corporate income tax and withholding are administered by the Inland Revenue Board of Malaysia (LHDN / IRBM) and are cited to LHDN sources.

Reviewed against the cited RMCD gazette orders, MySST pages, DCP 2/2025, and LHDN pages on 13 November 2026. Changes checked to 30 December 2026: service-tax orders on 29 December; sales-tax orders, low value goods, digital services, small-company tax, capital gains tax and withholding on 30 December.

## What is encoded

| Local rule | Semantic key | What the numbers are |
| --- | --- | --- |
| Service tax, general rate: 6% (1 Sep 2018–29 Feb 2024), 8% (from 1 Mar 2024) | `standard` | 6% is cited to P.U.(A) 213/2018. 8% is cited to P.U.(A) 64/2024 and restated by P.U.(A) 173/2025. |
| Service tax, First Schedule 6% from 1 Mar 2024 (F&B, telecoms, parking, logistics), widened on 1 Jul 2025, with rental or leasing from 1 Jan 2026 and aged person care from 1 Jan 2027 | `reduced` | Cited to P.U.(A) 64/2024, 173/2025, 125/2026 and 429/2026. The 125/2026 text was read through secondary summaries. |
| Aged person care in a registered or licensed centre, exempt up to RM8,000 a month or RM267 a day, from 1 Jan 2027 | `exempt` (`my-service-tax-aged-care-exempt`) | P.U.(A) 430/2026. The order does not say how a value above the limit is taxed. |
| Service tax on credit and charge cards, RM25 per card per year from 1 Sep 2018 | `standard` (`my-service-tax-credit-card`) | Specific charge under P.U.(A) 213/2018, restated in the P.U.(A) 173/2025 Second Schedule, not a reduced ad valorem band. |
| Service tax on rental or leasing: 8% (1 Jul 2025–31 Dec 2025) | `standard` (`my-service-tax-rental-leasing`) | Closed. From 1 Jan 2026 rental or leasing is in the First Schedule at 6%. |
| Sales tax 10% (general) and 5% (First Schedule), from 1 Sep 2018 | `standard` / `reduced` | P.U.(A) 221/2018, 176/2022 and 170/2025, with the 2025 and 2026 amendments. Vessels left the 5% list on 1 Aug 2026. |
| Sales tax on low value goods sold from abroad, 10%, from 1 Jan 2024 | `standard` (`my-sales-tax-low-value-goods`) | P.U.(A) 403/2023 and 404/2023: goods sold at RM500 or less. |
| Service tax on digital services by foreign registered persons: 6% (from 1 Jan 2020), 8% (from 1 Mar 2024) | `standard` (`my-service-tax-digital`) | P.U.(A) 271/2019. The 8% step was read in secondary summaries of P.U.(A) 67/2024. |
| Corporate income tax 24% from YA 2016 | `standard` | ITA 1967 Sch 1 para 2(1) and the LHDN company-rate page. |
| MSME tiers: 19%, 18% then 17% on the first RM500,000 (YA 2016, 2017–2018, 2019), 17% on the first RM600,000 (YA 2020–2022), 15% / 17% / 24% (from YA 2023) | `reduced` | Sch 1 paras 2A–2C and the LHDN company-rate page. |
| Capital gains tax on unlisted shares from 1 Mar 2024: 10% of the gain, or by choice 2% of the gross price for shares acquired before 2024 | `standard` / `reduced` (tax id `cgt`) | LHDN guideline of 21 September 2026. |
| WHT: s 109 interest 15% and royalty 10%; s 109B (s 4A) 10%; s 109A entertainer 15%; s 109F (s 4(f)) 10%; s 107A contract payments 10% plus 3% | `withholding` | LHDN WHT page. In force by 1 Jan 2020 (YA 2020 notes), s 109B by 23 Jan 2014, s 109F by 1 Jan 2009 (Public Ruling 1/2010, which also says the tax is final). |
| WHT on REIT distributions, s 109D: 24% to a non-resident company from YA 2016; 10% to holders other than companies for YA 2020–2025 | `final` | LHDN Practice Note 2/2026. The 10% stopped from YA 2026. |

An `in_force_by` start is the earliest dated official reading, not the start of the rate. A lookup before it returns nothing, which does not mean that no tax was due.

The `instruments` list gives the status of the sales-tax and service-tax orders. The Sales Tax Act, the Service Tax Act and the Income Tax Act are not in it.

Sales tax and service tax are two tax ids. `input_credit` is `not_creditable` on SST treatments: SST is not a credit-invoice VAT.

## What is not encoded

- The First Schedule lists of the sales-tax rate orders, and the amendments of 2018 and 2019 to the first one.
- Sales-tax exemptions under s 35 (P.U.(A) 171/2025, amended by 200/2025 and 276/2026) and the specific Second Schedule rates for petroleum goods.
- Service-tax exemptions under P.U.(A) 380/2018 other than item 11 on aged person care.
- Services that are not prescribed as taxable services (out of scope). The category is described in the research as structure only; it is not encoded as a treatment.
- Withholding under s 109DA (retail money market funds, 24%), s 109E (takaful funds, 25% and 8%) and s 109G (early withdrawal from a deferred annuity or private retirement scheme, 8%), all in the LHDN table.
- The 15% Domestic Top-up Tax and Multinational Top-up Tax for groups with revenue of EUR 750 million or more, for financial years from 1 January 2025 ([LHDN](https://www.hasil.gov.my/en/antarabangsa/global-minimum-tax-gmt/)).
- Capital gains tax on assets other than unlisted shares, and its exemptions.
- Treaty (DTA) withholding rates.
- MSME tiers before YA 2016.
- The MSME tiers of 14% / 16% / 24% proposed from YA 2027. Royal assent and gazettement were not confirmed on 29 December 2026.
- Imported taxable services other than digital services, in scope from 1 January 2019, as a separate treatment.

If a field is missing, the pack is silent. Do not infer zero.

## Sources used for the numbers

- [MySST | Background](https://mysst.customs.gov.my/background/)
- [P.U.(A) 64/2024 — Service Tax (Rate of Tax) (Amendment) Order 2024](https://mysst.customs.gov.my/wp-content/uploads/2025/03/PERINTAH-CUKAI-PERKHIDMATAN-KADAR-CUKAI-PINDAAN-2024.pdf)
- [P.U.(A) 173/2025 — Service Tax (Rate of Tax) (Amendment) Order 2025](https://mysst.customs.gov.my/wp-content/uploads/2025/11/Perintah-CP-Kadar-CukaiPindaan-2025.pdf)
- [MySST | orders](https://mysst.customs.gov.my/sst-orders/), which links the orders named above except P.U.(A) 125/2026 and 67/2024. Those two were read only in secondary summaries: [KPMG](https://kpmg.com/my/en/insights/2026/03/6-percent-service-tax-rate-for-rental-or-leasing-services.html) for 125/2026, and [CCS](https://ccs-co.com/post/service-tax-rate-of-digital-services-tax-amendment-order-2024/) and [KPMG](https://assets.kpmg.com/content/dam/kpmg/my/pdf/service-tax-amendment-orders.pdf) for 67/2024. The 2026 PDFs open on a separate file host linked from the orders page.
- [P.U.(A) 221/2018 — Sales Tax (Rates of Tax) Order 2018](https://mysst.customs.gov.my/wp-content/uploads/2025/03/Sales-Tax-Rates-Of-Tax-Order-2018.pdf)
- [P.U.(A) 176/2022 — Sales Tax (Rates of Tax) Order 2022](https://mysst.customs.gov.my/wp-content/uploads/2025/03/Sales-Tax-Rates-Of-Tax-Order-2022_PUA176.pdf)
- [P.U.(A) 170/2025 — Sales Tax (Rate of Sales Tax) Order 2025](https://mysst.customs.gov.my/wp-content/uploads/2025/07/1-PUA-170_2025.pdf)
- [Dasar Cukai Perkhidmatan Bil. 2/2025 (Pindaan No. 4) — Sewaan atau Pajakan](https://mysst.customs.gov.my/wp-content/uploads/2026/04/DCP-2-2025-Sewaan-atau-Pajakan-Pindaan-No.4.pdf)
- [Income Tax Act 1967 (LHDN online version as at 1 January 2026)](https://www.hasil.gov.my/wp-content/uploads/Income-Tax-Act-1967-online-version-as-at-1-January-2026.pdf)
- [LHDN | Tax Rate of Company](https://www.hasil.gov.my/en/syarikat/kadar-cukai-syarikat/)
- [LHDN Practice Note 2/2026](https://www.hasil.gov.my/wp-content/uploads/practice-note-no2-2026-tax-treatment-for-unit-holders-of-reit-ptf-for-ya-2026-and-subsequent-years-of-assessement.pdf)
- [LHDN Public Ruling 1/2010](https://www.hasil.gov.my/wp-content/uploads/KU1_2010.pdf) (s 109F)
- [LHDN | Withholding Tax](https://www.hasil.gov.my/en/perundangan/cukai-pegangan/)

## History

Diffs in `diffs/` record the 1 June 2022 sales-tax rate order, the 1 January 2024 charge on low value goods, the 1 March 2024 service-tax increase and retained 6% band, the 1 July 2025 SST orders, the 1 August 2026 removal of vessels from the 5% list, the 1 January 2026 move of rental or leasing to 6%, and the 1 January 2027 move of aged person care to 6%, with its exemption. Old rate versions stay in `regime.json` and point at their successor.
