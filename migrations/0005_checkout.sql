CREATE TABLE IF NOT EXISTS checkout_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  bank_name TEXT NOT NULL,
  bank_account TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1))
);

CREATE TABLE IF NOT EXISTS checkout_orders (
  token TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  placed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
  lines TEXT NOT NULL,
  customer TEXT NOT NULL,
  shipping_method TEXT NOT NULL CHECK (shipping_method IN ('seven', 'family')),
  shipping_fee INTEGER NOT NULL,
  subtotal INTEGER NOT NULL,
  bank_name TEXT NOT NULL,
  bank_account TEXT NOT NULL,
  transfer_suffix TEXT NOT NULL DEFAULT '',
  tracking TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS checkout_orders_by_date ON checkout_orders (placed_at DESC);
