import crypto from 'node:crypto';
import { tx, nowIso, getSettings } from '../db.js';
import { quoteShipping } from './shipping.js';
import { mapMpStatus, mpDate, MpError } from './mercadopago.js';

export class OrderError extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    Object.assign(this, extra);
  }
}

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newOrderId() {
  const bytes = crypto.randomBytes(8);
  let s = '';
  for (const b of bytes) s += ID_ALPHABET[b % ID_ALPHABET.length];
  return `DE-${s}`;
}

export function getProduct(db) {
  return db.prepare('SELECT * FROM products ORDER BY id LIMIT 1').get();
}

export function getOrder(db, id) {
  return db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
}

export function getPayments(db, orderId) {
  return db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id').all(orderId);
}

export function addEvent(db, orderId, type, message) {
  db.prepare('INSERT INTO order_events (order_id, type, message, created_at) VALUES (?, ?, ?, ?)').run(
    orderId,
    type,
    message,
    nowIso()
  );
}

/** Confere o token de acesso do cliente ao pedido (comparação em tempo constante). */
export function getOrderForCustomer(db, id, token) {
  const order = typeof id === 'string' ? getOrder(db, id) : null;
  if (!order || typeof token !== 'string') return null;
  const a = Buffer.from(order.access_token);
  const b = Buffer.from(token);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return order;
}

function releaseStock(db, order, reason) {
  if (!order.stock_reserved) return;
  db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(order.quantity, order.product_id);
  db.prepare('UPDATE orders SET stock_reserved = 0 WHERE id = ?').run(order.id);
  addEvent(db, order.id, 'stock', `${order.quantity} unidade(s) devolvida(s) ao estoque (${reason}).`);
}

function tryReserveStock(db, order) {
  if (order.stock_reserved) return true;
  const r = db
    .prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?')
    .run(order.quantity, order.product_id, order.quantity);
  if (r.changes === 1) {
    db.prepare('UPDATE orders SET stock_reserved = 1 WHERE id = ?').run(order.id);
    addEvent(db, order.id, 'stock', `${order.quantity} unidade(s) reservada(s) no estoque.`);
    return true;
  }
  return false;
}

/** Cria o pedido: preço, frete e estoque são definidos aqui, no servidor. */
export function createOrder(db, config, data, { cepVerified }) {
  return tx(db, () => {
    const product = getProduct(db);
    if (!product || !product.active) throw new OrderError('Produto indisponível no momento.', 409);
    if (product.stock < data.quantity) {
      throw new OrderError(
        product.stock > 0
          ? `Temos apenas ${product.stock} unidade(s) disponível(is).`
          : 'Produto esgotado no momento.',
        409,
        { field: 'quantity', available: product.stock }
      );
    }
    const subtotal = product.price_cents * data.quantity;
    const ship = quoteShipping(getSettings(db), {
      uf: data.address.uf,
      subtotalCents: subtotal,
      quantity: data.quantity,
    });
    if (!ship.available) throw new OrderError(ship.message, 422, { field: 'cep' });

    const id = newOrderId();
    const token = crypto.randomBytes(24).toString('hex');
    const now = new Date();
    const expires = new Date(now.getTime() + config.orderTtlMinutes * 60_000);
    const c = data.customer;
    const a = data.address;
    db.prepare(
      `INSERT INTO orders (id, access_token, created_at, updated_at, expires_at, customer_name, email, phone, cpf,
        cep, street, number, complement, neighborhood, city, uf, reference, cep_verified,
        product_id, product_name, unit_price_cents, quantity, subtotal_cents, shipping_cents, total_cents)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id, token, now.toISOString(), now.toISOString(), expires.toISOString(), c.name, c.email, c.phone, c.cpf,
      a.cep, a.street, a.number, a.complement, a.neighborhood, a.city, a.uf, a.reference, cepVerified ? 1 : 0,
      product.id, product.name, product.price_cents, data.quantity, subtotal, ship.shippingCents, subtotal + ship.shippingCents
    );
    addEvent(db, id, 'created', `Pedido criado: ${data.quantity}x ${product.name}.`);
    const order = getOrder(db, id);
    if (!tryReserveStock(db, order)) throw new OrderError('Produto esgotado no momento.', 409);
    return getOrder(db, id);
  });
}

/** Dados do pedido que podem ser mostrados ao cliente (sem CPF completo, sem token). */
export function publicOrderView(db, order) {
  const payments = getPayments(db, order.id);
  const last = payments[payments.length - 1];
  const pix = [...payments].reverse().find((p) => p.method === 'pix' && p.status === 'pending');
  const settings = getSettings(db);
  return {
    id: order.id,
    createdAt: order.created_at,
    expiresAt: order.expires_at,
    paymentStatus: order.payment_status,
    paymentMethod: order.payment_method,
    fulfillmentStatus: order.fulfillment_status,
    paidAt: order.paid_at,
    customer: { name: order.customer_name, email: order.email },
    address: {
      cep: order.cep,
      street: order.street,
      number: order.number,
      complement: order.complement,
      neighborhood: order.neighborhood,
      city: order.city,
      uf: order.uf,
    },
    item: { name: order.product_name, unitPriceCents: order.unit_price_cents, quantity: order.quantity },
    subtotalCents: order.subtotal_cents,
    shippingCents: order.shipping_cents,
    totalCents: order.total_cents,
    shippingEta: settings.shipping_eta_text,
    lastPayment: last ? { method: last.method, status: last.status, statusDetail: last.status_detail } : null,
    pix: pix
      ? {
          qrCode: pix.pix_qr_code,
          qrCodeBase64: pix.pix_qr_code_base64,
          ticketUrl: pix.pix_ticket_url,
          expiresAt: pix.pix_expires_at,
        }
      : null,
  };
}

function assertPayable(order) {
  if (order.payment_status === 'approved') throw new OrderError('Este pedido já está pago.', 409);
  if (['expired', 'cancelled', 'refunded', 'review'].includes(order.payment_status))
    throw new OrderError('Este pedido não pode mais ser pago. Faça um novo pedido.', 409);
  if (new Date(order.expires_at) < new Date())
    throw new OrderError('O prazo para pagamento deste pedido expirou. Faça um novo pedido.', 409);
  if (!order.stock_reserved) throw new OrderError('Produto esgotado no momento.', 409);
}

function splitName(full) {
  const parts = full.trim().split(/\s+/);
  return { first: parts[0], last: parts.slice(1).join(' ') || parts[0] };
}

function basePayload(ctx, order) {
  const { config } = ctx;
  const p = {
    transaction_amount: order.total_cents / 100,
    description: `${order.quantity}x ${order.product_name} - ${config.storeName}`,
    external_reference: order.id,
    statement_descriptor: config.mp.statementDescriptor,
    metadata: { order_id: order.id },
    additional_info: {
      items: [
        {
          id: String(order.product_id),
          title: order.product_name,
          quantity: order.quantity,
          unit_price: order.unit_price_cents / 100,
        },
      ],
      shipments: {
        receiver_address: {
          zip_code: order.cep,
          street_name: order.street,
          street_number: order.number,
          city_name: order.city,
          state_name: order.uf,
        },
      },
    },
  };
  const url = config.publicUrl;
  if (url.startsWith('https://') || config.mp.mode === 'mock') {
    p.notification_url = `${url}/api/webhooks/mercadopago`;
  }
  return p;
}

function savePayment(db, orderId, mp, method) {
  const now = nowIso();
  const tdata = mp.point_of_interaction?.transaction_data ?? {};
  const existing = db.prepare('SELECT id FROM payments WHERE mp_payment_id = ?').get(String(mp.id));
  const amountCents = Math.round(Number(mp.transaction_amount) * 100);
  if (existing) {
    db.prepare(
      `UPDATE payments SET status = ?, status_detail = ?, amount_cents = ?, raw = ?, updated_at = ?,
         pix_qr_code = COALESCE(?, pix_qr_code), pix_qr_code_base64 = COALESCE(?, pix_qr_code_base64),
         pix_ticket_url = COALESCE(?, pix_ticket_url)
       WHERE id = ?`
    ).run(
      mp.status, mp.status_detail ?? null, amountCents, JSON.stringify(mp), now,
      tdata.qr_code ?? null, tdata.qr_code_base64 ?? null, tdata.ticket_url ?? null, existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO payments (order_id, mp_payment_id, method, payment_method_id, status, status_detail, amount_cents,
         installments, pix_qr_code, pix_qr_code_base64, pix_ticket_url, pix_expires_at, raw, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      orderId, String(mp.id), method, mp.payment_method_id ?? null, mp.status, mp.status_detail ?? null, amountCents,
      mp.installments ?? null, tdata.qr_code ?? null, tdata.qr_code_base64 ?? null, tdata.ticket_url ?? null,
      mp.date_of_expiration ?? null, JSON.stringify(mp), now, now
    );
  }
}

/**
 * Recalcula o status do pedido a partir dos pagamentos registrados (que vieram da API do Mercado Pago).
 * Deve ser chamado dentro de uma transação.
 */
function recomputeOrder(db, orderId) {
  const order = getOrder(db, orderId);
  const payments = getPayments(db, orderId);
  const now = nowIso();

  const valid = (p) => {
    const raw = JSON.parse(p.raw || '{}');
    return (
      p.amount_cents === order.total_cents &&
      (raw.currency_id ?? 'BRL') === 'BRL' &&
      String(raw.external_reference ?? order.id) === order.id
    );
  };
  const approved = payments.filter((p) => p.status === 'approved');
  const approvedValid = approved.filter(valid);
  let next;
  if (approvedValid.length) next = 'approved';
  else if (approved.length) next = 'review';
  else if (payments.some((p) => p.status === 'refunded' || p.status === 'charged_back')) next = 'refunded';
  else if (payments.some((p) => ['pending', 'in_process', 'authorized', 'in_mediation'].includes(p.status))) next = 'pending';
  else if (payments.length && payments[payments.length - 1].status === 'rejected') next = 'rejected';
  else if (payments.length && payments.every((p) => p.status === 'cancelled') && new Date(order.expires_at) < new Date())
    next = 'expired';
  else next = order.payment_status === 'expired' ? 'expired' : 'awaiting_payment';

  if (next === order.payment_status) return order;
  const prev = order.payment_status;

  if (next === 'approved') {
    const p = approvedValid[0];
    db.prepare(
      `UPDATE orders SET payment_status = 'approved', payment_method = ?, mp_payment_id = ?, paid_at = COALESCE(paid_at, ?),
         fulfillment_status = CASE WHEN fulfillment_status IN ('waiting_payment','cancelled') THEN 'to_ship' ELSE fulfillment_status END,
         updated_at = ? WHERE id = ?`
    ).run(p.method, p.mp_payment_id, now, now, orderId);
    addEvent(db, orderId, 'payment', `Pagamento aprovado pelo Mercado Pago (#${p.mp_payment_id}, ${p.method}).`);
    if (approvedValid.length > 1)
      addEvent(db, orderId, 'alert', `Atenção: ${approvedValid.length} pagamentos aprovados para o mesmo pedido. Estorne o excedente.`);
    if (!tryReserveStock(db, getOrder(db, orderId))) {
      addEvent(db, orderId, 'alert', 'Pagamento aprovado, mas o estoque está insuficiente. Verifique o estoque ou estorne.');
    }
  } else {
    db.prepare('UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?').run(next, now, orderId);
    const labels = {
      pending: 'Pagamento em análise/pendente no Mercado Pago.',
      rejected: 'Pagamento recusado. O cliente pode tentar novamente.',
      expired: 'Pagamento expirado/cancelado.',
      refunded: 'Pagamento estornado/devolvido.',
      review: 'Pagamento aprovado com valor ou referência divergente: pedido em revisão (não liberar).',
      awaiting_payment: 'Aguardando pagamento.',
    };
    addEvent(db, orderId, next === 'review' ? 'alert' : 'payment', labels[next] ?? next);
    if (next === 'expired' || (next === 'refunded' && !['shipped', 'delivered'].includes(order.fulfillment_status))) {
      releaseStock(db, getOrder(db, orderId), next === 'expired' ? 'pagamento expirado' : 'estorno');
      db.prepare("UPDATE orders SET fulfillment_status = 'cancelled' WHERE id = ?").run(orderId);
    }
    if (prev === 'approved' && next !== 'refunded') {
      addEvent(db, orderId, 'alert', `Status mudou de aprovado para ${next}. Verifique no Mercado Pago.`);
    }
  }
  return getOrder(db, orderId);
}

/** Busca o pagamento na API do Mercado Pago (fonte da verdade) e atualiza o pedido. */
export async function syncPayment(ctx, mpPaymentId) {
  const { db, mp } = ctx;
  const payment = await mp.getPayment(mpPaymentId);
  const orderId = String(payment.external_reference ?? '');
  const order = getOrder(db, orderId);
  if (!order) return { ignored: true, reason: 'pedido não encontrado', payment };
  const method = payment.payment_method_id === 'pix' ? 'pix' : 'card';
  const updated = tx(db, () => {
    savePayment(db, order.id, payment, method);
    db.prepare('UPDATE orders SET last_mp_check_at = ? WHERE id = ?').run(nowIso(), order.id);
    return recomputeOrder(db, order.id);
  });
  return { order: updated, payment };
}

/** Reconsulta no Mercado Pago os pagamentos em aberto de um pedido. */
export async function refreshOrder(ctx, order, { force = false, minIntervalMs = 10_000 } = {}) {
  if (!force && order.last_mp_check_at && Date.now() - new Date(order.last_mp_check_at).getTime() < minIntervalMs)
    return order;
  const open = getPayments(ctx.db, order.id).filter((p) =>
    force ? true : ['pending', 'in_process', 'authorized', 'in_mediation'].includes(p.status)
  );
  ctx.db.prepare('UPDATE orders SET last_mp_check_at = ? WHERE id = ?').run(nowIso(), order.id);
  for (const p of open) {
    try {
      await syncPayment(ctx, p.mp_payment_id);
    } catch (e) {
      ctx.log?.(`Falha ao consultar pagamento ${p.mp_payment_id}: ${e.message}`);
    }
  }
  return getOrder(ctx.db, order.id);
}

async function cancelOpenPix(ctx, order) {
  const open = getPayments(ctx.db, order.id).filter((p) => p.method === 'pix' && p.status === 'pending');
  for (const p of open) {
    try {
      await ctx.mp.cancelPayment(p.mp_payment_id);
    } catch {
      /* pode já ter sido pago: a sincronização abaixo decide */
    }
    await syncPayment(ctx, p.mp_payment_id);
  }
}

export async function payWithPix(ctx, order) {
  const { db, config, mp } = ctx;
  assertPayable(order);
  if (order.payment_status === 'pending') {
    const pending = getPayments(db, order.id).filter((p) => p.status !== 'cancelled' && p.status !== 'rejected');
    const pix = pending.find((p) => p.method === 'pix' && p.status === 'pending');
    if (pix && (!pix.pix_expires_at || new Date(pix.pix_expires_at) > new Date())) return getOrder(db, order.id);
    if (pending.some((p) => p.method === 'card'))
      throw new OrderError('Já existe um pagamento com cartão em análise para este pedido.', 409);
  }
  const { first, last } = splitName(order.customer_name);
  const expiresAt = new Date(Date.now() + config.pixTtlMinutes * 60_000);
  const payload = {
    ...basePayload(ctx, order),
    payment_method_id: 'pix',
    date_of_expiration: mpDate(expiresAt),
    payer: {
      email: order.email,
      first_name: first,
      last_name: last,
      identification: { type: 'CPF', number: order.cpf },
    },
  };
  const attempt = getPayments(db, order.id).length + 1;
  const res = await mp.createPayment(payload, `${order.id}-pix-${attempt}-${crypto.randomUUID()}`);
  tx(db, () => {
    savePayment(db, order.id, res, 'pix');
    // o pedido não expira antes do PIX
    const minExpiry = new Date(expiresAt.getTime() + 5 * 60_000).toISOString();
    db.prepare("UPDATE orders SET payment_method = 'pix', expires_at = MAX(expires_at, ?) WHERE id = ?").run(minExpiry, order.id);
    addEvent(db, order.id, 'payment', `PIX gerado no Mercado Pago (#${res.id}).`);
    recomputeOrder(db, order.id);
  });
  return getOrder(db, order.id);
}

export async function payWithCard(ctx, order, card) {
  const { db, config, mp } = ctx;
  assertPayable(order);
  if (getPayments(db, order.id).some((p) => p.method === 'card' && ['pending', 'in_process', 'authorized'].includes(p.status)))
    throw new OrderError('Já existe um pagamento com cartão em análise para este pedido.', 409);

  const token = typeof card?.token === 'string' ? card.token.trim() : '';
  const paymentMethodId = typeof card?.payment_method_id === 'string' ? card.payment_method_id.trim() : '';
  const installments = Number(card?.installments);
  if (!token || token.length > 200) throw new OrderError('Dados do cartão inválidos.');
  if (!/^[a-z_]{2,30}$/.test(paymentMethodId) || paymentMethodId === 'pix') throw new OrderError('Bandeira inválida.');
  if (!Number.isInteger(installments) || installments < 1 || installments > config.mp.maxInstallments)
    throw new OrderError('Número de parcelas inválido.');

  // Evita cobrança dupla: cancela um PIX em aberto antes de cobrar no cartão.
  await cancelOpenPix(ctx, order);
  order = getOrder(db, order.id);
  if (order.payment_status === 'approved') return order;

  const idType = card?.payer?.identification?.type === 'CNPJ' ? 'CNPJ' : 'CPF';
  const idNumber = String(card?.payer?.identification?.number ?? '').replace(/\D/g, '') || order.cpf;
  const payload = {
    ...basePayload(ctx, order),
    token,
    installments,
    payment_method_id: paymentMethodId,
    payer: { email: order.email, identification: { type: idType, number: idNumber } },
  };
  if (card.issuer_id != null && /^\d+$/.test(String(card.issuer_id))) payload.issuer_id = Number(card.issuer_id);

  let res;
  try {
    res = await mp.createPayment(payload, `${order.id}-card-${crypto.randomUUID()}`);
  } catch (e) {
    if (e instanceof MpError && e.status >= 400 && e.status < 500) {
      addEvent(db, order.id, 'payment', `Cartão não processado: ${e.message}`);
      throw new OrderError('Não foi possível processar o cartão. Confira os dados e tente novamente.', 422);
    }
    throw e;
  }
  tx(db, () => {
    savePayment(db, order.id, res, 'card');
    db.prepare("UPDATE orders SET payment_method = 'card' WHERE id = ?").run(order.id);
    addEvent(db, order.id, 'payment', `Tentativa com cartão (#${res.id}): ${res.status} / ${res.status_detail ?? ''}.`);
    // cartão em análise pode levar até 2 dias: mantém a reserva
    if (['in_process', 'pending'].includes(res.status)) {
      const ext = new Date(Date.now() + 3 * 86400_000).toISOString();
      db.prepare('UPDATE orders SET expires_at = MAX(expires_at, ?) WHERE id = ?').run(ext, order.id);
    }
    recomputeOrder(db, order.id);
  });
  return { order: getOrder(db, order.id), statusDetail: res.status_detail };
}

/** Expira pedidos sem pagamento após o prazo e devolve o estoque. Reconsulta o MP antes. */
export async function sweepExpired(ctx) {
  const { db } = ctx;
  const due = db
    .prepare("SELECT * FROM orders WHERE payment_status IN ('awaiting_payment','rejected','pending') AND expires_at < ?")
    .all(nowIso());
  let expired = 0;
  for (const o of due) {
    let order = o;
    if (getPayments(db, o.id).length) {
      try {
        order = await refreshOrder(ctx, o, { force: true });
      } catch (e) {
        ctx.log?.(`sweep: ${e.message}`);
        continue;
      }
    }
    if (['awaiting_payment', 'rejected'].includes(order.payment_status) ||
        (order.payment_status === 'pending' && new Date(order.expires_at) < new Date())) {
      // PIX ainda pendente após o prazo: tenta cancelar no MP antes de liberar o estoque
      if (order.payment_status === 'pending') {
        await cancelOpenPix(ctx, order).catch(() => {});
        order = getOrder(db, order.id);
        if (order.payment_status !== 'awaiting_payment' && order.payment_status !== 'rejected') continue;
      }
      tx(db, () => {
        const cur = getOrder(db, order.id);
        if (!['awaiting_payment', 'rejected'].includes(cur.payment_status)) return;
        db.prepare("UPDATE orders SET payment_status = 'expired', fulfillment_status = 'cancelled', updated_at = ? WHERE id = ?").run(
          nowIso(),
          cur.id
        );
        addEvent(db, cur.id, 'payment', 'Prazo de pagamento encerrado; pedido expirado.');
        releaseStock(db, cur, 'pedido expirado');
      });
      expired++;
    }
  }
  return expired;
}

export function quoteFor(db, { uf, quantity }) {
  const product = getProduct(db);
  const subtotal = product.price_cents * quantity;
  const ship = quoteShipping(getSettings(db), { uf, subtotalCents: subtotal, quantity });
  return {
    available: ship.available,
    message: ship.message,
    free: ship.free,
    subtotalCents: subtotal,
    shippingCents: ship.shippingCents,
    totalCents: subtotal + ship.shippingCents,
  };
}
