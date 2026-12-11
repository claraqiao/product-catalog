-- Rebuild only the checkout order table to widen its shipping-method constraint.
CREATE TABLE checkout_orders_with_postal (
  token TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  placed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
  lines TEXT NOT NULL,
  customer TEXT NOT NULL,
  shipping_method TEXT NOT NULL CHECK (shipping_method IN ('seven', 'family', 'postal')),
  shipping_fee INTEGER NOT NULL,
  subtotal INTEGER NOT NULL,
  bank_name TEXT NOT NULL,
  bank_account TEXT NOT NULL,
  transfer_suffix TEXT NOT NULL DEFAULT '',
  tracking TEXT NOT NULL DEFAULT ''
);

INSERT INTO checkout_orders_with_postal (
  token, order_number, placed_at, status, lines, customer, shipping_method, shipping_fee,
  subtotal, bank_name, bank_account, transfer_suffix, tracking
) SELECT
  token, order_number, placed_at, status, lines, customer, shipping_method, shipping_fee,
  subtotal, bank_name, bank_account, transfer_suffix, tracking
FROM checkout_orders;

DROP TABLE checkout_orders;
ALTER TABLE checkout_orders_with_postal RENAME TO checkout_orders;
CREATE INDEX checkout_orders_by_date ON checkout_orders (placed_at DESC);
