-- D935: each country's shipping VAT rule as a DRAFT, from its law read on 4 December 2026 (docs/shipping-vat-by-country.md).
-- A draft changes nothing: commerce.shipping_vat_rule() answers 'standard' until a platform admin verifies the country.
-- Only a row nobody has touched (unverified, no source) is written, through the one writer, which audit-logs each.
DO $$
DECLARE
  d record;
  v_split constant text := 'Goods at different rates: the law splits shipping by the goods'' value; the split rule comes next (D935), until then a mixed parcel takes the standard rate.';
  v_none constant text := 'Goods at different rates: no published rule found; the split rule comes next (D935), until then a mixed parcel takes the standard rate.';
BEGIN
  FOR d IN
    SELECT * FROM (VALUES
      ('AT', 'follows_goods', 'UStR 2000 Rz 347, 348, 1169 (findok.bmf.gv.at): Beförderung als unselbständige Nebenleistung zum Steuersatz der Lieferung', v_none),
      ('BE', 'follows_goods', 'Commentaire TVA ch. 7 s. 8; QP 746 du 6 février 1997 (Fisconetplus): frais de transport au taux des biens', 'Goods at different rates: split by the goods'' prices (read), or the lowest rate as an accepted simplification; the split rule comes next (D935).'),
      ('BG', 'follows_goods', 'ЗДДС чл. 26(3)(3): транспорт в данъчната основа на доставката (unofficial copy; nra.bg refused)', v_none),
      ('HR', 'follows_goods', 'Porezna uprava, mišljenje 20.05.2021 (Misljenja/Detaljno/2495), točka 4; Zakon o PDV-u čl. 33 st. 2', v_none),
      ('CY', 'follows_goods', 'Directive 2006/112/EC art. 78(b) only: the national law and guidance were not read (gov.cy and cylaw.org refused)', 'Read the national source before verifying. ' || v_none),
      ('CZ', 'follows_goods', 'Zákon č. 235/2004 Sb. § 36 odst. 3 písm. b), odst. 4; Informace GFŘ ke změnám sazeb DPH od 1. 1. 2024 (přeprava knih)', v_none),
      ('DK', 'follows_goods', 'Den juridiske vejledning D.A.8.1.1.2.4 (forsendelse i momsgrundlaget), D.A.10.1.7 (udbringningsgebyr for aviser); read on a mirror', v_none),
      ('EE', 'follows_goods', 'Käibemaksuseadus § 12 lg 6¹ (emta.ee, Maksustatav väärtus; Rahandusministeeriumi kommentaarid jaanuar 2026)', v_none),
      ('FI', 'follows_goods', 'Verohallinto, Arvonlisäveroprosentit (vero.fi): kotiinkuljetus pääsuoritteen verokannalla; eri verokannat samassa suhteessa', v_split),
      ('FR', 'follows_goods', 'BOI-TVA-CHAMP-60-20-20260729 § 240; BOI-TVA-BASE-10-20-10-20220629 §§ 140, 280: transport accessoire à la livraison du bien', v_none),
      ('DE', 'follows_goods', 'UStAE Abschnitt 3.10 Abs. 1, 5 (BMF, Stand 13.11.2026): Nebenleistungen teilen das Schicksal der Hauptleistung', 'Goods at different rates: nothing for shipping; UStAE 10.1 Abs. 11 splits a mixed price by single prices. The split rule comes next (D935).'),
      ('GR', 'follows_goods', 'Directive 2006/112/EC art. 78(b) only: law 5144/2024 art. 24 and AADE guidance were not read (aade.gr refused)', 'Read the national source before verifying. ' || v_none),
      ('HU', 'follows_goods', 'Áfa tv. 70. § (1) b), (2): fuvarozás járulékos költségként az adóalapban', v_none),
      ('IE', 'follows_goods', 'Revenue, Packing, shipping and postage (revenue.ie, 19 May 2026): subject to the VAT rate applicable to the goods', v_none),
      ('IT', 'follows_goods', 'D.Lgs. 10/2026 (TU IVA) art. 31, già DPR 633/72 art. 12; Agenzia Entrate Risposta n. 36/2023', v_none),
      ('LV', 'follows_goods', 'PVN likums 35. pants (1) (likumi.lv): transportēšana preču piegādes vērtībā', v_none),
      ('LT', 'follows_goods', 'PVM įstatymas 15 str. 5 d. 2 p. and its commentary (infolex.lt): transportavimas – papildoma paslauga prekės tiekimui', v_none),
      ('LU', 'follows_goods', 'Loi TVA du 12 février 1979, art. 28 b), texte coordonné au 01.01.2026 (pfi.public.lu)', v_none),
      ('MT', 'follows_goods', 'VAT Act Cap. 406, Seventh Schedule item 2(b): transport costs in the taxable value of the supply', v_none),
      ('NL', 'follows_goods', 'Besluit omzetbelasting toelichting tabel I, 22-12-2025 nr. 2025-30110, § 4.5 Bezorgkosten', v_split),
      ('NO', 'follows_goods', 'Merverdiavgiftshåndboken 2025, 4-2.3.1 (skatteetaten.no): forsendelsesomkostningene med i selgers beregningsgrunnlag', 'Goods at different rates: nothing for shipping; M-4-1.3 splits a mixed supply by value. The split rule comes next (D935).'),
      ('PL', 'follows_goods', 'Ustawa o VAT art. 29a ust. 6 pkt 2; interpretacja KIS 0114-KDIP1-3.4012.662.2023.1.PRM (przesyłka książek: 5 %)', 'Goods at different rates: split by value, reported in two KIS interpretations not read; the split rule comes next (D935).'),
      ('PT', 'highest', 'AT, Informações vinculativas PIV 30480 (27.08.2026) §§ 5, 20 b; PIV 29049 § 13; CIVA art. 16 n.º 5 b), art. 18 n.º 4 a)', 'Goods at different rates: the highest rate (read for meal delivery; general parcels inferred).'),
      ('RO', 'follows_goods', 'Normele Codului fiscal pct. 30 alin. (5), pct. 23 alin. (1) lit. b): tratamentul fiscal al operațiunii principale (cote, scutiri)', v_none),
      ('SK', 'follows_goods', 'Finančná správa, Znížená sadzba dane 5 %, otázka č. 9 (prepravné pri predaji kníh); zákon 222/2004 § 22 ods. 2 písm. b)', v_none),
      ('SI', 'follows_goods', 'FURS, Davek na dodano vrednost – Podrobnejši opis; Stopnje DDV (16. izdaja): postranski stroški v davčni osnovi', v_none),
      ('ES', 'follows_goods', 'DGT V2218-18, V1156-17; Ley 37/1992 art. 78.Dos.1º: transporte accesorio al tipo de los bienes', 'Goods at different rates: split by the taxable base per rate (read); the split rule comes next (D935).'),
      ('SE', 'follows_goods', 'Skatteverket, Så tar du ut moms; SKV 553 avsnitt 11 Fraktkostnad: frakten fördelas på varornas beskattningsunderlag', v_split)
    ) AS t(country, rule, source, note)
  LOOP
    IF EXISTS (
      SELECT 1 FROM commerce.shipping_vat_rules s
      WHERE s.country_code = d.country AND s.verified_at IS NULL AND s.source = '' AND s.rule = 'standard'
    ) THEN
      PERFORM commerce.set_shipping_vat_rule(d.country, d.rule, d.source, DATE '2026-12-04', d.note, false, NULL);
    END IF;
  END LOOP;
END $$;
