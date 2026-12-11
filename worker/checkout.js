import {clearanceOffer, confirmedClearanceOffers} from './clearance-cart.js';
// Mirrors the additive migration for deployments that initialize D1 through the Worker.
const checkoutSchema = `CREATE TABLE IF NOT EXISTS checkout_settings (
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
  shipping_method TEXT NOT NULL CHECK (shipping_method IN ('seven', 'family', 'postal')),
  shipping_fee INTEGER NOT NULL,
  subtotal INTEGER NOT NULL,
  bank_name TEXT NOT NULL,
  bank_account TEXT NOT NULL,
  transfer_suffix TEXT NOT NULL DEFAULT '',
  tracking TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS checkout_orders_by_date ON checkout_orders (placed_at DESC);`.split(';').map(sql => sql.trim()).filter(Boolean);

export async function ensureCheckoutSchema(db) {
  const {results} = await db.prepare(
    "SELECT name FROM sqlite_master WHERE name IN ('checkout_settings','checkout_orders','checkout_orders_by_date')"
  ).all();
  if (results.length === checkoutSchema.length) return;
  for (const sql of checkoutSchema) await db.prepare(sql).run();
}

const methodFees = new Map([['seven', 0], ['family', 0], ['postal', 0]]);

async function supportsPostalDelivery(db) {
  const table = await db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='checkout_orders'").first();
  return table?.sql?.includes("'postal'") ?? false;
}
const tokenPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function field(value, max) {
  return typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
}

function receipt(row) {
  return {
    number: row.order_number, subtotal: row.subtotal, shippingFee: row.shipping_fee,
    total: row.subtotal + row.shipping_fee, bank: row.bank_name, account: row.bank_account,
  };
}

function reply(value, status = 200) {
  return Response.json(value, {status, headers: {'cache-control': 'no-store', 'x-robots-tag': 'noindex'}});
}

const error = (message, status = 400) => reply({error: message}, status);

async function checkoutBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let length = 0;
  let text = '';
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 16384) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, {stream: true});
    }
    const data = JSON.parse(text + decoder.decode());
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

export async function handleCheckout(request, env, {requireAdmin, sameOrigin, isClearanceSku, isPreorder}) {
  const {pathname} = new URL(request.url);
  const method = request.method;
  const admin = pathname.startsWith('/api/admin/checkout');
  if (!env.DB) return error('訂單服務尚未設定', 503);
  if (admin && !await requireAdmin(request, env)) return error('請先登入後台', 401);
  if (method !== 'GET' && (!request.headers.get('origin') || !sameOrigin(request))) {
    return error('來源驗證失敗', 403);
  }
  const db = env.DB;
  try {
    if (admin && method === 'GET') await ensureCheckoutSchema(db);
    const config = () => db.prepare('SELECT bank_name, bank_account, enabled FROM checkout_settings WHERE id=1').first();
    if (pathname === '/api/checkout/config' && method === 'GET') {
      const enabled = (await config())?.enabled === 1;
      const fees = Object.fromEntries(methodFees);
      if (!enabled || !await supportsPostalDelivery(db)) delete fees.postal;
      return reply({enabled, fees});
    }
    const data = method === 'GET' ? null : await checkoutBody(request);
    if (method !== 'GET' && !data) return error('無法讀取表單內容');
    if (pathname === '/api/checkout/orders' && method === 'POST') {
      if (typeof data.token !== 'string' || !tokenPattern.test(data.token)) return error('訂單識別碼無效');
      const previous = await db.prepare('SELECT * FROM checkout_orders WHERE token=?').bind(data.token).first();
      if (previous) return reply(receipt(previous));
      const settings = await config();
      if (settings?.enabled !== 1) return error('目前暫停下單，請用 LINE 聯絡店家', 503);
      const fee = methodFees.get(data.shipping);
      const postal = data.shipping === 'postal';
      if (fee === undefined) return error('請選擇取貨方式');
      if (postal && !await supportsPostalDelivery(db)) return error('郵局宅配暫時無法使用，請選擇超商取貨', 503);
      const customer = {name: field(data.name, 50), phone: field(data.phone, 20)};
      if (!customer.name || !/^09\d{8}$/.test(customer.phone)) return error('請填寫收件姓名及手機號碼');
      if (postal) {
        customer.address = field(data.address, 160);
        if (!customer.address) return error('請填寫完整收件地址');
      } else {
        customer.store = field(data.store, 90);
        if (!customer.store) return error('請選擇或填寫超商取貨門市');
      }
      if (!Array.isArray(data.lines) || data.lines.length < 1 || data.lines.length > 20) {
        return error('每筆可選 1 至 20 項商品');
      }
      const snapshot = await db.prepare('SELECT payload_json FROM published_catalog WHERE id=1').first();
      const published = JSON.parse(snapshot?.payload_json || '{}').products || [];
      const prices = new Map(published.filter(p => !isClearanceSku(p.sku) && !isPreorder(p)).map(p => [p.sku, p]));
      const confirmed = await confirmedClearanceOffers(db);
      for (const product of published.filter(p => isClearanceSku(p.sku))) {
        for (const image of product.images || []) {
          const offer = clearanceOffer(image, confirmed);
          if (offer) prices.set(offer.sku, offer);
        }
      }
      const lines = [];
      for (const item of data.lines) {
        const product = prices.get(item?.sku);
        const price = Number(product?.price);
        const variant = field(item?.variant, 80);
        if (!product || !Number.isSafeInteger(price) || price <= 0 || price > 1000000 || item.price !== price ||
            !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20 || !variant) {
          return error('商品、價格或規格已變更，請重新確認購物車', 409);
        }
        lines.push({sku: product.sku, name: product.name, variant, quantity: item.quantity, price});
      }
      const subtotal = lines.reduce((total, item) => total + item.quantity * item.price, 0);
      if (subtotal > 1000000) return error('訂單金額超過上限，請聯絡店家');
      const number = 'YT-' + crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
      const insert = await db.prepare(`INSERT INTO checkout_orders
        (token,order_number,lines,customer,shipping_method,shipping_fee,subtotal,bank_name,bank_account)
        SELECT ?,?,?,?,?,?,?,?,? WHERE
          (SELECT enabled FROM checkout_settings WHERE id=1)=1
          AND (SELECT COUNT(*) FROM checkout_orders WHERE placed_at >= datetime('now','-1 minute')) < 15
        ON CONFLICT(token) DO NOTHING`)
        .bind(data.token, number, JSON.stringify(lines), JSON.stringify(customer), data.shipping, fee, subtotal,
          settings.bank_name, settings.bank_account).run();
      const row = await db.prepare('SELECT * FROM checkout_orders WHERE token=?').bind(data.token).first();
      return row ? reply(receipt(row), insert.meta?.changes ? 201 : 200) :
        error('目前下單較多，請稍後重試', 429);
    }
    if (pathname === '/api/checkout/transfer' && method === 'POST') {
      if (typeof data.token !== 'string' || !tokenPattern.test(data.token) || typeof data.suffix !== 'string' || !/^\d{5}$/.test(data.suffix)) return error('請輸入匯款帳號末五碼');
      const result = await db.prepare(`UPDATE checkout_orders SET transfer_suffix=?
        WHERE token=? AND status='pending'`).bind(data.suffix, data.token).run();
      return result.meta?.changes ? reply({ok: true}) : error('這筆訂單目前無法回報匯款', 409);
    }
    if (pathname === '/api/admin/checkout/settings' && method === 'GET') {
      return reply({settings: await config()});
    }
    if (pathname === '/api/admin/checkout/settings' && method === 'PUT') {
      const bank = field(data.bank, 60);
      const account = field(data.account, 32);
      if (typeof data.enabled !== 'boolean' || ((data.enabled || bank || account) && (!bank || !/^\d{8,20}$/.test(account)))) {
        return error('請輸入銀行名稱、銀行代碼和 8 至 20 位數的收款帳號');
      }
      await db.prepare(`INSERT INTO checkout_settings(id,bank_name,bank_account,enabled) VALUES(1,?,?,?)
        ON CONFLICT(id) DO UPDATE SET bank_name=excluded.bank_name,bank_account=excluded.bank_account,enabled=excluded.enabled`)
        .bind(bank, account, Number(data.enabled)).run();
      return reply({ok: true});
    }
    if (pathname === '/api/admin/checkout/orders' && method === 'GET') {
      const offset = Math.min(10000, Math.max(0, parseInt(new URL(request.url).searchParams.get('offset'), 10) || 0));
      const {results} = await db.prepare(`SELECT order_number,placed_at,status,lines,customer,shipping_method,
        shipping_fee,subtotal,transfer_suffix,tracking FROM checkout_orders
        ORDER BY placed_at DESC,order_number DESC LIMIT 51 OFFSET ?`).bind(offset).all();
      return reply({orders: results.slice(0,50), hasMore: results.length > 50});
    }
    if (pathname === '/api/admin/checkout/orders' && method === 'PUT') {
      const allowed = {pending: ['paid','cancelled'], paid: ['shipped'], shipped: [], cancelled: []};
      if (!Object.hasOwn(allowed, data.from) || !allowed[data.from].includes(data.status)) return error('訂單狀態不正確');
      const tracking = field(data.tracking, 80);
      if (data.status === 'shipped' && !tracking) return error('請輸入寄件編號');
      const result = await db.prepare(`UPDATE checkout_orders SET status=?,tracking=? WHERE order_number=? AND status=?`)
        .bind(data.status, tracking, data.number, data.from).run();
      return result.meta?.changes ? reply({ok: true}) : error('訂單已更新，請重新整理',409);
    }
    return error('找不到頁面', 404);
  } catch {
    return error('訂單服務暫時無法使用', 503);
  }
}
