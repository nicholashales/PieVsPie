-- Private organiser metadata only; no fighter-to-product data in source control.
ALTER TABLE private_pie_assignments ADD COLUMN pies_per_pack INTEGER;
ALTER TABLE private_pie_assignments ADD COLUMN regular_pack_price REAL;
ALTER TABLE private_pie_assignments ADD COLUMN regular_price_per_pie REAL;
ALTER TABLE private_pie_assignments ADD COLUMN offer_pack_price REAL;
ALTER TABLE private_pie_assignments ADD COLUMN offer_price_per_pie REAL;
ALTER TABLE private_pie_assignments ADD COLUMN vegetarian TEXT;
ALTER TABLE private_pie_assignments ADD COLUMN vegan TEXT;
ALTER TABLE private_pie_assignments ADD COLUMN allergens TEXT;
ALTER TABLE private_pie_assignments ADD COLUMN warnings TEXT;
ALTER TABLE private_pie_assignments ADD COLUMN ingredients TEXT;
ALTER TABLE private_pie_assignments ADD COLUMN ingredient_source TEXT;
ALTER TABLE private_pie_assignments ADD COLUMN price_source TEXT;
ALTER TABLE private_pie_assignments ADD COLUMN verification_notes TEXT;
