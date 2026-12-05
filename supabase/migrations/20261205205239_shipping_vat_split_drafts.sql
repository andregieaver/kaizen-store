-- D935 step 2c: where a country's law splits a mixed parcel's shipping by the goods' value, its DRAFT becomes `split`.
-- A draft changes nothing: commerce.shipping_vat_rule() answers 'standard' until a platform admin verifies the country.
-- Only a row still holding step 1's draft (unverified, follows_goods) is written, through the one writer, which audit-logs each;
-- its source and the day it was read stay, only the rule and the note change. A verified or hand-edited rule is left alone.
DO $$
DECLARE
  d record;
  s record;
BEGIN
  FOR d IN
    SELECT * FROM (VALUES
      ('SE', 'Goods at different rates: the shipping is split by the goods'' value (SKV 553, read).'),
      ('FI', 'Goods at different rates: the shipping is split in the same proportion as the goods (vero.fi, read).'),
      ('NL', 'Goods at different rates: the delivery charge is split by the goods'' value (§ 4.5, read).'),
      ('BE', 'Goods at different rates: split by the goods'' prices (read), or the lowest rate as an accepted simplification.'),
      ('ES', 'Goods at different rates: split by the taxable base per rate (DGT, read).'),
      ('DE', 'Goods at different rates: nothing for shipping; UStAE 10.1 Abs. 11 splits a mixed price by single prices (inferred).'),
      ('IE', 'Goods at different rates: nothing for shipping; the goods'' rate applies, so a mixed parcel is split by value (inferred).'),
      ('NO', 'Goods at different rates: nothing for shipping; M-4-1.3 splits a mixed supply by value (inferred).')
    ) AS t(country, note)
  LOOP
    SELECT r.source, r.checked_on INTO s
      FROM commerce.shipping_vat_rules r
     WHERE r.country_code = d.country AND r.verified_at IS NULL AND r.rule = 'follows_goods';
    IF FOUND THEN
      PERFORM commerce.set_shipping_vat_rule(d.country, 'split', s.source, s.checked_on, d.note, false, NULL);
    END IF;
  END LOOP;
END $$;
