// Simulador da API de Pagamentos do Mercado Pago, usado nos testes automatizados e no modo de demonstração local.
// Reproduz o contrato real: POST/GET/PUT /v1/payments, cartões de teste (titular APRO/OTHE/CONT/FUND)
// e notificações de webhook assinadas com x-signature (HMAC-SHA256).
import http from 'node:http';
import crypto from 'node:crypto';

const CARD_RESULTS = {
  APRO: ['approved', 'accredited'],
  OTHE: ['rejected', 'cc_rejected_other_reason'],
  FUND: ['rejected', 'cc_rejected_insufficient_amount'],
  CONT: ['in_process', 'pending_contingency'],
};

export function startMpMock({ webhookSecret, accessToken = 'TEST-mock-token', port = 0 } = {}) {
  const payments = new Map();
  const tokens = new Map();
  const idem = new Map();
  const deliveries = [];
  let nextId = 1_300_000_000;

  function json(res, status, body) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end(JSON.stringify(body));
  }

  async function notify(p) {
    if (!p.notification_url) return;
    const ts = String(Date.now());
    const requestId = crypto.randomUUID();
    const manifest = `id:${p.id};request-id:${requestId};ts:${ts};`;
    const v1 = crypto.createHmac('sha256', webhookSecret).update(manifest).digest('hex');
    const url = `${p.notification_url}?data.id=${p.id}&type=payment`;
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId },
        body: JSON.stringify({ action: 'payment.updated', type: 'payment', data: { id: String(p.id) } }),
      });
      deliveries.push({ id: p.id, status: r.status });
    } catch (e) {
      deliveries.push({ id: p.id, error: e.message });
    }
  }

  function setStatus(p, status, detail) {
    p.status = status;
    p.status_detail = detail;
    p.date_last_updated = new Date().toISOString();
    if (status === 'approved') {
      p.date_approved = p.date_last_updated;
      p.transaction_details = { ...p.transaction_details, net_received_amount: +(p.transaction_amount * 0.99).toFixed(2) };
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const chunk of req) body += chunk;
    const data = body ? JSON.parse(body) : {};

    if (req.method === 'OPTIONS') return json(res, 204, {});

    // Tokenização de cartão (no MP real é feita pelo MercadoPago.js no navegador)
    if (req.method === 'POST' && url.pathname === '/v1/card_tokens') {
      const name = String(data.cardholder?.name ?? '').toUpperCase().trim();
      const num = String(data.card_number ?? '').replace(/\D/g, '');
      if (num.length < 13) return json(res, 400, { message: 'invalid card_number' });
      const id = crypto.randomBytes(16).toString('hex');
      tokens.set(id, { name, lastFour: num.slice(-4), used: false });
      return json(res, 201, { id, last_four_digits: num.slice(-4) });
    }

    // Rotas de controle do simulador
    if (url.pathname.startsWith('/__mock/')) {
      const m = url.pathname.match(/^\/__mock\/payments\/(\d+)\/status$/);
      if (req.method === 'POST' && m) {
        const p = payments.get(m[1]);
        if (!p) return json(res, 404, { message: 'not found' });
        setStatus(p, data.status, data.status_detail ?? data.status);
        if (data.notify !== false) await notify(p);
        return json(res, 200, p);
      }
      if (req.method === 'GET' && url.pathname === '/__mock/state')
        return json(res, 200, { payments: [...payments.values()], deliveries });
      return json(res, 404, {});
    }

    if (req.headers.authorization !== `Bearer ${accessToken}`) return json(res, 401, { message: 'invalid access token' });

    if (req.method === 'POST' && url.pathname === '/v1/payments') {
      const key = req.headers['x-idempotency-key'];
      if (key && idem.has(key)) return json(res, 201, payments.get(idem.get(key)));
      if (!(data.transaction_amount > 0)) return json(res, 400, { message: 'transaction_amount invalid' });
      if (!data.payer?.email) return json(res, 400, { message: 'payer.email required' });
      const id = String(nextId++);
      const now = new Date().toISOString();
      const p = {
        id: Number(id),
        status: 'pending',
        status_detail: 'pending_waiting_transfer',
        currency_id: 'BRL',
        transaction_amount: data.transaction_amount,
        external_reference: data.external_reference,
        description: data.description,
        payment_method_id: data.payment_method_id,
        installments: data.installments ?? 1,
        notification_url: data.notification_url,
        date_created: now,
        date_last_updated: now,
        date_of_expiration: data.date_of_expiration ?? null,
        payer: data.payer,
        transaction_details: {},
      };
      if (data.payment_method_id === 'pix') {
        if (!data.payer?.identification?.number) return json(res, 400, { message: 'payer.identification required' });
        const code = `00020126580014br.gov.bcb.pix0136mock-${id}520400005303986540${data.transaction_amount.toFixed(2)}5802BR6304ABCD`;
        p.point_of_interaction = {
          type: 'PIX',
          transaction_data: {
            qr_code: code,
            qr_code_base64:
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            ticket_url: `https://www.mercadopago.com.br/payments/${id}/ticket?mock=1`,
          },
        };
      } else {
        const t = tokens.get(data.token);
        if (!t || t.used) return json(res, 400, { message: 'invalid card token', cause: [{ code: 2006 }] });
        t.used = true;
        const [status, detail] = CARD_RESULTS[t.name.split(' ')[0]] ?? CARD_RESULTS.APRO;
        setStatus(p, status, detail);
        p.card = { last_four_digits: t.lastFour, cardholder: { name: t.name } };
      }
      payments.set(id, p);
      if (key) idem.set(key, id);
      // Como no MP real, notificações de cartão chegam logo após a criação.
      if (p.payment_method_id !== 'pix') setTimeout(() => notify(p), 20);
      return json(res, 201, p);
    }

    const m = url.pathname.match(/^\/v1\/payments\/(\d+)$/);
    if (m && req.method === 'GET') {
      const p = payments.get(m[1]);
      return p ? json(res, 200, p) : json(res, 404, { message: 'Payment not found' });
    }
    if (m && req.method === 'PUT') {
      const p = payments.get(m[1]);
      if (!p) return json(res, 404, { message: 'Payment not found' });
      if (data.status === 'cancelled') {
        if (!['pending', 'in_process'].includes(p.status)) return json(res, 400, { message: 'Payment cannot be cancelled' });
        setStatus(p, 'cancelled', 'by_collector');
      }
      return json(res, 200, p);
    }
    json(res, 404, { message: 'not found' });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${server.address().port}`;
      resolve({
        url,
        accessToken,
        payments,
        deliveries,
        setPaymentStatus: (id, status, detail, notifyHook = true) =>
          fetch(`${url}/__mock/payments/${id}/status`, {
            method: 'POST',
            body: JSON.stringify({ status, status_detail: detail, notify: notifyHook }),
          }).then((r) => r.json()),
        createCardToken: (name, number = '5031433215406351') =>
          fetch(`${url}/v1/card_tokens`, {
            method: 'POST',
            body: JSON.stringify({ card_number: number, cardholder: { name } }),
          }).then((r) => r.json()),
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}
