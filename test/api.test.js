import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startStack, validCheckout, waitFor, WEBHOOK_SECRET } from './helpers.js';
import { sweepExpired, getProduct } from '../server/lib/orders.js';

let s;
before(async () => {
  s = await startStack();
});
after(() => s.close());

const stock = () => getProduct(s.db).stock;

async function newOrder(over) {
  const r = await s.api('POST', '/api/orders', validCheckout(over));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.orderId, token: r.body.accessToken, order: r.body.order };
}
const getOrder = (o) => s.api('GET', `/api/orders/${o.id}`, null, { 'x-order-token': o.token });
const payPix = (o) => s.api('POST', `/api/orders/${o.id}/pay/pix`, {}, { 'x-order-token': o.token });
async function payCard(o, holder, extra = {}) {
  const t = await s.mp.createCardToken(holder);
  return s.api(
    'POST',
    `/api/orders/${o.id}/pay/card`,
    { card: { token: t.id, payment_method_id: 'master', installments: 1, issuer_id: '24', payer: { identification: { type: 'CPF', number: '52998224725' } }, ...extra } },
    { 'x-order-token': o.token }
  );
}

describe('configuração pública', () => {
  test('não expõe credenciais privadas', async () => {
    const r = await s.api('GET', '/api/config');
    assert.equal(r.status, 200);
    assert.equal(r.body.product.name, 'Panetone Cacau Show');
    assert.equal(r.body.product.priceCents, 5990);
    assert.equal(r.body.product.originalPriceCents, 18000);
    assert.equal(r.body.storeName, 'Doce Encanto');
    assert.ok(!r.text.includes(s.mp.accessToken));
    assert.ok(!r.text.includes(WEBHOOK_SECRET));
  });

  test('cabeçalhos de segurança', async () => {
    const r = await s.api('GET', '/');
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  });
});

describe('CEP e frete', () => {
  test('consulta CEP no ViaCEP e calcula frete', async () => {
    const r = await s.api('GET', '/api/cep/01310100?qty=2');
    assert.equal(r.status, 200);
    assert.equal(r.body.address.uf, 'SP');
    assert.equal(r.body.address.street, 'Avenida Paulista');
    assert.deepEqual(
      { sub: r.body.quote.subtotalCents, ship: r.body.quote.shippingCents, total: r.body.quote.totalCents },
      { sub: 11980, ship: 1990, total: 13970 }
    );
  });
  test('CEP inexistente', async () => {
    assert.equal((await s.api('GET', '/api/cep/99999999')).status, 404);
    assert.equal((await s.api('GET', '/api/cep/123')).status, 400);
  });
  test('ViaCEP fora do ar: pede preenchimento manual', async () => {
    s.viacep.setDown(true);
    const r = await s.api('GET', '/api/cep/20040002');
    s.viacep.setDown(false);
    assert.equal(r.status, 503);
    assert.equal(r.body.manual, true);
  });
});

describe('criação do pedido', () => {
  test('rejeita dados inválidos e sem endereço', async () => {
    const r = await s.api('POST', '/api/orders', {
      customer: { name: 'A', email: 'x', phone: '1', cpf: '11111111111' },
      address: {},
      quantity: 0,
    });
    assert.equal(r.status, 422);
    for (const f of ['name', 'email', 'phone', 'cpf', 'cep', 'street', 'number', 'neighborhood', 'city', 'uf', 'quantity'])
      assert.ok(r.body.fields[f], `campo ${f} deveria ter erro`);
  });

  test('UF precisa corresponder ao CEP', async () => {
    const r = await s.api('POST', '/api/orders', validCheckout({ address: { ...validCheckout().address, uf: 'RJ' } }));
    assert.equal(r.status, 422);
    assert.match(r.body.fields.uf, /SP/);
  });

  test('CEP inexistente bloqueia o pedido', async () => {
    const r = await s.api('POST', '/api/orders', validCheckout({ address: { ...validCheckout().address, cep: '99999999' } }));
    assert.equal(r.status, 422);
    assert.ok(r.body.fields.cep);
  });

  test('preço e frete vêm do servidor, não do navegador', async () => {
    const before = stock();
    const r = await s.api('POST', '/api/orders', { ...validCheckout(), priceCents: 1, totalCents: 1, shippingCents: 0 });
    assert.equal(r.status, 201);
    assert.equal(r.body.order.item.unitPriceCents, 5990);
    assert.equal(r.body.order.subtotalCents, 11980);
    assert.equal(r.body.order.shippingCents, 1990);
    assert.equal(r.body.order.totalCents, 13970);
    assert.equal(stock(), before - 2, 'estoque reservado');
  });

  test('não vende acima do estoque', async () => {
    const admin = await s.adminLogin();
    await admin('PUT', '/api/admin/product', { stock: 3 });
    const r = await s.api('POST', '/api/orders', validCheckout({ quantity: 4 }));
    assert.equal(r.status, 409);
    assert.equal(r.body.available, 3);
    await admin('PUT', '/api/admin/product', { stock: 100 });
  });

  test('token de acesso é exigido para ver o pedido', async () => {
    const o = await newOrder();
    assert.equal((await s.api('GET', `/api/orders/${o.id}`)).status, 404);
    assert.equal((await s.api('GET', `/api/orders/${o.id}`, null, { 'x-order-token': 'a'.repeat(48) })).status, 404);
    const ok = await getOrder(o);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.order.paymentStatus, 'awaiting_payment');
    assert.ok(!JSON.stringify(ok.body).includes('52998224725'), 'CPF não é devolvido');
  });
});

describe('PIX', () => {
  test('gera QR Code, confirma por webhook e atualiza o pedido', async () => {
    const o = await newOrder();
    const r = await payPix(o);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.order.paymentStatus, 'pending');
    assert.ok(r.body.order.pix.qrCode.startsWith('000201'));
    assert.ok(r.body.order.pix.qrCodeBase64);

    // valor cobrado no MP = total do pedido calculado no servidor
    const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === o.id);
    assert.equal(mpPay.transaction_amount, 139.7);
    assert.equal(mpPay.payer.identification.number, '52998224725');
    assert.ok(mpPay.notification_url.endsWith('/api/webhooks/mercadopago'));

    // gerar de novo devolve o mesmo PIX (sem cobrança duplicada)
    const again = await payPix(o);
    assert.equal(again.body.order.pix.qrCode, r.body.order.pix.qrCode);

    await s.mp.setPaymentStatus(mpPay.id, 'approved', 'accredited');
    const done = await getOrder(o);
    assert.equal(done.body.order.paymentStatus, 'approved');
    assert.equal(done.body.order.fulfillmentStatus, 'to_ship');
    assert.equal(done.body.order.paymentMethod, 'pix');
  });

  test('webhook perdido: o pedido é confirmado consultando a API do MP', async () => {
    const o = await newOrder({ quantity: 1 });
    await payPix(o);
    const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === o.id);
    await s.mp.setPaymentStatus(mpPay.id, 'approved', 'accredited', false); // sem notificação
    const r = await getOrder(o);
    assert.equal(r.body.order.paymentStatus, 'approved');
  });

  test('webhook com assinatura inválida é recusado', async () => {
    const o = await newOrder({ quantity: 1 });
    await payPix(o);
    const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === o.id);
    const r = await s.api('POST', `/api/webhooks/mercadopago?data.id=${mpPay.id}&type=payment`, { type: 'payment', data: { id: String(mpPay.id) } }, {
      'x-signature': `ts=${Date.now()},v1=${'0'.repeat(64)}`,
      'x-request-id': 'abc',
    });
    assert.equal(r.status, 401);
    const row = s.db.prepare('SELECT payment_status FROM orders WHERE id = ?').get(o.id);
    assert.equal(row.payment_status, 'pending');
  });

  test('valor divergente no MP deixa o pedido em revisão, não aprovado', async () => {
    const o = await newOrder({ quantity: 1 });
    await payPix(o);
    const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === o.id);
    mpPay.transaction_amount = 1.0;
    await s.mp.setPaymentStatus(mpPay.id, 'approved', 'accredited');
    const r = await waitFor(async () => {
      const x = await getOrder(o);
      return x.body.order.paymentStatus !== 'pending' && x;
    });
    assert.equal(r.body.order.paymentStatus, 'review');
  });

  test('PIX não pago expira e devolve o estoque', async () => {
    const o = await newOrder({ quantity: 3 });
    await payPix(o);
    const before = stock();
    s.db.prepare("UPDATE orders SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(o.id);
    await sweepExpired(s.app.ctx);
    const r = await getOrder(o);
    assert.equal(r.body.order.paymentStatus, 'expired');
    assert.equal(stock(), before + 3);
    const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === o.id);
    assert.equal(mpPay.status, 'cancelled', 'PIX cancelado no Mercado Pago');
    assert.equal((await payPix(o)).status, 409, 'pedido expirado não pode ser pago');
  });

  test('pedido sem pagamento expira e devolve o estoque', async () => {
    const o = await newOrder({ quantity: 2 });
    const before = stock();
    s.db.prepare("UPDATE orders SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(o.id);
    assert.equal(await sweepExpired(s.app.ctx), 1);
    assert.equal(stock(), before + 2);
  });
});

describe('Cartão de crédito', () => {
  test('aprovado', async () => {
    const o = await newOrder();
    const r = await payCard(o, 'APRO');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.order.paymentStatus, 'approved');
    assert.equal(r.body.order.paymentMethod, 'card');
    const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === o.id);
    assert.equal(mpPay.transaction_amount, 139.7);
    assert.equal(mpPay.issuer_id, undefined); // simulador não guarda; só garante que não quebrou
  });

  test('recusado e depois aprovado em nova tentativa', async () => {
    const o = await newOrder({ quantity: 1 });
    const r1 = await payCard(o, 'OTHE');
    assert.equal(r1.body.order.paymentStatus, 'rejected');
    assert.equal(r1.body.statusDetail, 'cc_rejected_other_reason');
    const r2 = await payCard(o, 'APRO');
    assert.equal(r2.body.order.paymentStatus, 'approved');
  });

  test('em análise e aprovado depois via webhook', async () => {
    const o = await newOrder({ quantity: 1 });
    const r = await payCard(o, 'CONT');
    assert.equal(r.body.order.paymentStatus, 'pending');
    assert.equal((await payCard(o, 'APRO')).status, 409, 'bloqueia segunda cobrança enquanto em análise');
    const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === o.id);
    await s.mp.setPaymentStatus(mpPay.id, 'approved', 'accredited');
    const row = s.db.prepare('SELECT payment_status FROM orders WHERE id = ?').get(o.id);
    assert.equal(row.payment_status, 'approved');
  });

  test('trocar de PIX para cartão cancela o PIX (sem cobrança dupla)', async () => {
    const o = await newOrder({ quantity: 1 });
    await payPix(o);
    const r = await payCard(o, 'APRO');
    assert.equal(r.body.order.paymentStatus, 'approved');
    const list = [...s.mp.payments.values()].filter((p) => p.external_reference === o.id);
    assert.deepEqual(list.map((p) => p.status).sort(), ['approved', 'cancelled']);
  });

  test('não paga pedido já pago e valida parcelas', async () => {
    const o = await newOrder({ quantity: 1 });
    assert.equal((await payCard(o, 'APRO', { installments: 99 })).status, 400);
    await payCard(o, 'APRO');
    assert.equal((await payCard(o, 'APRO')).status, 409);
    assert.equal((await payPix(o)).status, 409);
  });
});

describe('painel administrativo', () => {
  test('protegido por login', async () => {
    assert.equal((await s.api('GET', '/api/admin/dashboard')).status, 401);
    assert.equal((await s.api('POST', '/api/admin/login', { user: 'admin', password: 'errada' })).status, 401);
    const r = await s.api('GET', '/api/admin/orders', null, { Cookie: 'de_admin=forjado.assinatura' });
    assert.equal(r.status, 401);
  });

  test('exige cabeçalho anti-CSRF nas alterações', async () => {
    const r = await s.api('POST', '/api/admin/login', { user: 'admin', password: 'senha-admin-teste' });
    const cookie = r.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    const put = await s.api('PUT', '/api/admin/product', { stock: 5 }, { Cookie: cookie.split(';')[0] });
    assert.equal(put.status, 403);
  });

  test('faturamento, pedidos, pagamentos e entrega', async () => {
    const admin = await s.adminLogin();
    const dash = await admin('GET', '/api/admin/dashboard');
    assert.equal(dash.status, 200);
    assert.ok(dash.body.revenue.orders >= 4);
    assert.ok(dash.body.revenue.totalCents > 0);
    assert.equal(dash.body.revenue.totalCents, dash.body.revenue.productsCents + dash.body.revenue.shippingCents);

    const list = await admin('GET', '/api/admin/orders?payment=approved');
    assert.ok(list.body.orders.length >= 4);
    const id = list.body.orders[0].id;

    const pays = await admin('GET', '/api/admin/payments');
    assert.ok(pays.body.payments.length > 0);

    const refreshed = await admin('POST', `/api/admin/orders/${id}/refresh`);
    assert.equal(refreshed.status, 200);
    assert.equal(refreshed.body.order.payment_status, 'approved');
    assert.ok(!('access_token' in refreshed.body.order));

    const shipped = await admin('PATCH', `/api/admin/orders/${id}`, { fulfillmentStatus: 'shipped' });
    assert.equal(shipped.body.order.fulfillment_status, 'shipped');
    const delivered = await admin('PATCH', `/api/admin/orders/${id}`, { fulfillmentStatus: 'delivered', notes: 'Entregue à portaria' });
    assert.equal(delivered.body.order.fulfillment_status, 'delivered');
    assert.ok(delivered.body.order.delivered_at);

    const unpaid = await newOrder({ quantity: 1 });
    assert.equal((await admin('PATCH', `/api/admin/orders/${unpaid.id}`, { fulfillmentStatus: 'shipped' })).status, 409);

    const delivList = await admin('GET', '/api/admin/orders?fulfillment=delivered');
    assert.equal(delivList.body.orders[0].id, id);
  });

  test('alterar preço promocional e estoque vale para novos pedidos', async () => {
    const admin = await s.adminLogin();
    assert.equal((await admin('PUT', '/api/admin/product', { priceCents: 20000 })).status, 400, 'promo maior que original');
    const r = await admin('PUT', '/api/admin/product', { priceCents: 4990, stock: 50 });
    assert.equal(r.status, 200);
    assert.equal(r.body.product.price_cents, 4990);
    const o = await newOrder({ quantity: 1 });
    assert.equal(o.order.item.unitPriceCents, 4990);
    assert.equal(stock(), 49);
    await admin('PUT', '/api/admin/product', { priceCents: 5990 });
  });

  test('configurar frete por estado, frete grátis e área de entrega', async () => {
    const admin = await s.adminLogin();
    const r = await admin('PUT', '/api/admin/shipping', {
      mode: 'by_uf', fixedCents: 2500, ufTable: { SP: 1200, RJ: 1800 }, freeAboveCents: 30000,
      perExtraUnitCents: 300, allowedUfs: ['SP', 'RJ', 'MG'], etaText: 'Entrega em até 3 dias úteis.',
    });
    assert.equal(r.status, 200);
    let q = await s.api('GET', '/api/cep/01310100?qty=2');
    assert.equal(q.body.quote.shippingCents, 1500); // 1200 + 300 por unidade extra
    q = await s.api('GET', '/api/cep/30130010?qty=1');
    assert.equal(q.body.quote.shippingCents, 2500); // MG usa o padrão
    q = await s.api('GET', '/api/cep/01310100?qty=6');
    assert.equal(q.body.quote.shippingCents, 0); // 6 x 59,90 = 359,40 >= 300
    assert.equal(q.body.quote.free, true);
    q = await s.api('GET', '/api/cep/69005010?qty=1');
    assert.equal(q.body.quote.available, false);
    const blocked = await s.api('POST', '/api/orders', validCheckout({
      address: { cep: '69005010', street: 'Rua Dr. Moreira', number: '10', neighborhood: 'Centro', city: 'Manaus', uf: 'AM' },
    }));
    assert.equal(blocked.status, 422);
    await admin('PUT', '/api/admin/shipping', { mode: 'fixed', fixedCents: 1990, etaText: 'Entrega em até 5 dias úteis.' });
  });
});
