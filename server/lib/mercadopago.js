// Cliente mínimo da API de Pagamentos do Mercado Pago (Checkout Transparente).
// Docs: https://www.mercadopago.com.br/developers/pt/reference/payments/_payments/post
import crypto from 'node:crypto';

export class MpError extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export function createMpClient({ apiBase, accessToken, timeoutMs = 20000 }) {
  async function call(method, path, body, idempotencyKey) {
    const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
    if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;
    let res;
    try {
      res = await fetch(apiBase + path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      throw new MpError(`Falha de comunicação com o Mercado Pago: ${e.message}`, 0, null);
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = json?.message || json?.error || `HTTP ${res.status}`;
      throw new MpError(`Mercado Pago: ${msg}`, res.status, json);
    }
    return json;
  }

  return {
    createPayment: (payload, idempotencyKey) => call('POST', '/v1/payments', payload, idempotencyKey),
    getPayment: (id) => call('GET', `/v1/payments/${encodeURIComponent(id)}`),
    cancelPayment: (id) => call('PUT', `/v1/payments/${encodeURIComponent(id)}`, { status: 'cancelled' }),
  };
}

/**
 * Valida o cabeçalho x-signature das notificações (webhooks) do Mercado Pago.
 * Manifesto: "id:{data.id};request-id:{x-request-id};ts:{ts};" assinado com HMAC-SHA256.
 * Docs: https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks
 */
export function verifyWebhookSignature({ secret, xSignature, xRequestId, dataId, toleranceSec = 0 }) {
  if (!secret || !xSignature) return false;
  const parts = Object.fromEntries(
    String(xSignature)
      .split(',')
      .map((p) => p.split('=').map((s) => s.trim()))
      .filter((kv) => kv.length === 2)
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1 || !/^[0-9a-f]+$/i.test(v1)) return false;

  let id = dataId == null ? '' : String(dataId);
  if (/^[a-z0-9]+$/i.test(id)) id = id.toLowerCase();
  let manifest = '';
  if (id) manifest += `id:${id};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;

  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(v1, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  if (toleranceSec > 0) {
    const tsNum = Number(ts);
    const tsSec = tsNum > 1e12 ? tsNum / 1000 : tsNum;
    if (Math.abs(Date.now() / 1000 - tsSec) > toleranceSec) return false;
  }
  return true;
}

/** Converte o status do pagamento no Mercado Pago no status de pagamento do pedido. */
export function mapMpStatus(status) {
  switch (status) {
    case 'approved':
      return 'approved';
    case 'pending':
    case 'in_process':
    case 'in_mediation':
    case 'authorized':
      return 'pending';
    case 'rejected':
      return 'rejected';
    case 'cancelled':
      return 'cancelled';
    case 'refunded':
    case 'charged_back':
      return 'refunded';
    default:
      return 'pending';
  }
}

/** Data no formato aceito pelo Mercado Pago (yyyy-MM-ddTHH:mm:ss.SSS-03:00, horário de Brasília). */
export function mpDate(date) {
  const d = new Date(date.getTime() - 3 * 3600 * 1000);
  return d.toISOString().replace('Z', '-03:00');
}
