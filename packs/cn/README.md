# China (`cn`)

Starter pack for the People's Republic of China's value-added tax bands and headline enterprise income tax rates, plus a sample of 税收分类编码 (tax classification codes). It is a software reference. It is not a filing position and not a complete Chinese tax engine.

Reviewed against the cited STA, State Council gazette, gov.cn, and NPC pages on 13 November 2026. Changes checked to 30 December 2026: the 13%, 11%, 5%, 3% and 1% rates, small companies and non-resident withholding.

## What is encoded

| Local rule | Semantic key | What the numbers are |
| --- | --- | --- |
| Standard VAT: 17% (in force by 1 Jan 1994–30 Apr 2018), 16% (1 May 2018–31 Mar 2019), 13% (1 Apr 2019–31 Dec 2025), 13% under the VAT Law (from 1 Jan 2026) | `standard` | 17% is `verified_starter` (confirmed as the pre-change rate by 财税〔2018〕32号; 1994 start uses `in_force_by` because the 1993 text was not opened; the 2008 revision was). Later steps are cited to Circular 32, Announcement 39, and the VAT Law. |
| Reduced VAT band: 11% (in force by 1 May 2016–30 Apr 2018), 10% (1 May 2018–31 Mar 2019), 9% (1 Apr 2019–31 Dec 2025), 9% under the VAT Law (from 1 Jan 2026) | `reduced` (`cn-vat-reduced-9`) | 11% is cited to 财税〔2016〕36号. |
| 13% band for listed goods (in force by 1 Jan 2009–30 Jun 2017) | `reduced` (`cn-vat-reduced-13-goods`) | The goods moved to 11% under 财税〔2017〕37号. |
| 6% VAT band: in force by 1 May 2016–31 Dec 2025 (财税〔2016〕36号; first used in the 2012 pilot under 财税〔2011〕111号), then 6% under VAT Law Art. 10 (from 1 Jan 2026) | `reduced` (`cn-vat-reduced-6`) | Cited to the State Council gazette text of Circular 36 and the SAT notification page, then the VAT Law. |
| 3% collection rate, simplified method, from 1 Jan 2009 | `reduced` (`cn-vat-simplified-3`) | Provisional Regulations Art. 12, then VAT Law Art. 11. |
| 1% for small-scale taxpayers: 1 Mar 2020–31 Mar 2022, and 1 Jan 2023–31 Dec 2027 | `reduced` (`cn-vat-small-scale-1`) | Temporary relief on the 3% rate. This income was exempt from 1 Apr to 31 Dec 2022. The 2020–2022 version is `verified_starter`. |
| 5% collection rate for property: general taxpayers that elect it for property acquired by 30 April 2016, 1 May 2016–31 Dec 2027; small-scale taxpayers for any property, 1 May 2016–31 Dec 2025 | `reduced` (`cn-vat-simplified-5`) | 财税〔2016〕36号 Annex 2, then Announcement 2026 No. 10. From 2026 small-scale taxpayers are at 3%. The Jiangsu tax bureau says so for leasing; for sales it is a reading of VAT Law Art. 11, still to be confirmed. |
| Sales limits below which small-scale taxpayers are exempt: RMB 100,000 a month (from 1 Jan 2023); from 1 Jan 2026 also 300,000 a quarter and 1,000 per transaction | parameters of `cn-vat-small-scale-1` and `cn-vat-simplified-3` | Announcements 2023 No. 1 and No. 19; VAT Law Art. 23 and Announcement 2026 No. 10, to 31 Dec 2027. |
| Export and prescribed cross-border zero rate, in force by 1 Jan 2009 | `zero` | Provisional Regulations Art. 2, then VAT Law Art. 10(4) and (5) and Art. 9 of its Implementation Regulations. |
| VAT exemption, in force by 1 Jan 2009 | `exempt` | Provisional Regulations Art. 15, then VAT Law Art. 24 and Arts. 26 to 31 of its Implementation Regulations. Category only. |
| Enterprise income tax 25% from 1 Jan 2008 | `standard` | EIT Law Art. 4 and Art. 60. |
| High-and-new-technology enterprises 15% from 1 Jan 2008 | `reduced` | Art. 28 para 2. |
| Small and low-profit enterprises: 20% from 1 Jan 2008; effective 5% from 1 Jan 2023 to 31 Dec 2027 | `reduced` | Art. 28 para 1; Announcement 2023 No. 12 counts 25% of the income. Limits are in the parameters. |
| Non-resident enterprise without an establishment, 10% withheld at source from 1 Jan 2008 | `withholding` | Implementation Regulations Art. 91. The 20% of EIT Law Art. 4 is kept as `statutory_value`. |

An `in_force_by` start is the earliest dated official reading, not the start of the rate. A lookup before it returns nothing, which does not mean that no tax was due.

The `instruments` list gives the status of the main laws, regulations and announcements. Circulars whose status could not be read are left out.

A sample of 19-digit 税收分类编码 from STA Announcement [2017] No. 45 is in `dictionaries/tax-classification-codes.sample.json`. Codes are not rates.

## What is not encoded

- The 1993 text of the Provisional VAT Regulations. The oldest text read is the 2008 revision.
- The 11% and 6% rates in the regional and sector pilots before 1 May 2016.
- The service exemptions in Annex 3 of 财税〔2016〕36号.
- Collection rates before 2009 and the special rates of 财税〔2009〕9号. The 2% rate for used fixed assets and second-hand goods and the 1.5% rate for individuals letting housing are only in notes.
- The reliefs for small and low-profit enterprises before 2023, except in a note.
- The small-scale exemption before 2023, its quarterly limit in 2023 to 2025, and the rules for housing sold by individuals.
- VAT that a buyer withholds on supplies from abroad (VAT Law Art. 15) as its own treatment. The rate is the band rate of the supply.
- VAT refund rates, retention rates, or incentive pilots.
- Individual income tax, consumption tax, customs duty, and local extra charges.
- The full (and subsequently updated) 税收分类编码 table. The dictionary is a 15-row sample from the 2017 attachment; STA has updated the table since.

If a field is missing, the pack is silent. Do not infer zero.

## Sources used for the numbers

- [财税〔2018〕32号](https://www.chinatax.gov.cn/chinatax/n810341/n810765/n3359382/n3359454/c3545207/content.html) (STA)
- [财政部 税务总局 海关总署公告2019年第39号](https://www.chinatax.gov.cn/chinatax/n810341/n810765/n4182981/201903/c4358850/content.html) (STA)
- [财税〔2017〕37号](https://www.mof.gov.cn/zcsjtsgb/gfxwj/201704/t20170428_3583520.htm) (MOF)
- [增值税暂行条例，国务院令第538号](https://www.gov.cn/zhengce/2008-11/14/content_2602522.htm) (gov.cn)
- [财政部 税务总局公告2026年第10号](https://www.mof.gov.cn/jrttts/202602/t20260203_3983175.htm) (MOF)
- [财政部 税务总局公告2023年第12号](https://www.gov.cn/zhengce/zhengceku/202308/content_6896379.htm) (gov.cn)
- [企业所得税法实施条例，国务院令第512号](https://www.gov.cn/zwgk/2007-12/11/content_830645.htm) (gov.cn)
- [中华人民共和国增值税法](https://www.gov.cn/yaowen/liebiao/202412/content_6994557.htm) (gov.cn)
- [增值税法实施条例，国务院令第826号](https://www.gov.cn/zhengce/content/202512/content_7053149.htm) (gov.cn)
- [财政部 税务总局公告2023年第1号](https://www.gov.cn/zhengce/zhengceku/202306/content_6884837.htm) and [第19号](https://www.gov.cn/zhengce/zhengceku/202308/content_6896287.htm) (gov.cn)
- [财税〔2016〕36号附件2](https://zhejiang.chinatax.gov.cn/art/2016/3/23/art_8409_9406.html) (Zhejiang tax bureau)
- [12366热点问答（2026年2月）](https://jiangsu.chinatax.gov.cn/art/2026/3/16/art_8353_1717901.html) (Jiangsu tax bureau, question 4)
- [财税〔2016〕36号 — 国务院公报](https://www.gov.cn/gongbao/content/2016/content_5088782.htm) (complete text, including Annex 1 Art. 15(1) at 6%)
- [财税〔2016〕36号 — STA notification page](https://www.chinatax.gov.cn/chinatax/n810341/n810765/n1990035/201603/c2192724/content.html)
- [企业所得税法（2018年修正）](http://www.npc.gov.cn/npc/c2/c30834/201905/t20190521_296654.html) (npc.gov.cn)
- [国家税务总局公告2017年第45号附件 商品和服务税收分类编码表.xls](https://www.chinatax.gov.cn/chinatax/n810341/n810765/n2511651/201712/c3300221/5118186/files/640910ad35e24745a63f4f73ead62dff.xls)

## History

Diffs in `diffs/` record the 1 July 2017 end of the 13% goods band, the 1 May 2018 Circular 32 rate cut, the 1 April 2019 Announcement 39 rate cut, the 1 January 2023 reliefs for small businesses, and the 1 January 2026 commencement of the VAT Law (same general-method percentages, new instrument; small-scale taxpayers move from 5% to 3% on property). Old rate versions stay in `regime.json` and point at their successor.
