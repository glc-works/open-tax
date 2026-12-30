# Singapore (`sg`)

Starter pack for GST, corporate income tax, and non-resident withholding. It is a software reference. It is not a filing position and not a complete Singapore tax engine.

First reviewed against the cited IRAS, AGC (Singapore Statutes Online), and MOF pages on 13 November 2026. Changes checked to 30 December 2026: the GST return boxes on 29 December; the exemption schemes, exempt supplies, overseas vendor registration and withholding on 30 December.

## What is encoded

| Local rule | Semantic key | What the numbers are |
| --- | --- | --- |
| Standard-rated GST: 3% (1 Apr 1994–31 Dec 2002), 4% (2003), 5% (1 Jan 2004–30 Jun 2007), 7% (1 Jul 2007–31 Dec 2022), 8% (2023), 9% (from 1 Jan 2024) | `standard` | Cited rates. The 3% step is `verified_starter` (IRAS historical table only; s 16 as printed starts at 4%). Later steps are cited to GST Act s 16 and the IRAS rate page. |
| Zero-rated GST (exports and international services, s 21) | `zero` | Rate 0 from GST commencement. Input tax stays creditable. |
| Exempt supplies (Fourth Schedule: financial services, residential property, investment precious metals from 1 Oct 2012; digital payment tokens from 1 Jan 2020) | `exempt` | Category only. Input tax is `see_citation`: blocked unless the De Minimis Rule or Regulation 33 applies. |
| Out-of-scope (third-country sales, TOGC, private transactions, supplies outside Singapore) | `out_of_scope` | Category only. Not a supply. |
| Reverse charge on imported B2B services (from 1 Jan 2020) and low-value goods (from 1 Jan 2023), for GST-registered persons not entitled to full input tax credit | `reverse_charge` | Tracks the prevailing standard rate: 7% then 8% then 9%. |
| Overseas Vendor Registration: B2C digital services, sold directly or through a marketplace (from 1 Jan 2020), then also B2C remote non-digital services and imported low-value goods (from 1 Jan 2023) | `standard` (`sg-gst-ovr`) | The overseas vendor collects the prevailing standard rate. This is not reverse charge. |
| Corporate income tax, flat 17% from YA 2010 | `standard` | Cited to the IRAS e-Tax Guide of 9 Sep 2024, para 4.2(i), and the current-rate pages. |
| Partial tax exemption (PTE): 4.25% on the first S$10,000, 8.5% on the next S$190,000, 17% above (YA 2020+; the second band was S$290,000 for YA 2010 to 2019) | `reduced` | Tax rates after the exemption. The exempt shares, 75% and 50%, are in the notes. |
| Start-up tax exemption (SUTE), first 3 YAs: 4.25% on the first S$100,000, 8.5% on the next S$100,000, 17% above (YA 2020+), and the YA 2019 schedule | `reduced` | Tax rates after the exemption, with the IRAS conditions in the notes. |
| S 45 withholding: interest 15%; royalties 10%; know-how 10%; movable-property rent 15%; technical assistance and management fees 17%; non-resident director 22% to 31 Dec 2022, then 24%; professionals 15%; public entertainers 10% (22 Feb 2010–31 Mar 2022), then 15%; property traders 15%; casino international market agents 3%; aircraft time and voyage charters 2% without a treaty | `withholding` | Rates as stated on the IRAS WHT page. Know-how, movable-property rent, management fees, property traders and aircraft charters start on the day the page was read, because no earlier dated text was found. |
| S 45 withholding on royalties of authors, composers and choreographers: 22% (2016–2022), then 24%, of a reduced base | `withholding` (`sg-wht-author-royalty`) | The base is the lower of net royalties and a share of gross royalties: 10% up to YA 2026, 40% for YA 2027, 70% for YA 2028. From YA 2029 it is net royalties. The rate is in `statutory_value`; there is no `value`, because the tax is not a fixed share of the payment. IRAS dates the steps by year of assessment; the pack takes that as income of the calendar year before, so the step versions are `verified_starter`. |
| S-REIT distributions to non-resident non-individuals 10%, 18 Feb 2005–31 Dec 2030 | `final` | IRAS e-Tax Guide on REITs, twelfth edition, para 7.1. |

The rates for interest, royalties, know-how, movable-property rent and aircraft charters are final taxes on the gross payment, for income earned through operations outside Singapore.

An `in_force_by` start is the earliest dated official reading, not the start of the rate. A lookup before it returns nothing, which does not mean that no tax was due.

The `instruments` list gives the status of the GST Act and the Income Tax Act as shown in the version timeline of Singapore Statutes Online on 30 December 2026.

GST F5 boxes 1–14, in the numbering of the revised return, are in `dictionaries/gst-f5-boxes.json`.

Dividends have no row: [Singapore does not impose withholding tax on dividends](https://www.iras.gov.sg/taxes/withholding-tax/payments-to-non-resident-company/payments-that-are-not-subject-to-withholding-tax).

## What is not encoded

- Accounting-software tax codes (SR, ZR, ES33, TX and similar). These come from the IRAS ASR+ / IAF specification and were not verified.
- GST F5 boxes 15a–15d (Import GST Deferment Scheme section), listed only as a note on the dictionary.
- PTE before YA 2010 and SUTE before YA 2019.
- Corporate tax rebates. For YA 2026 IRAS gives a rebate of 50% of the tax payable. The rebate and the S$2,000 cash grant together are at most S$40,000. Most companies therefore pay less than the rates above.
- The 15% Domestic Top-up Tax and Multinational Enterprise Top-up Tax for groups with revenue of EUR 750 million or more, for financial years from 1 January 2025 ([IRAS guide](https://www.iras.gov.sg/docs/default-source/e-tax/e-tax-guide-mtt-and-dtt.pdf)).
- Bareboat charters of aircraft, treaty rates for aircraft charters, and ship charter fees, which IRAS lists as nil.
- Treaty (DTA) withholding rates.
- The rates that replace 15%, 10% and 2% when the non-resident has operations in Singapore: the corporate rate (17%) for a company, 24% for an individual (22% from 2016 to 2022). They are in the notes of the treatments.
- Individual income tax layers, other than the 22% / 24% highest marginal rates used to date director withholding.
- Customer accounting, MES, A3PL, and other approved GST schemes as separate treatments (Box 9 records MES/A3PL import values only).
- A full list of s 21(3) international services or Fourth Schedule lines.

If a field is missing, the pack is silent. Do not infer zero.

## Sources used for the numbers

- [Goods and Services Tax Act 1993, s 16](https://sso.agc.gov.sg/Act/GSTA1993?ProvIds=pr16-) (Attorney-General's Chambers, Singapore Statutes Online)
- [GST Act 1993](https://sso.agc.gov.sg/Act/GSTA1993) (ss 14, 21, 22 and Fourth Schedule)
- [IRAS | Current GST rates](https://www.iras.gov.sg/taxes/goods-services-tax-(gst)/basics-of-gst/current-gst-rates)
- [IRAS | Completing GST Return](https://www.iras.gov.sg/taxes/goods-services-tax-(gst)/filing-gst/completing-gst-returns)
- [IRAS | Local businesses importing services and importing or supplying low-value goods](https://www.iras.gov.sg/taxes/goods-services-tax-(gst)/gst-and-digital-economy/local-businesses)
- [IRAS Extended Overseas Vendor Registration Regime slides](https://www.iras.gov.sg/media/docs/default-source/uploadedfiles/gst/extended-overseas-vendor-registration-regime-slides.pdf)
- [IRAS e-Tax Guide: GST General Guide for Businesses](https://www.iras.gov.sg/media/docs/default-source/e-tax/etaxguide_gst_gst-general-guide-for-businesses(1).pdf)
- [IRAS e-Tax Guide: Transfer of Business as a Going Concern](https://www.iras.gov.sg/media/docs/default-source/e-tax/etaxguide_gst_transfer-of-business-as-a-going-concern_2019-12-30.pdf)
- [IRAS e-Tax Guide: Incorporation of Companies by Medical Professionals and Relevant Tax Implications](https://www.iras.gov.sg/docs/default-source/e-tax/etaxguide-on-corporatisation-and-tax-implications.pdf) (para 4.2(i), published 9 Sep 2024)
- [IRAS | Corporate Income Tax Rates](https://www.iras.gov.sg/quick-links/tax-rates/corporate-income-tax-rates)
- [IRAS | Corporate Income Tax Rate, Rebates & Tax Exemption Schemes](https://www.iras.gov.sg/taxes/corporate-income-tax/basics-of-corporate-income-tax/corporate-income-tax-rate-rebates-and-tax-exemption-schemes)
- [MOF | Corporate Income Tax](https://www.mof.gov.sg/policies/taxes/corporate-income-tax/)
- [IRAS | Types of Payment & the Applicable Withholding Tax Rates](https://www.iras.gov.sg/taxes/withholding-tax/basics-of-withholding-tax/types-of-payment-and-withholding-tax-rates)
- [IRAS | Royalty](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/what-is-taxable-what-is-not/royalty)
- [IRAS e-Tax Guide: Income Tax Treatment of REITs and Approved Sub-Trusts](https://www.iras.gov.sg/media/docs/default-source/e-tax/e-taxguide_income-tax-treatment-of-reits-and-approved-sub-trusts.pdf?sfvrsn=69897e04_49)
- [IRAS | Withholding tax rates for individuals](https://www.iras.gov.sg/media/docs/default-source/uploadedfiles/pdf/wht-rate-for-individuals.pdf?sfvrsn=60d832cd_2) (undated; used for the start bounds of interest, royalties and professionals)

## History

Diffs in `diffs/` record the 1 January 2020 introduction of reverse charge and Overseas Vendor Registration, the 1 January 2023 move to 8% (and the low-value goods / remote non-digital extension), the 1 January 2024 move to 9%, and the end in steps of the royalty concession for authors, composers and choreographers from 1 January 2026. Earlier standard-rate steps (3%, 4%, 5%, 7%) stay in `regime.json` and point at their successor. Director withholding is versioned from 22% to 24% on 1 January 2023, the date IRAS uses for income due and payable. YA 2024 is the assessment year for that 2023 income, not the withholding start date.
