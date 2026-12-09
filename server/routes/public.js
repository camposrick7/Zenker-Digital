import express from 'express';
import { getSettings } from '../db.js';
import { parseShippingSettings } from '../lib/shipping.js';
import { lookupCep, CepNotFoundError, CepServiceError } from '../lib/viacep.js';
import { validateCheckout, isValidCep, onlyDigits } from '../lib/validators.js';
import {
  OrderError, createOrder, getProduct, getOrderForCustomer, publicOrderView,
  payWithPix, payWithCard, refreshOrder, quoteFor,
} from '../lib/orders.js';
import { MpError } from '../lib/mercadopago.js';
import { rateLimit } from '../lib/ratelimit.js';

export function publicRoutes(ctx) {
  const { db, config } = ctx;
  const r = express.Router();
  const orderLimiter = rateLimit({ windowMs: 10 * 60_000, max: 20 });
  const payLimiter = rateLimit({ windowMs: 10 * 60_000, max: 30 });
  const cepLimiter = rateLimit({ windowMs: 60_000, max: 40 });

  r.get('/config', (req, res) => {
    const p = getProduct(db);
    const ship = parseShippingSettings(getSettings(db));
    res.json({
      storeName: config.storeName,
      mp: {
        publicKey: config.mp.mode === 'mock' ? 'MOCK' : config.mp.publicKey,
        mock: config.mp.mode === 'mock',
        mockBase: config.mp.mode === 'mock' ? config.mp.apiBase : undefined,
        maxInstallments: config.mp.maxInstallments,
      },
      maxQtyPerOrder: Math.min(config.maxQtyPerOrder, Math.max(0, p.stock)),
      product: {
        id: p.id,
        name: p.name,
        description: p.description,
        image: p.image,
        priceCents: p.price_cents,
        originalPriceCents: p.original_price_cents,
        available: p.active === 1 && p.stock > 0,
        lowStock: p.stock > 0 && p.stock <= 10 ? p.stock : null,
      },
      shipping: {
        freeAboveCents: ship.freeAboveCents,
        allowedUfs: ship.allowedUfs,
        etaText: ship.etaText,
      },
    });
  });

  // CEP: consulta ViaCEP e já devolve o frete calculado para a quantidade informada.
  r.get('/cep/:cep', cepLimiter, async (req, res) => {
    const cep = onlyDigits(req.params.cep);
    if (!isValidCep(cep)) return res.status(400).json({ error: 'CEP inválido.' });
    const quantity = Math.min(config.maxQtyPerOrder, Math.max(1, Number.parseInt(req.query.qty, 10) || 1));
    try {
      const address = await lookupCep(config.viacepBase, cep);
      res.json({ address, quote: quoteFor(db, { uf: address.uf, quantity }) });
    } catch (e) {
      if (e instanceof CepNotFoundError) return res.status(404).json({ error: 'CEP não encontrado. Confira o número.' });
      if (e instanceof CepServiceError)
        return res.status(503).json({ error: 'Não foi possível consultar o CEP agora. Preencha o endereço manualmente.', manual: true });
      throw e;
    }
  });

  r.post('/shipping/quote', cepLimiter, (req, res) => {
    const uf = String(req.body?.uf ?? '').toUpperCase();
    const quantity = Math.min(config.maxQtyPerOrder, Math.max(1, Number.parseInt(req.body?.quantity, 10) || 1));
    if (!/^[A-Z]{2}$/.test(uf)) return res.status(400).json({ error: 'UF inválida.' });
    res.json({ quote: quoteFor(db, { uf, quantity }) });
  });

  r.post('/orders', orderLimiter, async (req, res) => {
    const v = validateCheckout(req.body, { maxQty: config.maxQtyPerOrder });
    if (!v.ok) return res.status(422).json({ error: 'Confira os campos destacados.', fields: v.errors });

    // Confirma o CEP no ViaCEP: a UF usada no frete precisa ser a do CEP.
    let cepVerified = false;
    try {
      const info = await lookupCep(config.viacepBase, v.data.address.cep);
      if (info.uf !== v.data.address.uf)
        return res.status(422).json({ error: 'O estado não corresponde ao CEP.', fields: { uf: `O CEP informado é de ${info.uf}.` } });
      if (info.city && info.city.toLowerCase() !== v.data.address.city.toLowerCase()) v.data.address.city = info.city;
      cepVerified = true;
    } catch (e) {
      if (e instanceof CepNotFoundError)
        return res.status(422).json({ error: 'CEP não encontrado.', fields: { cep: 'CEP não encontrado. Confira o número.' } });
      if (!(e instanceof CepServiceError)) throw e;
      ctx.log(`ViaCEP indisponível ao criar pedido; endereço aceito com validação local: ${e.message}`);
    }

    try {
      const order = createOrder(db, config, v.data, { cepVerified });
      res.status(201).json({ orderId: order.id, accessToken: order.access_token, order: publicOrderView(db, order) });
    } catch (e) {
      if (e instanceof OrderError)
        return res.status(e.status).json({ error: e.message, fields: e.field ? { [e.field]: e.message } : undefined, available: e.available });
      throw e;
    }
  });

  function loadOrder(req, res) {
    const token = req.get('x-order-token') || req.query.t || req.body?.accessToken;
    const order = getOrderForCustomer(db, req.params.id, token);
    if (!order) res.status(404).json({ error: 'Pedido não encontrado.' });
    return order;
  }

  r.get('/orders/:id', async (req, res) => {
    let order = loadOrder(req, res);
    if (!order) return;
    if (order.payment_status === 'pending') {
      try {
        order = await refreshOrder(ctx, order);
      } catch (e) {
        ctx.log(`refresh: ${e.message}`);
      }
    }
    res.json({ order: publicOrderView(db, order) });
  });

  async function handlePay(req, res, fn) {
    const order = loadOrder(req, res);
    if (!order) return;
    try {
      const result = await fn(order);
      const o = result.order ?? result;
      res.json({ order: publicOrderView(db, o), statusDetail: result.statusDetail });
    } catch (e) {
      if (e instanceof OrderError) return res.status(e.status).json({ error: e.message });
      if (e instanceof MpError) {
        ctx.log(`Mercado Pago: ${e.message} ${JSON.stringify(e.body ?? {})}`);
        return res.status(502).json({ error: 'O Mercado Pago não respondeu como esperado. Tente novamente em instantes.' });
      }
      throw e;
    }
  }

  r.post('/orders/:id/pay/pix', payLimiter, (req, res) => handlePay(req, res, (o) => payWithPix(ctx, o)));
  r.post('/orders/:id/pay/card', payLimiter, (req, res) => handlePay(req, res, (o) => payWithCard(ctx, o, req.body?.card)));

  return r;
}
