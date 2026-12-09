import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  original_price_cents INTEGER NOT NULL,
  price_cents INTEGER NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  image TEXT NOT NULL DEFAULT '/img/panetone.svg',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  cpf TEXT NOT NULL,
  cep TEXT NOT NULL,
  street TEXT NOT NULL,
  number TEXT NOT NULL,
  complement TEXT NOT NULL DEFAULT '',
  neighborhood TEXT NOT NULL,
  city TEXT NOT NULL,
  uf TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  cep_verified INTEGER NOT NULL DEFAULT 0,
  product_id INTEGER NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  subtotal_cents INTEGER NOT NULL,
  shipping_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'awaiting_payment',
  payment_method TEXT,
  mp_payment_id TEXT,
  paid_at TEXT,
  fulfillment_status TEXT NOT NULL DEFAULT 'waiting_payment',
  shipped_at TEXT,
  delivered_at TEXT,
  stock_reserved INTEGER NOT NULL DEFAULT 0,
  last_mp_check_at TEXT,
  admin_notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(payment_status, expires_at);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id),
  mp_payment_id TEXT UNIQUE NOT NULL,
  method TEXT NOT NULL,
  payment_method_id TEXT,
  status TEXT NOT NULL,
  status_detail TEXT,
  amount_cents INTEGER NOT NULL,
  installments INTEGER,
  pix_qr_code TEXT,
  pix_qr_code_base64 TEXT,
  pix_ticket_url TEXT,
  pix_expires_at TEXT,
  raw TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id),
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_order ON order_events(order_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at TEXT NOT NULL,
  topic TEXT,
  resource_id TEXT,
  signature_valid INTEGER NOT NULL,
  result TEXT
);
`;

export const DEFAULT_SETTINGS = {
  // Frete: 'fixed' (valor único), 'by_uf' (tabela por estado)
  shipping_mode: 'fixed',
  shipping_fixed_cents: '1990',
  shipping_uf_table: '{}', // {"SP":1500,"RJ":2200} — UFs ausentes usam shipping_fixed_cents como padrão
  shipping_allowed_ufs: '', // vazio = todo o Brasil; ex.: "SP,RJ,MG"
  shipping_free_above_cents: '0', // 0 = desativado
  shipping_per_extra_unit_cents: '0', // acréscimo por unidade adicional
  shipping_eta_text: 'Entrega em até 5 dias úteis após a confirmação do pagamento.',
};

export const DEFAULT_PRODUCT = {
  slug: 'panetone-cacau-show',
  name: 'Panetone Cacau Show',
  description:
    'Panetone Cacau Show para presentear e celebrar o Natal. Entregue no seu endereço, embalado com todo o cuidado.',
  original_price_cents: 18000,
  price_cents: 5990,
  stock: 100,
};

export function openDb(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);

  const count = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
  if (count === 0) {
    const p = DEFAULT_PRODUCT;
    db.prepare(
      'INSERT INTO products (slug, name, description, original_price_cents, price_cents, stock) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(p.slug, p.name, p.description, p.original_price_cents, p.price_cents, p.stock);
  }
  const ins = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, v);
  return db;
}

/** Executa fn dentro de uma transação exclusiva (evita venda acima do estoque). */
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function setSetting(db, key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    String(value)
  );
}

export function nowIso() {
  return new Date().toISOString();
}
