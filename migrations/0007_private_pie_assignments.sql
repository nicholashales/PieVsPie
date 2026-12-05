-- Private organiser inventory, populated separately from public source.
CREATE TABLE IF NOT EXISTS private_pie_assignments (
  fighter_id INTEGER PRIMARY KEY CHECK (fighter_id BETWEEN 1 AND 50),
  inventory_order INTEGER NOT NULL UNIQUE CHECK (inventory_order > 0),
  product_name TEXT NOT NULL CHECK (length(product_name) BETWEEN 1 AND 240),
  quantity INTEGER NOT NULL CHECK (typeof(quantity) = 'integer' AND quantity >= 0),
  website TEXT NOT NULL CHECK (length(website) <= 2048 AND website LIKE 'https://%')
);
