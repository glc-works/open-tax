# India (`in`)

Starter pack for Indian GST slabs, plus a sample of HSN and SAC codes drawn from the 56th GST Council annexures. It is a software reference. It is not a filing position and not a complete Indian tax engine.

The pack authority is the Central Board of Indirect Taxes and Customs (CBIC). Rate notifications are made on the recommendations of the GST Council.

First reviewed against official GST Council and Press Information Bureau releases on 13 November 2026. Changes checked to 30 December 2026: bricks and tobacco on 29 December; exports, nil-rated supplies, the 40% rate and the November 2026 changes on 30 December. Official CBIC rate-notification PDFs (including 1/2017-CT(Rate), 9/2025-CT(Rate), 10/2025-CT(Rate), and 19/2025-CT(Rate)) timed out from the research box. Encoded GST versions, and entries in `instruments`, that rest on those press releases are marked `verified_starter`. Open the notification PDFs before marking a rate `verified`.

## What is encoded

| Local rule | Semantic key | What the numbers are |
| --- | --- | --- |
| Standard GST 18%, from 1 July 2017 (still the standard rate after 22 September 2025) | `standard` | Combined GST. `verified_starter`. |
| Merit / reduced GST 5%, from 1 July 2017, widened on 22 September 2025 and 1 November 2026 | `reduced` (`in-gst-reduced-5`) | Same 5% figure; the set of supplies changes. |
| Reduced GST 12%: general slab 1 July 2017–21 September 2025, then only listed bricks and tiles | `reduced` (`in-gst-reduced-12`) | The bricks and tiles were read in the Karnataka counterpart of Notification 14/2025. |
| Bricks and tiles at 6% without input credit, from 1 April 2022 | `reduced` (`in-gst-bricks-6`) | Notification 02/2022-CT(Rate): the seller chooses between this and 12% with credit. |
| De-merit / luxury goods and services: 28% (1 July 2017–21 September 2025), then 40% | `luxury` (`in-gst-luxury-28-40`) | Includes betting, casinos, online money gaming and events such as the IPL. `verified_starter`. |
| Pan masala and tobacco goods: 28% (22 September 2025–31 January 2026), then 40% of the printed retail price less the GST in it (40/140 of the printed price) | `luxury` (`in-gst-tobacco-pan-masala`) | `verified_starter`. Beedi went to 18% on 1 February 2026. |
| Exports and supplies to a Special Economic Zone, rate 0, from 1 July 2017 | `zero` (`in-gst-export-zero`) | IGST Act s 16. Input tax is creditable. From 1 October 2023 supplies to a zone must be for authorised operations. |
| Exemption category, nil-rated goods included, 1 July 2017 then restated from 22 September 2025 | `exempt` (`in-gst-exempt`) | Category only. A nil-rated supply is an exempt supply by law, for example UHT milk from 22 September 2025. No input credit. Notification lists were not opened. |

The `instruments` list gives the status of the main notifications, most of it read in GST Council and PIB releases.

A sample of HSN and SAC headings from the 56th Council annexures is in `dictionaries/hsn-sac.sample.json`. Codes are not rates.

Rates are combined GST (CGST+SGST/UTGST, or IGST). CGST notifications state half rates.

## What is not encoded

- Special residual rates of 3%, 0.25% (rough diamonds), and 1.5%. They are mentioned in the 2017 structure and in a search summary of 9/2025-CT(Rate) schedules, but those notification texts were not opened.
- The goods and services lists in exemption Notifications 2/2017-CT(Rate) and 10/2025-CT(Rate) (named, not opened).
- Reverse charge under 13/2017-CT(Rate) and later notifications, including the November 2026 charge on used cooking oil and on plastic, tyre and electronic scrap.
- GST on imported services and on online services supplied from abroad.
- Compensation cess. The newsletter says it is nil on pan masala and tobacco goods from 1 February 2026.
- The full text of Notifications 02/2026 to 10/2026-CT(Rate), in force from 1 November 2026. The Council press release and FAQ were read, 02/2026 in a copy on a trade site and the rest in secondary summaries. See `diffs/2026-11-01-gst-council-57.json`.
- Income tax, TDS/TCS, customs duty, and state levies other than the SGST/UTGST component already included in the combined GST figures.
- The complete HSN or SAC tariff.

If a field is missing, the pack is silent. Do not infer zero.

## Sources used for the numbers

- [Recommendations of the 56th Meeting of the GST Council (PIB press release, 3 Sep 2025)](https://www.gstcouncil.gov.in/sites/default/files/2025-09/press_release_press_information_bureau.pdf)
- [FAQs-3 on decisions of the 56th GST Council (PIB, 18 Sep 2025)](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2168426&lang=2&reg=3)
- [FAQs on the 56th GST Council decisions](https://gstcouncil.gov.in/sites/default/files/2025-09/faq.pdf)
- [GST flyer on zero rating](https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/Zero%20ratings%20of%20suplies.pdf) and [IGST Act s 16](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chaptervii/section16_v1.00.html)
- [Notification 02/2022-Central Tax (Rate)](https://gstcouncil.gov.in/sites/default/files/2024-05/02_2022_ctr_eg_1.pdf)
- [Recommendations of the 57th GST Council](https://www.gstcouncil.gov.in/sites/default/files/2026-10/press_release_0.pdf) and [FAQs](https://www.gstcouncil.gov.in/sites/default/files/2026-10/faqs_on_recommendations_made_in_57th_gst_council_meeting_0.pdf)
- [GST Council Monthly Newsletter, December 2025](https://gstcouncil.gov.in/sites/default/files/2026-01/monthly_newsletter_december_2025_1.pdf)

Notification No. 9/2025-Central Tax (Rate) dated 17 September 2025, Notification No. 10/2025-CT(Rate), Notification No. 19/2025-CT(Rate) dated 31 December 2025, and Notification No. 03/2025-Compensation Cess (Rate) are named in those releases but were not opened.

## History

Diffs in `diffs/` record the 1 October 2023 limit on zero-rated supplies to a Special Economic Zone, the 22 September 2025 56th Council rationalisation (12% narrowed to bricks and tiles, 5% widened, 28% to 18% for most goods and to 40% for a few goods and services, some goods and insurance exempt), the 1 February 2026 move of pan masala and tobacco goods to 40% of the retail price less the GST in it, and the 1 November 2026 changes of the 57th Council. Old rate versions stay in `regime.json` and point at their successor.
