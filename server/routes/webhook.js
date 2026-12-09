import express from 'express';
import { nowIso } from '../db.js';
import { verifyWebhookSignature } from '../lib/mercadopago.js';
import { syncPayment } from '../lib/orders.js';

// Notificações do Mercado Pago. A notificação só diz "o pagamento X mudou";
// o status real é sempre buscado na API do Mercado Pago (syncPayment).
export function webhookRoutes(ctx) {
  const { db, config } = ctx;
  const r = express.Router();

  r.post('/mercadopago', async (req, res) => {
    const topic = req.query.type || req.query.topic || req.body?.type || req.body?.topic || '';
    const dataId = req.query['data.id'] ?? req.query.id ?? req.body?.data?.id ?? '';
    const valid = verifyWebhookSignature({
      secret: config.mp.webhookSecret,
      xSignature: req.get('x-signature'),
      xRequestId: req.get('x-request-id'),
      dataId,
    });
    const log = db.prepare(
      'INSERT INTO webhook_events (received_at, topic, resource_id, signature_valid, result) VALUES (?, ?, ?, ?, ?)'
    );
    if (!valid) {
      log.run(nowIso(), String(topic), String(dataId).slice(0, 64), 0, 'assinatura inválida');
      return res.status(401).json({ error: 'assinatura inválida' });
    }
    if (topic !== 'payment' || !/^\d+$/.test(String(dataId))) {
      log.run(nowIso(), String(topic), String(dataId).slice(0, 64), 1, 'ignorado');
      return res.status(200).json({ ok: true, ignored: true });
    }
    try {
      const r2 = await syncPayment(ctx, String(dataId));
      log.run(nowIso(), 'payment', String(dataId), 1, r2.ignored ? r2.reason : `pedido ${r2.order.id}: ${r2.order.payment_status}`);
      res.status(200).json({ ok: true });
    } catch (e) {
      ctx.log(`webhook: ${e.message}`);
      log.run(nowIso(), 'payment', String(dataId), 1, `erro: ${e.message}`.slice(0, 200));
      // 500 faz o Mercado Pago reenviar a notificação depois.
      res.status(500).json({ error: 'falha temporária' });
    }
  });

  return r;
}
