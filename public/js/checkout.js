import {
  $, $$, el, api, money, getConfig, cart, renderChrome, masks, digits, isValidCpf,
  orderSession, statusPageFor, rejectionMessage,
} from './common.js';

renderChrome({ cartButton: false });

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const S = {
  cfg: null,
  qty: 1,
  quote: null, // { shippingCents, available, message, free }
  cepOk: false,
  order: null, // visão pública do pedido
  token: null,
  method: null,
  pollTimer: null,
  countdownTimer: null,
  brickLoaded: false,
};

for (const uf of UFS) $('#uf').append(el('option', { value: uf }, uf));

/* ---------------- resumo ---------------- */
function renderSummary() {
  const p = S.cfg.product;
  const o = S.order;
  const qty = o ? o.item.quantity : S.qty;
  const unit = o ? o.item.unitPriceCents : p.priceCents;
  const subtotal = o ? o.subtotalCents : qty * unit;
  $('#sum-name').textContent = o ? o.item.name : p.name;
  $('#sum-img').src = p.image;
  $('#sum-unit').textContent = `${money(unit)} cada`;
  $('#sq').value = qty;
  $('#sq').disabled = !!o;
  $('#sq-minus').disabled = !!o || qty <= 1;
  $('#sq-plus').disabled = !!o || qty >= S.cfg.maxQtyPerOrder;
  $('#sum-subtotal').textContent = money(subtotal);
  let shipping = null;
  if (o) shipping = o.shippingCents;
  else if (S.quote?.available) shipping = S.quote.shippingCents;
  $('#sum-shipping').textContent =
    shipping == null ? (S.quote && !S.quote.available ? 'indisponível' : 'informe o CEP') : shipping === 0 ? 'Grátis' : money(shipping);
  $('#sum-total').textContent = money(o ? o.totalCents : subtotal + (shipping ?? 0));
  $('#sum-eta').textContent = o?.shippingEta || (S.quote?.available ? S.quote.message : S.cfg.shipping.etaText) || '';
}

function setQty(q) {
  S.qty = Math.min(Math.max(1, Math.floor(Number(q) || 1)), S.cfg.maxQtyPerOrder);
  cart.set(S.qty);
  renderSummary();
  if (S.cepOk) refreshQuote();
}
$('#sq-minus').addEventListener('click', () => setQty(S.qty - 1));
$('#sq-plus').addEventListener('click', () => setQty(S.qty + 1));
$('#sq').addEventListener('change', (e) => setQty(e.target.value));

/* ---------------- máscaras e validação ---------------- */
$('#cpf').addEventListener('input', (e) => (e.target.value = masks.cpf(e.target.value)));
$('#phone').addEventListener('input', (e) => (e.target.value = masks.phone(e.target.value)));
$('#cep').addEventListener('input', (e) => {
  e.target.value = masks.cep(e.target.value);
  S.cepOk = false;
  S.quote = null;
  renderSummary();
  if (digits(e.target.value).length === 8) lookupCep();
});
$('#uf').addEventListener('change', () => {
  if (!S.cepOk && $('#uf').value) quoteByUf($('#uf').value);
});

function setError(field, msg) {
  const box = $(`[data-for="${field}"]`);
  const wrap = box?.closest('.field');
  if (box) box.textContent = msg || '';
  if (wrap) wrap.classList.toggle('invalid', !!msg);
}
function clearErrors() {
  for (const e of $$('.error')) e.textContent = '';
  for (const f of $$('.field.invalid')) f.classList.remove('invalid');
  $('#form-error').hidden = true;
}

function readForm() {
  const v = (id) => $(`#${id}`).value.trim();
  return {
    customer: { name: v('name'), email: v('email'), phone: v('phone'), cpf: v('cpf') },
    address: {
      cep: v('cep'), street: v('street'), number: v('number'), complement: v('complement'),
      neighborhood: v('neighborhood'), city: v('city'), uf: v('uf'), reference: v('reference'),
    },
    quantity: S.qty,
  };
}

function validate(d) {
  const errs = {};
  if (d.customer.name.split(/\s+/).filter(Boolean).length < 2) errs.name = 'Informe nome e sobrenome.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.customer.email)) errs.email = 'E-mail inválido.';
  const ph = digits(d.customer.phone);
  if (ph.length < 10 || ph.length > 11) errs.phone = 'Informe o celular com DDD.';
  if (!isValidCpf(d.customer.cpf)) errs.cpf = 'CPF inválido.';
  if (digits(d.address.cep).length !== 8) errs.cep = 'CEP inválido.';
  if (d.address.street.length < 3) errs.street = 'Informe a rua.';
  if (!d.address.number) errs.number = 'Informe o número (ou S/N).';
  if (d.address.neighborhood.length < 2) errs.neighborhood = 'Informe o bairro.';
  if (d.address.city.length < 2) errs.city = 'Informe a cidade.';
  if (!d.address.uf) errs.uf = 'Selecione a UF.';
  if (S.quote && !S.quote.available) errs.cep = S.quote.message;
  return errs;
}

/* ---------------- CEP (ViaCEP via servidor) ---------------- */
let cepSeq = 0;
async function lookupCep() {
  const cep = digits($('#cep').value);
  const seq = ++cepSeq;
  $('#cep-status').textContent = 'Consultando CEP…';
  setError('cep', '');
  try {
    const r = await api(`/api/cep/${cep}?qty=${S.qty}`);
    if (seq !== cepSeq) return;
    const a = r.address;
    if (a.street) $('#street').value = a.street;
    if (a.neighborhood) $('#neighborhood').value = a.neighborhood;
    $('#city').value = a.city;
    $('#uf').value = a.uf;
    S.cepOk = true;
    S.quote = r.quote;
    $('#cep-status').textContent = `${a.city}/${a.uf}`;
    if (!r.quote.available) setError('cep', r.quote.message);
    if (!$('#street').value) $('#street').focus();
    else $('#number').focus();
  } catch (err) {
    if (seq !== cepSeq) return;
    S.cepOk = false;
    S.quote = null;
    $('#cep-status').textContent = '';
    setError('cep', err.message);
    if (err.data?.manual && $('#uf').value) quoteByUf($('#uf').value);
  }
  renderSummary();
}

async function refreshQuote() {
  const cep = digits($('#cep').value);
  try {
    const r = await api(`/api/cep/${cep}?qty=${S.qty}`);
    S.quote = r.quote;
  } catch {
    /* mantém */
  }
  renderSummary();
}

async function quoteByUf(uf) {
  try {
    const r = await api('/api/shipping/quote', { method: 'POST', body: { uf, quantity: S.qty } });
    S.quote = r.quote;
    renderSummary();
  } catch {
    /* ignora */
  }
}

/* ---------------- criação do pedido ---------------- */
$('#checkout-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors();
  const data = readForm();
  const errs = validate(data);
  if (Object.keys(errs).length) {
    for (const [k, v] of Object.entries(errs)) setError(k, v);
    $('#form-error').textContent = 'Confira os campos destacados.';
    $('#form-error').hidden = false;
    $('.field.invalid input, .field.invalid select')?.focus();
    return;
  }
  const btn = $('#to-payment');
  btn.disabled = true;
  btn.textContent = 'Validando endereço…';
  try {
    const r = await api('/api/orders', { method: 'POST', body: data });
    S.order = r.order;
    S.token = r.accessToken;
    orderSession.set({ id: r.orderId, token: r.accessToken });
    showPaymentStep();
  } catch (err) {
    if (err.data?.fields) for (const [k, v] of Object.entries(err.data.fields)) setError(k, v);
    if (err.data?.available != null && err.data.available > 0) setQty(err.data.available);
    $('#form-error').textContent = err.message;
    $('#form-error').hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Revisar e ir para o pagamento';
  }
});

function showPaymentStep() {
  const o = S.order;
  $('#checkout-form').hidden = true;
  $('#step-review').hidden = false;
  $('#step-payment').hidden = false;
  const a = o.address;
  $('#review-list').replaceChildren(
    el('div', {}, el('strong', {}, 'Pedido: '), o.id),
    el('div', {}, el('strong', {}, o.customer.name), ` · ${o.customer.email}`),
    el('div', {}, `${a.street}, ${a.number}${a.complement ? ` – ${a.complement}` : ''}`),
    el('div', {}, `${a.neighborhood} · ${a.city}/${a.uf} · CEP ${masks.cep(a.cep)}`),
    el('div', {}, `${o.item.quantity}x ${o.item.name} · Produtos ${money(o.subtotalCents)} · Entrega ${o.shippingCents ? money(o.shippingCents) : 'Grátis'}`),
    el('div', {}, el('strong', {}, `Total: ${money(o.totalCents)}`))
  );
  renderSummary();
  if (o.lastPayment?.status === 'rejected') showPayError(rejectionMessage(o.lastPayment.statusDetail));
  if (o.pix) {
    selectMethod('pix');
    showPix(o.pix);
  } else if (o.paymentStatus === 'pending') {
    location.href = `/pedido/pendente?id=${encodeURIComponent(o.id)}&t=${encodeURIComponent(S.token)}`;
  }
  $('#step-review').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('#edit-order').addEventListener('click', () => {
  if (!confirm('Alterar os dados cancela este resumo e cria um novo pedido. Continuar?')) return;
  stopPolling();
  orderSession.clear();
  S.order = null;
  S.token = null;
  $('#checkout-form').hidden = false;
  $('#step-review').hidden = true;
  $('#step-payment').hidden = true;
  renderSummary();
});

/* ---------------- pagamento ---------------- */
function showPayError(msg) {
  $('#pay-error').textContent = msg;
  $('#pay-error').hidden = !msg;
}

function selectMethod(m) {
  S.method = m;
  for (const b of $$('.pay-tab')) b.setAttribute('aria-pressed', String(b.dataset.method === m));
  $('#pix-panel').hidden = m !== 'pix';
  $('#card-panel').hidden = m !== 'card';
  if (m === 'card') loadCardForm();
}
for (const b of $$('.pay-tab')) b.addEventListener('click', () => selectMethod(b.dataset.method));

function goToStatus(order) {
  if (order.paymentStatus === 'approved') cart.clear();
  location.href = `${statusPageFor(order.paymentStatus)}?id=${encodeURIComponent(order.id)}&t=${encodeURIComponent(S.token)}`;
}

/* PIX */
$('#pix-generate').addEventListener('click', async () => {
  const btn = $('#pix-generate');
  btn.disabled = true;
  btn.textContent = 'Gerando PIX…';
  showPayError('');
  try {
    const r = await api(`/api/orders/${S.order.id}/pay/pix`, { method: 'POST', headers: { 'x-order-token': S.token } });
    S.order = r.order;
    if (r.order.paymentStatus === 'approved') return goToStatus(r.order);
    showPix(r.order.pix);
  } catch (err) {
    showPayError(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Gerar código PIX';
  }
});

function showPix(pix) {
  if (!pix) return;
  $('#pix-start').hidden = true;
  $('#pix-box').hidden = false;
  $('#pix-qr').src = `data:image/png;base64,${pix.qrCodeBase64}`;
  $('#pix-code').value = pix.qrCode;
  clearInterval(S.countdownTimer);
  if (pix.expiresAt) {
    const end = new Date(pix.expiresAt).getTime();
    const tick = () => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      $('#pix-countdown').textContent = `(expira em ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')})`;
      if (s === 0) clearInterval(S.countdownTimer);
    };
    tick();
    S.countdownTimer = setInterval(tick, 1000);
  }
  startPolling();
}

$('#pix-copy').addEventListener('click', async () => {
  const code = $('#pix-code').value;
  try {
    await navigator.clipboard.writeText(code);
  } catch {
    $('#pix-code').select();
    document.execCommand('copy');
  }
  $('#pix-copy').textContent = 'Copiado!';
  setTimeout(() => ($('#pix-copy').textContent = 'Copiar'), 2000);
});

function startPolling() {
  stopPolling();
  S.pollTimer = setInterval(async () => {
    try {
      const r = await api(`/api/orders/${S.order.id}`, { headers: { 'x-order-token': S.token } });
      if (r.order.paymentStatus !== 'pending' && r.order.paymentStatus !== 'awaiting_payment') {
        stopPolling();
        goToStatus(r.order);
      }
    } catch {
      /* tenta de novo */
    }
  }, 4000);
}
function stopPolling() {
  clearInterval(S.pollTimer);
  clearInterval(S.countdownTimer);
}

/* Cartão */
async function submitCard(cardFormData) {
  showPayError('');
  const r = await api(`/api/orders/${S.order.id}/pay/card`, {
    method: 'POST',
    headers: { 'x-order-token': S.token },
    body: { card: cardFormData },
  });
  S.order = r.order;
  if (r.order.paymentStatus === 'rejected') {
    location.href = `/pedido/recusado?id=${encodeURIComponent(r.order.id)}&t=${encodeURIComponent(S.token)}`;
    return;
  }
  goToStatus(r.order);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = el('script', { src });
    s.onload = resolve;
    s.onerror = () => reject(new Error('Não foi possível carregar o Mercado Pago.'));
    document.head.append(s);
  });
}

async function loadCardForm() {
  if (S.brickLoaded) return;
  S.brickLoaded = true;
  if (S.cfg.mp.mock) {
    $('#card-loading').hidden = true;
    return renderMockCardForm();
  }
  try {
    await loadScript('https://sdk.mercadopago.com/js/v2');
    // eslint-disable-next-line no-undef
    const mp = new MercadoPago(S.cfg.mp.publicKey, { locale: 'pt-BR' });
    await mp.bricks().create('cardPayment', 'cardPaymentBrick_container', {
      initialization: { amount: S.order.totalCents / 100, payer: { email: S.order.customer.email } },
      customization: {
        paymentMethods: { maxInstallments: S.cfg.mp.maxInstallments, types: { excluded: ['debit_card'] } },
        visual: {
          style: {
            theme: 'dark',
            customVariables: {
              baseColor: '#e2bb68',
              formBackgroundColor: '#26110a',
              buttonTextColor: '#2a1208',
              borderRadiusLarge: '16px',
            },
          },
          texts: { formSubmit: 'Pagar com cartão' },
        },
      },
      callbacks: {
        onReady: () => ($('#card-loading').hidden = true),
        onSubmit: (cardFormData) =>
          submitCard(cardFormData).catch((err) => {
            showPayError(err.message);
            throw err;
          }),
        onError: (error) => {
          console.error(error);
          if (error?.type === 'critical') showPayError('Não foi possível carregar o pagamento com cartão. Atualize a página ou use PIX.');
        },
      },
    });
  } catch (err) {
    S.brickLoaded = false;
    $('#card-loading').hidden = true;
    showPayError(err.message || 'Falha ao carregar o formulário de cartão. Tente PIX.');
  }
}

/* Formulário do simulador local (MP_MODE=mock). Nunca é usado com credenciais reais. */
function renderMockCardForm() {
  const box = $('#cardPaymentBrick_container');
  const opts = [];
  for (let i = 1; i <= S.cfg.mp.maxInstallments; i++) opts.push(el('option', { value: i }, `${i}x de ${money(Math.ceil(S.order.totalCents / i))}`));
  const form = el(
    'form',
    { id: 'mock-card-form', novalidate: true },
    el('div', { class: 'alert alert-info' }, 'Modo de teste local: nenhum valor real é cobrado. Titular APRO aprova, OTHE recusa, CONT fica em análise.'),
    el('div', { class: 'field' }, el('label', { for: 'mc-number' }, 'Número do cartão'), el('input', { id: 'mc-number', inputmode: 'numeric', value: '5031 4332 1540 6351' })),
    el(
      'div',
      { class: 'grid-2', style: 'margin-top:10px' },
      el('div', { class: 'field' }, el('label', { for: 'mc-exp' }, 'Validade'), el('input', { id: 'mc-exp', value: '11/30' })),
      el('div', { class: 'field' }, el('label', { for: 'mc-cvv' }, 'CVV'), el('input', { id: 'mc-cvv', value: '123' }))
    ),
    el('div', { class: 'field', style: 'margin-top:10px' }, el('label', { for: 'mc-name' }, 'Nome do titular'), el('input', { id: 'mc-name', value: 'APRO' })),
    el('div', { class: 'field', style: 'margin-top:10px' }, el('label', { for: 'mc-inst' }, 'Parcelas'), el('select', { id: 'mc-inst' }, opts)),
    el('button', { class: 'btn btn-gold btn-block', style: 'margin-top:16px', type: 'submit', id: 'mc-submit' }, 'Pagar com cartão')
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#mc-submit');
    btn.disabled = true;
    btn.textContent = 'Processando…';
    try {
      const tk = await fetch(`${S.cfg.mp.mockBase}/v1/card_tokens`, {
        method: 'POST',
        body: JSON.stringify({ card_number: digits($('#mc-number').value), cardholder: { name: $('#mc-name').value } }),
      }).then((r) => r.json());
      if (!tk.id) throw new Error('Cartão inválido.');
      await submitCard({
        token: tk.id,
        payment_method_id: 'master',
        issuer_id: '24',
        installments: Number($('#mc-inst').value),
        payer: { email: S.order.customer.email, identification: { type: 'CPF', number: '' } },
      });
    } catch (err) {
      showPayError(err.message);
      btn.disabled = false;
      btn.textContent = 'Pagar com cartão';
    }
  });
  box.append(form);
}

/* ---------------- início ---------------- */
async function init() {
  S.cfg = await getConfig();
  $('#inst-max').textContent = S.cfg.mp.maxInstallments;

  // Retomar pedido em andamento (ex.: voltou da página de recusado para tentar de novo)
  const params = new URLSearchParams(location.search);
  const saved = params.get('id') && params.get('t') ? { id: params.get('id'), token: params.get('t') } : orderSession.get();
  if (saved?.id) {
    try {
      const r = await api(`/api/orders/${encodeURIComponent(saved.id)}`, { headers: { 'x-order-token': saved.token } });
      const st = r.order.paymentStatus;
      if (['awaiting_payment', 'rejected', 'pending'].includes(st) && new Date(r.order.expiresAt) > new Date()) {
        S.order = r.order;
        S.token = saved.token;
        S.qty = r.order.item.quantity;
        orderSession.set(saved);
        $('#checkout').hidden = false;
        showPaymentStep();
        return;
      }
      if (st === 'approved') {
        cart.clear();
        orderSession.clear();
      } else orderSession.clear();
    } catch {
      orderSession.clear();
    }
  }

  const qty = cart.get().qty;
  if (!qty || !S.cfg.product.available) {
    $('#empty-cart').hidden = false;
    if (!S.cfg.product.available) $('#empty-cart p').textContent = 'Produto esgotado no momento.';
    return;
  }
  S.qty = Math.min(qty, S.cfg.maxQtyPerOrder);
  if (S.qty !== qty) cart.set(S.qty);
  $('#checkout').hidden = false;
  renderSummary();
  $('#name').focus();
}

init();
