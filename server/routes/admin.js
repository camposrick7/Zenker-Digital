import express from 'express';
import { getSettings, setSetting, nowIso, tx } from '../db.js';
import { verifyPassword, issueSession, clearSession, isAuthenticated, requireAdmin } from '../lib/auth.js';
import { rateLimit } from '../lib/ratelimit.js';
import { getOrder, getPayments, getProduct, addEvent, refreshOrder } from '../lib/orders.js';
import { parseShippingSettings } from '../lib/shipping.js';
import { UFS, cleanText } from '../lib/validators.js';

const FULFILLMENT = ['waiting_payment', 'to_ship', 'shipped', 'delivered', 'cancelled'];
const FULFILLMENT_LABEL = {
  waiting_payment: 'Aguardando pagamento',
  to_ship: 'A enviar',
  shipped: 'Saiu para entrega',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};

const cents = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 100_000_00 ? n : null;
};

export function adminRoutes(ctx) {
  const { db, config } = ctx;
  const r = express.Router();
  const loginLimiter = rateLimit({ windowMs: 15 * 60_000, max: 8, message: 'Muitas tentativas de login. Aguarde 15 minutos.' });

  r.post('/login', loginLimiter, (req, res) => {
    const { user, password } = req.body ?? {};
    if (user !== config.admin.user || !verifyPassword(password, config)) {
      return res.status(401).json({ error: 'Usuário ou senha incorretos.' });
    }
    loginLimiter.reset(req.ip);
    issueSession(res, config);
    res.json({ ok: true });
  });

  r.post('/logout', (req, res) => {
    clearSession(res);
    res.json({ ok: true });
  });

  r.get('/me', (req, res) => res.json({ authenticated: isAuthenticated(req, config) }));

  r.use(requireAdmin(config));

  r.get('/dashboard', (req, res) => {
    const approved = db
      .prepare(
        `SELECT COUNT(*) AS orders, COALESCE(SUM(total_cents),0) AS total, COALESCE(SUM(subtotal_cents),0) AS products,
                COALESCE(SUM(shipping_cents),0) AS shipping, COALESCE(SUM(quantity),0) AS units
         FROM orders WHERE payment_status = 'approved'`
      )
      .get();
    // Dias no fuso de Brasília (UTC-3)
    const today = db
      .prepare(
        `SELECT COUNT(*) AS orders, COALESCE(SUM(total_cents),0) AS total FROM orders
         WHERE payment_status = 'approved' AND date(paid_at, '-3 hours') = date('now', '-3 hours')`
      )
      .get();
    const daily = db
      .prepare(
        `SELECT date(paid_at, '-3 hours') AS day, COUNT(*) AS orders, SUM(total_cents) AS total, SUM(quantity) AS units
         FROM orders WHERE payment_status = 'approved' AND paid_at >= datetime('now', '-30 days')
         GROUP BY day ORDER BY day`
      )
      .all();
    const byPayment = db.prepare('SELECT payment_status AS status, COUNT(*) AS n FROM orders GROUP BY payment_status').all();
    const byFulfillment = db
      .prepare("SELECT fulfillment_status AS status, COUNT(*) AS n FROM orders WHERE payment_status = 'approved' GROUP BY fulfillment_status")
      .all();
    const byMethod = db
      .prepare(
        "SELECT payment_method AS method, COUNT(*) AS n, SUM(total_cents) AS total FROM orders WHERE payment_status = 'approved' GROUP BY payment_method"
      )
      .all();
    const reserved = db
      .prepare("SELECT COALESCE(SUM(quantity),0) AS n FROM orders WHERE stock_reserved = 1 AND payment_status IN ('awaiting_payment','pending','rejected')")
      .get().n;
    const alerts = db
      .prepare(
        `SELECT e.order_id, e.message, e.created_at FROM order_events e WHERE e.type = 'alert' ORDER BY e.id DESC LIMIT 10`
      )
      .all();
    const p = getProduct(db);
    res.json({
      revenue: {
        totalCents: approved.total,
        productsCents: approved.products,
        shippingCents: approved.shipping,
        orders: approved.orders,
        units: approved.units,
        averageTicketCents: approved.orders ? Math.round(approved.total / approved.orders) : 0,
        todayCents: today.total,
        todayOrders: today.orders,
      },
      daily,
      byPayment,
      byFulfillment,
      byMethod,
      stock: { available: p.stock, reservedInOpenOrders: reserved },
      alerts,
    });
  });

  r.get('/orders', (req, res) => {
    const where = [];
    const args = [];
    const { payment, fulfillment, q } = req.query;
    if (payment) {
      where.push('payment_status = ?');
      args.push(String(payment));
    }
    if (fulfillment) {
      where.push('fulfillment_status = ?');
      args.push(String(fulfillment));
    }
    if (q) {
      where.push('(id LIKE ? OR customer_name LIKE ? OR email LIKE ? OR cpf LIKE ? OR phone LIKE ?)');
      const like = `%${String(q).slice(0, 60)}%`;
      args.push(like, like, like, like, like);
    }
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const per = 30;
    const sqlWhere = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS n FROM orders ${sqlWhere}`).get(...args).n;
    const rows = db
      .prepare(
        `SELECT id, created_at, customer_name, email, phone, city, uf, quantity, total_cents, shipping_cents,
                payment_status, payment_method, fulfillment_status, paid_at
         FROM orders ${sqlWhere} ORDER BY created_at DESC LIMIT ? OFFSET ?`
      )
      .all(...args, per, (page - 1) * per);
    res.json({ total, page, pages: Math.max(1, Math.ceil(total / per)), orders: rows });
  });

  function fullOrder(id) {
    const order = getOrder(db, id);
    if (!order) return null;
    const { access_token, ...rest } = order;
    const payments = getPayments(db, id).map(({ raw, pix_qr_code_base64, ...p }) => {
      let card = null;
      try {
        const j = JSON.parse(raw || '{}');
        card = j.card?.last_four_digits ? { lastFour: j.card.last_four_digits, holder: j.card.cardholder?.name } : null;
        p.date_approved = j.date_approved ?? null;
        p.net_received_cents = j.transaction_details?.net_received_amount != null
          ? Math.round(j.transaction_details.net_received_amount * 100) : null;
      } catch {
        /* ignora */
      }
      return { ...p, card };
    });
    const events = db.prepare('SELECT type, message, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(id);
    return { order: rest, payments, events };
  }

  r.get('/orders/:id', (req, res) => {
    const data = fullOrder(req.params.id);
    if (!data) return res.status(404).json({ error: 'Pedido não encontrado.' });
    res.json(data);
  });

  // Consulta o(s) pagamento(s) diretamente na API do Mercado Pago.
  r.post('/orders/:id/refresh', async (req, res) => {
    const order = getOrder(db, req.params.id);
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
    try {
      await refreshOrder(ctx, order, { force: true });
    } catch (e) {
      return res.status(502).json({ error: `Falha ao consultar o Mercado Pago: ${e.message}` });
    }
    res.json(fullOrder(order.id));
  });

  r.patch('/orders/:id', (req, res) => {
    const order = getOrder(db, req.params.id);
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
    const { fulfillmentStatus, notes } = req.body ?? {};
    if (fulfillmentStatus !== undefined) {
      if (!FULFILLMENT.includes(fulfillmentStatus)) return res.status(400).json({ error: 'Status de entrega inválido.' });
      if (['to_ship', 'shipped', 'delivered'].includes(fulfillmentStatus) && order.payment_status !== 'approved')
        return res.status(409).json({ error: 'Só é possível enviar pedidos com pagamento aprovado.' });
    }
    tx(db, () => {
      const now = nowIso();
      if (fulfillmentStatus !== undefined && fulfillmentStatus !== order.fulfillment_status) {
        db.prepare(
          `UPDATE orders SET fulfillment_status = ?, updated_at = ?,
             shipped_at = CASE WHEN ? = 'shipped' THEN ? ELSE shipped_at END,
             delivered_at = CASE WHEN ? = 'delivered' THEN ? ELSE delivered_at END
           WHERE id = ?`
        ).run(fulfillmentStatus, now, fulfillmentStatus, now, fulfillmentStatus, now, order.id);
        addEvent(db, order.id, 'fulfillment', `Entrega: ${FULFILLMENT_LABEL[fulfillmentStatus]} (alterado no painel).`);
      }
      if (notes !== undefined) {
        db.prepare('UPDATE orders SET admin_notes = ?, updated_at = ? WHERE id = ?').run(
          String(notes).slice(0, 2000),
          now,
          order.id
        );
      }
    });
    res.json(fullOrder(order.id));
  });

  r.get('/payments', (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const per = 40;
    const status = req.query.status ? String(req.query.status) : null;
    const where = status ? 'WHERE p.status = ?' : '';
    const args = status ? [status] : [];
    const total = db.prepare(`SELECT COUNT(*) AS n FROM payments p ${where}`).get(...args).n;
    const rows = db
      .prepare(
        `SELECT p.mp_payment_id, p.order_id, p.method, p.payment_method_id, p.status, p.status_detail, p.amount_cents,
                p.installments, p.created_at, p.updated_at, o.customer_name
         FROM payments p JOIN orders o ON o.id = p.order_id ${where}
         ORDER BY p.id DESC LIMIT ? OFFSET ?`
      )
      .all(...args, per, (page - 1) * per);
    res.json({ total, page, pages: Math.max(1, Math.ceil(total / per)), payments: rows });
  });

  r.get('/product', (req, res) => res.json({ product: getProduct(db) }));

  r.put('/product', (req, res) => {
    const p = getProduct(db);
    const b = req.body ?? {};
    const price = b.priceCents !== undefined ? cents(b.priceCents) : p.price_cents;
    const original = b.originalPriceCents !== undefined ? cents(b.originalPriceCents) : p.original_price_cents;
    const stock = b.stock !== undefined ? Number(b.stock) : p.stock;
    const active = b.active !== undefined ? (b.active ? 1 : 0) : p.active;
    const description = b.description !== undefined ? String(b.description).slice(0, 1000).trim() : p.description;
    const image = b.image !== undefined ? String(b.image).trim() : p.image;
    if (price === null || price < 100) return res.status(400).json({ error: 'Preço promocional inválido (mínimo R$ 1,00).' });
    if (original === null) return res.status(400).json({ error: 'Preço original inválido.' });
    if (original !== 0 && original < price)
      return res.status(400).json({ error: 'O preço original deve ser maior ou igual ao promocional (ou 0 para ocultar).' });
    if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) return res.status(400).json({ error: 'Estoque inválido.' });
    if (!/^(\/img\/[\w.-]+|https:\/\/[^\s"'<>]+)$/.test(image)) return res.status(400).json({ error: 'Imagem inválida.' });
    db.prepare(
      `UPDATE products SET price_cents = ?, original_price_cents = ?, stock = ?, active = ?, description = ?, image = ?, updated_at = ? WHERE id = ?`
    ).run(price, original, stock, active, description, image, nowIso(), p.id);
    ctx.log(`Produto atualizado no painel: preço ${price}, original ${original}, estoque ${stock}, ativo ${active}`);
    res.json({ product: getProduct(db) });
  });

  r.get('/shipping', (req, res) => res.json({ shipping: parseShippingSettings(getSettings(db)), ufs: UFS }));

  r.put('/shipping', (req, res) => {
    const b = req.body ?? {};
    const mode = b.mode === 'by_uf' ? 'by_uf' : 'fixed';
    const fixed = cents(b.fixedCents);
    const free = cents(b.freeAboveCents ?? 0);
    const extra = cents(b.perExtraUnitCents ?? 0);
    if (fixed === null || free === null || extra === null) return res.status(400).json({ error: 'Valores de frete inválidos.' });
    const table = {};
    for (const [uf, v] of Object.entries(b.ufTable ?? {})) {
      if (!UFS.includes(uf)) continue;
      if (v === '' || v === null) continue;
      const c = cents(v);
      if (c === null) return res.status(400).json({ error: `Frete inválido para ${uf}.` });
      table[uf] = c;
    }
    const allowed = (Array.isArray(b.allowedUfs) ? b.allowedUfs : []).filter((u) => UFS.includes(u));
    setSetting(db, 'shipping_mode', mode);
    setSetting(db, 'shipping_fixed_cents', fixed);
    setSetting(db, 'shipping_free_above_cents', free);
    setSetting(db, 'shipping_per_extra_unit_cents', extra);
    setSetting(db, 'shipping_uf_table', JSON.stringify(table));
    setSetting(db, 'shipping_allowed_ufs', allowed.join(','));
    setSetting(db, 'shipping_eta_text', cleanText(b.etaText ?? '', 200));
    res.json({ shipping: parseShippingSettings(getSettings(db)) });
  });

  r.get('/webhooks', (req, res) => {
    res.json({ events: db.prepare('SELECT * FROM webhook_events ORDER BY id DESC LIMIT 50').all() });
  });

  return r;
}
