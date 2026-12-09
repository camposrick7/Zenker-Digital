// Testes de ponta a ponta no navegador (Chromium/Playwright): fluxo de compra, pagamento e entrega.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startStack, ADMIN_PASSWORD } from './helpers.js';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  /* Playwright não instalado: testes ignorados */
}

let s;
let browser;
before(async () => {
  if (!chromium) return;
  s = await startStack();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await s?.close();
});

async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  return page;
}

async function addToCartAndCheckout(page, qty) {
  await page.goto(`${s.base}/`);
  await page.waitForSelector('#price-now:has-text("59,90")');
  for (let i = 1; i < qty; i++) await page.click('#qty-plus');
  assert.equal(await page.textContent('#subtotal'), `R$ ${(59.9 * qty).toFixed(2).replace('.', ',')}`);
  await page.click('#add-cart');
  await page.waitForSelector('#cart-drawer.open');
  assert.equal(await page.textContent('#cart-count'), String(qty));
  await page.click('#cart-footer a:has-text("Finalizar compra")');
  await page.waitForSelector('#checkout:not([hidden])');
}

async function fillCheckout(page) {
  await page.fill('#name', 'João da Silva');
  await page.fill('#email', 'joao@example.com');
  await page.fill('#phone', '21987654321');
  await page.fill('#cpf', '52998224725');
  await page.fill('#cep', '20040002');
  await page.waitForFunction(() => document.querySelector('#street').value === 'Rua da Assembleia');
  assert.equal(await page.inputValue('#city'), 'Rio de Janeiro');
  assert.equal(await page.inputValue('#uf'), 'RJ');
  await page.fill('#number', '50');
  await page.waitForSelector('#sum-shipping:has-text("19,90")');
}

const skip = !chromium && 'Playwright indisponível';

test('compra com PIX: carrinho → dados → endereço → resumo → PIX → aprovado', { skip }, async () => {
  const page = await newPage();
  await addToCartAndCheckout(page, 2);
  assert.equal(await page.textContent('#sum-subtotal'), 'R$ 119,80');

  // sem endereço válido não avança
  await page.click('#to-payment');
  assert.ok(await page.isVisible('#form-error'));
  assert.ok(await page.textContent('[data-for="cep"]'));

  await fillCheckout(page);
  assert.equal(await page.textContent('#sum-total'), 'R$ 139,70');
  await page.click('#to-payment');
  await page.waitForSelector('#step-payment:not([hidden])');
  assert.match(await page.textContent('#review-list'), /Rua da Assembleia, 50/);
  assert.match(await page.textContent('#review-list'), /Total: R\$\s139,70/);

  await page.click('.pay-tab[data-method="pix"]');
  await page.click('#pix-generate');
  await page.waitForSelector('#pix-box:not([hidden])');
  assert.match(await page.inputValue('#pix-code'), /^000201/);

  // Voltar manualmente à "página de sucesso" NÃO aprova o pedido
  const orderId = (await page.textContent('#review-list')).match(/DE-[A-Z0-9]{8}/)[0];
  const row = s.db.prepare('SELECT access_token FROM orders WHERE id = ?').get(orderId);
  const spy = await newPage();
  await spy.goto(`${s.base}/pedido/aprovado?id=${orderId}&t=${row.access_token}`);
  await spy.waitForURL(/\/pedido\/pendente/);
  assert.equal(s.db.prepare('SELECT payment_status FROM orders WHERE id = ?').get(orderId).payment_status, 'pending');

  // O Mercado Pago confirma o PIX → webhook → página atualiza sozinha
  const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === orderId);
  await s.mp.setPaymentStatus(mpPay.id, 'approved', 'accredited');
  await page.waitForURL(/\/pedido\/aprovado/, { timeout: 10000 });
  await page.waitForSelector('h1:has-text("aprovado")');
  assert.match(await page.textContent('.order-box'), /2x Panetone Cacau Show/);
  assert.match(await page.textContent('.order-box'), /139,70/);
  assert.equal(await page.evaluate(() => localStorage.getItem('de_cart_v1')), null, 'carrinho esvaziado');
  await spy.waitForURL(/\/pedido\/aprovado/, { timeout: 10000 });
  assert.deepEqual(page.errors, []);
});

test('cartão recusado → página de recusa → nova tentativa aprovada', { skip }, async () => {
  const page = await newPage();
  await addToCartAndCheckout(page, 1);
  await fillCheckout(page);
  await page.click('#to-payment');
  await page.waitForSelector('#step-payment:not([hidden])');
  await page.click('.pay-tab[data-method="card"]');
  await page.waitForSelector('#mock-card-form');
  await page.fill('#mc-name', 'OTHE');
  await page.click('#mc-submit');
  await page.waitForURL(/\/pedido\/recusado/);
  await page.waitForSelector('h1:has-text("recusado")');
  assert.match(await page.textContent('#status-card'), /banco recusou/);

  await page.click('a:has-text("Tentar novamente")');
  await page.waitForSelector('#step-payment:not([hidden])');
  await page.click('.pay-tab[data-method="card"]');
  await page.fill('#mc-name', 'APRO');
  await page.selectOption('#mc-inst', '3');
  await page.click('#mc-submit');
  await page.waitForURL(/\/pedido\/aprovado/);
  await page.waitForSelector('h1:has-text("aprovado")');
  assert.match(await page.textContent('.order-box'), /Cartão de crédito/);
  const pay = [...s.mp.payments.values()].filter((p) => p.status === 'approved' && p.installments === 3);
  assert.equal(pay.length, 1);
  assert.deepEqual(page.errors, []);
});

test('cartão em análise → página de pendente → aprovado depois', { skip }, async () => {
  const page = await newPage();
  await addToCartAndCheckout(page, 1);
  await fillCheckout(page);
  await page.click('#to-payment');
  await page.waitForSelector('#step-payment:not([hidden])');
  await page.click('.pay-tab[data-method="card"]');
  await page.fill('#mc-name', 'CONT');
  await page.click('#mc-submit');
  await page.waitForURL(/\/pedido\/pendente/);
  await page.waitForSelector('h1:has-text("pendente")');
  const orderId = new URL(page.url()).searchParams.get('id');
  const mpPay = [...s.mp.payments.values()].find((p) => p.external_reference === orderId);
  await s.mp.setPaymentStatus(mpPay.id, 'approved', 'accredited');
  await page.waitForURL(/\/pedido\/aprovado/, { timeout: 10000 });
});

test('painel: login, faturamento, estoque, preço, frete e entrega', { skip }, async () => {
  const page = await newPage();
  await page.goto(`${s.base}/admin`);
  await page.waitForURL(/\/admin\/login/);
  await page.fill('#password', 'errada');
  await page.click('#login-btn');
  await page.waitForSelector('#login-error:not([hidden])');
  await page.fill('#password', ADMIN_PASSWORD);
  await page.click('#login-btn');
  await page.waitForURL(/\/admin$/);
  await page.waitForSelector('h1:has-text("Faturamento")');
  const kpi = await page.textContent('.kpis');
  assert.match(kpi, /3 pedidos pagos/);

  // pedidos a enviar → marcar como entregue
  await page.click('a[data-tab="pedidos"]');
  await page.click('button:has-text("A enviar")');
  await page.waitForSelector('tbody tr.clickable');
  await page.click('tbody tr.clickable >> nth=0');
  await page.waitForSelector('#modal-body h2:has-text("Pedido")');
  await page.click('button:has-text("Saiu para entrega")');
  await page.waitForSelector('#modal-body .badge:has-text("Saiu para entrega")');
  await page.click('button:has-text("Marcar como entregue")');
  await page.waitForSelector('#modal-body .badge:has-text("Entregue")');
  await page.click('button:has-text("Consultar no Mercado Pago agora")');
  await page.waitForSelector('.alert-ok:has-text("Consultado")');
  await page.click('#modal-body .close');
  await page.click('button:has-text("Entregues")');
  await page.waitForSelector('#f-ful >> option[value="delivered"]:checked', { state: 'attached' });
  const rows = page.locator('tbody tr.clickable');
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().textContent(), /Entregue/);

  // preço promocional e estoque
  await page.click('a[data-tab="produto"]');
  await page.waitForSelector('#price');
  await page.fill('#price', '54,90');
  await page.fill('#stock', '7');
  await page.click('button:has-text("Salvar")');
  await page.waitForSelector('.alert-ok');
  const p = s.db.prepare('SELECT price_cents, stock FROM products').get();
  assert.deepEqual({ ...p }, { price_cents: 5490, stock: 7 });

  // frete
  await page.click('a[data-tab="frete"]');
  await page.waitForSelector('#fixed');
  await page.fill('#fixed', '25,00');
  await page.click('button:has-text("Salvar frete")');
  await page.waitForSelector('.alert-ok');

  // a loja reflete as mudanças
  const shop = await newPage();
  await shop.goto(`${s.base}/`);
  await shop.waitForSelector('#price-now:has-text("54,90")');
  assert.match(await shop.textContent('#stock-note'), /Restam apenas 7/);
  await shop.fill('#cep-calc', '30130010');
  await shop.click('#cep-form button');
  await shop.waitForSelector('#cep-result:has-text("25,00")');

  // pagamentos e webhooks
  await page.click('a[data-tab="pagamentos"]');
  await page.waitForSelector('tbody tr.clickable');
  await page.click('a[data-tab="notificacoes"]');
  await page.waitForSelector('.badge:has-text("válida")');

  await page.click('#logout');
  await page.waitForURL(/\/admin\/login/);
  assert.deepEqual(page.errors, []);
});
