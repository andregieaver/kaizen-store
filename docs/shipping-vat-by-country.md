# VAT on shipping, country by country (D935)

What each market's law says about the VAT on a delivery charge an online seller bills with the goods, read on 4 December 2026
from the tax authorities' own pages and the statutes (four research passes, one per group of seven countries). It is the source of
the draft rules in `commerce.shipping_vat_rules` (migration `20261204222158_shipping_vat_drafts`). **A draft changes nothing**: a
platform admin reads the source, then verifies the country on `/admin/platform/vat` (*Verified*), and only then does shipping take the
rule (`commerce.shipping_vat_rule()`). Needs an accountant's review, like every rule here.

## What holds everywhere

- **The delivery charge is part of the goods' price**, not a separate service at the standard rate: Directive 2006/112/EC art. 78(b)
  (incidental expenses such as transport charged by the supplier are part of the taxable amount), copied into every national act, and
  the Court's ancillary-supply rule (C-349/96 *Card Protection Plan* para 30: an ancillary supply shares the principal supply's
  treatment; C-463/16 *Stadion Amsterdam*: one supply takes one rate, the principal element's). No country read says shipping is
  always taxed at the standard rate. **So `standard` is wrong wherever the goods carry a reduced rate.**
- **All the goods exempt or zero-rated: so is the shipping.** Read for Denmark (newspapers' delivery fee), Belgium, Czechia (books)
  and Romania; the same reading of the act everywhere else.
- **Goods at different rates in one parcel** are where countries differ, and most publish nothing:
  - *Split by the goods' value*: read for Sweden, Finland, the Netherlands, Belgium and Spain; Poland's split by value is reported in
    two KIS interpretations that could not be opened. Germany (UStAE 10.1 Abs. 11), Ireland and Norway apportion any mixed price by
    the parts' values in general.
  - *Highest rate*: Portugal (binding rulings).
  - Belgium also accepts the *lowest* rate of the goods as a simplification.
  - Nothing found: France, Italy, Luxembourg, Germany and Austria for shipping as such, and every country of central and eastern Europe
    but Poland.

Splitting the VAT-inclusive shipping by the goods' VAT-inclusive value at each rate gives net parts exactly in proportion to the goods'
net values (the Netherlands' *vergoedingen exclusief de bezorgkosten*, Spain's *base imponible*, Sweden's *beskattningsunderlag*): with
net goods N_i at rates r_i and shipping G, net parts k·N_i with Σ k·N_i(1+r_i) = G give gross parts G·N_i(1+r_i) / Σ N_j(1+r_j).

## The engine today and next

`src/lib/shipping-vat.ts` has `standard`, `follows_goods` (the goods' rate when every taxable line shares one; all exempt gives 0; mixed
gives the standard rate) and `highest`. `follows_goods` is right for every parcel at one rate in all 28 countries; for a mixed parcel
its fallback to the standard rate is what no source says. **The `split` rule (D935 step 2)** charges each part of the shipping at its
goods' rate: the order keeps the parts (step 2a), and the invoice, credit notes, e-invoice and accounting voucher carry them (step 2b).
Since step 2c (5 December 2026, migration `20261205205239_shipping_vat_split_drafts`) `split` is choosable on `/admin/platform/vat`, and
the drafts of SE, FI, NL, BE and ES (read) and DE, IE and NO (inferred from their general rule) are `split`; none applies until verified.

## The split rule (D935 step 2)

- **The order** (2a): `shippingParts()` divides the shipping by the goods it carries (the shipped lines; a download or a booking is not
  in the parcel), largest remainder to the minor unit, the largest part first; exempt goods take an exempt part, goods at one rate one
  part. `reliefFor()` taxes each part (and relieves each under reverse charge). Placing an order, a draft order, an exchange and a
  renewal keep `orders.shipping_vat_parts` (`[{ rate, grossMinor, taxMinor }]`, two or more, else null; `shipping_tax_rate` is the
  largest part's). The order page lists each part at its rate (`orderVatByRate()`, `shippingWithoutVat()`). A copied order has none.
- **The documents** (2b): `commerce.build_invoice_snapshot()` and `buildInvoiceSnapshot()` put the parts on the snapshot's shipping
  (`shipping.parts`) with a VAT bucket each, when they add up to the shipping and its VAT (else, and under reverse charge, one rate). A
  return's credit note shares delivery and return shipping across the parts by gross, ties to the higher rate
  (`commerce.shipping_part_shares()`, `shareByParts()`). `invoiceUbl()` charges once per part in its own category; `shopInvoiceDoc()`
  books a line per part. Parity tests: `src/db/invoice-parity.test.ts`.
- **Edits**: an order whose shipping is split cannot be edited (`split_shipping`); staff refund instead.
- **Approximations**: analytics' shipping rate is the largest part's; a 0 % part is booked `standard`, not `exempt`.

## By country

Confidence: *read* means a page or statute states it; *inferred* means the act puts transport in the goods' taxable amount and the rate
follows from that; *not read* means the official sites refused automated reading.

| Country | Draft | One rate | Mixed parcel | Source (fetched 2026-12-04) |
|---|---|---|---|---|
| Austria | follows_goods | read | not found (gift baskets: apportion) | UStR 2000 Rz 347, 348, 1169 (findok.bmf.gv.at) |
| Belgium | follows_goods | read | split by the goods' prices, read; lowest rate allowed | Commentaire TVA ch. 7 s. 8; QP 746 of 6 Feb 1997 (Fisconetplus) |
| Bulgaria | follows_goods | inferred | not found | ЗДДС чл. 26(3)(3), unofficial copy (nra.bg, minfin.bg refused) |
| Croatia | follows_goods | read | not found | Porezna uprava mišljenje 20 May 2021, point 4; Zakon o PDV-u čl. 33 st. 2 |
| Cyprus | follows_goods | not read | not read | Directive art. 78(b) only (gov.cy, cylaw.org refused) |
| Czechia | follows_goods | inferred; exempt books read | not found (§ 47(7) is for inseparable sets, not shipping) | Zákon 235/2004 § 36(3)(b), (4); GFŘ informace 1 Jan 2024 |
| Denmark | follows_goods | read | not found (one rate besides 0 % newspapers) | Den juridiske vejledning D.A.8.1.1.2.4, D.A.10.1.7 (read on a mirror) |
| Estonia | follows_goods | inferred | not found | KMS § 12(6¹) (emta.ee; fin.ee commentary Jan 2026) |
| Finland | follows_goods | read | split by the value of the goods at each rate, read, with a worked example | vero.fi *Arvonlisäveroprosentit* |
| France | follows_goods | read | not found | BOI-TVA-CHAMP-60-20-20260729 § 240; BOI-TVA-BASE-10-20-10 §§ 140, 280 |
| Germany | follows_goods | read | not found for shipping; UStAE 10.1 Abs. 11: by single prices | UStAE 3.10 Abs. 1, 5 (BMF, Stand 13 Nov 2026) |
| Greece | follows_goods | not read | not read | Directive art. 78(b) only (aade.gr refused); law 5144/2024 art. 24 |
| Hungary | follows_goods | inferred | not found | Áfa tv. 70. § (1)(b), (2) |
| Ireland | follows_goods | read | not found; multiple supplies apportioned by market value | revenue.ie *Packing, shipping and postage*; TDM s.47 mixed supplies |
| Italy | follows_goods | read | not found | D.Lgs. 10/2026 (TU IVA) art. 31 (DPR 633/72 art. 12); Risposta 36/2023 |
| Latvia | follows_goods | inferred | not found | PVN likums 35. pants (1) (likumi.lv); VID e-komercija 2025 |
| Lithuania | follows_goods | read (commentary) | not found | PVM įstatymas 15 str. 5 d. 2 p. and its commentary (infolex.lt) |
| Luxembourg | follows_goods | inferred | not found | Loi TVA art. 28 b), coordinated 1 Jan 2026 (pfi.public.lu) |
| Malta | follows_goods | inferred | not found | VAT Act Cap. 406, Seventh Schedule item 2(b) |
| Netherlands | follows_goods | read | split by the goods' consideration excluding shipping, read | Besluit toelichting tabel I 2025-30110, § 4.5 Bezorgkosten |
| Norway | follows_goods | read | not found for shipping; mixed supplies split by value (M-4-1.3) | Merverdiavgiftshåndboken 2025, 4-2.3.1 |
| Poland | follows_goods | read | split by value, reported only | Ustawa o VAT art. 29a ust. 6 pkt 2; KIS 0114-KDIP1-3.4012.662.2023.1.PRM |
| Portugal | highest | read (meal delivery) | highest rate, read | PIV 30480 (27 Aug 2026) §§ 5, 20 b; PIV 29049 § 13 |
| Romania | follows_goods | read, rate and exemption | not found | Norme Cod fiscal pct. 30 alin. (5), pct. 23 alin. (1) b) |
| Slovakia | follows_goods | read | not found | Financial Administration FAQ 5 % rate, question 9; zákon 222/2004 § 22(2)(b) |
| Slovenia | follows_goods | inferred | not found | FURS *Splošno o DDV*, *Stopnje DDV* (Dec 2026) |
| Spain | follows_goods | read | split by taxable base per rate, read | DGT V2218-18, V1156-17; Ley 37/1992 art. 78.Dos.1º |
| Sweden | follows_goods | read | split by each good's taxable amount, read | Skatteverket *Så tar du ut moms*; SKV 553 avsnitt 11 *Fraktkostnad* |

## Addresses

- Directive 2006/112/EC: https://publications.europa.eu/resource/celex/32006L0112
- Austria: https://findok.bmf.gv.at/findok/resources/pdf/e1191609-66c0-4e65-95a6-6618088b6d0d/19969.20.1.pdf
- Belgium: https://www.minfin.fgov.be/myminfin-rest/fisconetPlus/public/document/3c133b2b-5f7e-42bb-af71-31df77ea9495 and
  .../ce17b3d5-c9f6-4b11-8e2c-c03ddf17be0d
- Croatia: https://porezna-uprava.gov.hr/Misljenja/Detaljno/2495
- Czechia: https://www.zakonyprolidi.cz/cs/2004-235;
  https://financnisprava.gov.cz/assets/cs/prilohy/d-seznam-dani/Informace_GFR_ke_zmenam_sazeb_DPH_od_1_1_2024.pdf
- Denmark: https://www.tax.dk/jv/da/D_A_8_1_1_2_4.htm (mirror of the juridiske vejledning; check on info.skat.dk)
- Estonia: https://emta.ee/ariklient/maksud-ja-tasumine/kaibemaks/kaibemaksuseaduse-uldpohimotted/maksustatav-vaartus
- Finland: https://vero.fi/yritykset-ja-yhteisot/verot-ja-maksut/arvonlisaverotus/arvonlisaveroprosentit/
- France: https://bofip.impots.gouv.fr/bofip/13858-PGP, https://bofip.impots.gouv.fr/bofip/705-PGP
- Germany: the Umsatzsteuer-Anwendungserlass on bundesfinanzministerium.de (BMF-Schreiben, Umsatzsteuer)
- Hungary: https://net.jogtar.hu/jogszabaly?docid=a0700127.tv
- Ireland: https://www.revenue.ie/en/vat/charging-vat/packing-shipping-containers-vat/index.aspx
- Italy: https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2026-01-19;10~art31
- Latvia: https://likumi.lv/ta/id/253451-pievienotas-vertibas-nodokla-likums
- Lithuania: https://www.infolex.lt/ta/14401:str15
- Luxembourg: https://pfi.public.lu/dam-assets/pdf/legislation/tva/loi/loi-tva-2026-01-01.pdf
- Malta: https://legislation.mt/eli/cap/406/eng/pdf
- Netherlands: https://zoek.officielebekendmakingen.nl/stcrt-2025-39463.pdf
- Norway: https://www.skatteetaten.no/rettskilder/type/handboker/merverdiavgiftshandboken/gjeldende/M-4/M-4-2/M-4-2.3/
- Poland: https://eureka.mf.gov.pl/api/public/v1/informacje/572693
- Portugal: https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/informacoes_vinculativas/despesa/civa/Documents/PIV_30480.pdf
- Romania: https://static.anaf.ro/static/10/Anaf/legislatie/Cod_fiscal_norme_2023.htm
- Slovakia: https://podpora.financnasprava.sk/803737-Zn%C3%AD%C5%BEen%C3%A1-sadzba-dane-vo-v%C3%BD%C5%A1ke-5-
- Slovenia: https://www.fu.gov.si/fileadmin/Internet/Davki_in_druge_dajatve/Podrocja/Davek_na_dodano_vrednost/Opis/Stopnje_DDV.docx
- Spain: https://petete.tributos.hacienda.gob.es/consultas/do/document (V2218-18, V1156-17)
- Sweden: https://www.skatteverket.se/foretag/moms/saljavarorochtjanster/momslagensregleromfakturering/satarduutmoms.4.3810a01c150939e893fb5ae.html
