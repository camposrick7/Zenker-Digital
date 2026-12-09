import { $, el, api, money, getConfig, cart, toast, renderChrome, masks, digits } from './common.js';

renderChrome();

const state = { cfg: null, qty: 1, max: 1 };

function clampQty(q) {
  return Math.min(Math.max(1, Math.floor(Number(q) || 1)), Math.max(1, state.max));
}

function renderQty() {
  $('#qty').value = state.qty;
  $('#qty-minus').disabled = state.qty <= 1;
  $('#qty-plus').disabled = state.qty >= state.max;
  $('#subtotal').textContent = money(state.qty * state.cfg.product.priceCents);
}

async function init() {
  let cfg;
  try {
    cfg = await getConfig();
  } catch {
    $('#price-now').textContent = 'Indisponível';
    return;
  }
  state.cfg = cfg;
  const p = cfg.product;
  state.max = cfg.maxQtyPerOrder;
  $('#product-name').textContent = p.name;
  $('#product-desc').textContent = p.description;
  $('#product-img').src = p.image;
  $('#product-img').alt = p.name;
  $('#price-now').textContent = money(p.priceCents);
  $('#max-inst').textContent = cfg.mp.maxInstallments;
  $('#eta-text').textContent = cfg.shipping.etaText;
  if (p.originalPriceCents > p.priceCents) {
    $('#price-old').hidden = false;
    $('#price-old').textContent = `De ${money(p.originalPriceCents)}`;
    $('#price-now').textContent = `por ${money(p.priceCents)}`;
    const pct = Math.round((1 - p.priceCents / p.originalPriceCents) * 100);
    $('#discount-pct').textContent = `-${pct}%`;
    $('#discount-badge').hidden = false;
  }
  if (!p.available) {
    $('#stock-note').hidden = false;
    $('#stock-note').innerHTML = '<span class="soldout">Esgotado no momento.</span>';
    for (const id of ['#add-cart', '#buy-now', '#qty-minus', '#qty-plus', '#qty']) $(id).disabled = true;
    $('#subtotal').textContent = '—';
    return;
  }
  if (p.lowStock) {
    $('#stock-note').hidden = false;
    $('#stock-note').textContent = `Restam apenas ${p.lowStock} unidade(s).`;
  }
  $('#max-note').textContent = `máx. ${state.max} por pedido`;
  renderQty();
  renderCart();
}

$('#qty-minus').addEventListener('click', () => {
  state.qty = clampQty(state.qty - 1);
  renderQty();
});
$('#qty-plus').addEventListener('click', () => {
  state.qty = clampQty(state.qty + 1);
  renderQty();
});
$('#qty').addEventListener('input', (e) => {
  if (e.target.value === '') return;
  state.qty = clampQty(e.target.value);
  renderQty();
});
$('#qty').addEventListener('blur', renderQty);

function addToCart() {
  const current = cart.get().qty;
  const next = Math.min(current + state.qty, state.max);
  if (next === current) {
    toast(`Limite de ${state.max} unidades por pedido.`);
    return false;
  }
  cart.set(next);
  if (current + state.qty > state.max) toast(`Ajustado para o máximo de ${state.max} unidades.`);
  return true;
}

$('#add-cart').addEventListener('click', () => {
  if (addToCart()) {
    toast('Panetone adicionado ao carrinho');
    openCart();
  }
});
$('#buy-now').addEventListener('click', () => {
  if (cart.get().qty === 0) cart.set(state.qty);
  else addToCart();
  location.href = '/checkout';
});

/* ---------- gaveta do carrinho ---------- */
const drawer = $('#cart-drawer');
function openCart() {
  renderCart();
  drawer.classList.add('open');
  $('#cart-backdrop').classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  $('#close-cart').focus();
}
function closeCart() {
  drawer.classList.remove('open');
  $('#cart-backdrop').classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
}
document.addEventListener('click', (e) => {
  if (e.target.closest('#open-cart')) openCart();
});
$('#close-cart').addEventListener('click', closeCart);
$('#cart-backdrop').addEventListener('click', closeCart);
document.addEventListener('keydown', (e) => e.key === 'Escape' && closeCart());
window.addEventListener('cart:change', () => renderCart());

function renderCart() {
  if (!state.cfg) return;
  const p = state.cfg.product;
  const body = $('#cart-body');
  const foot = $('#cart-footer');
  body.replaceChildren();
  foot.replaceChildren();
  const qty = Math.min(cart.get().qty, state.max);
  if (!qty) {
    body.append(el('p', { class: 'empty' }, 'Seu carrinho está vazio.'));
    return;
  }
  const input = el('input', { type: 'number', min: 1, value: qty, 'aria-label': 'Quantidade no carrinho' });
  input.addEventListener('change', () => cart.set(Math.min(Math.max(1, Number(input.value) || 1), state.max)));
  body.append(
    el(
      'div',
      { class: 'cart-item' },
      el('img', { src: p.image, alt: '' }),
      el(
        'div',
        {},
        el('div', { class: 'name' }, p.name),
        el('div', { class: 'unit' }, `${money(p.priceCents)} cada`),
        el(
          'div',
          { class: 'row' },
          el(
            'div',
            { class: 'qty' },
            el('button', { type: 'button', 'aria-label': 'Diminuir', disabled: qty <= 1, onclick: () => cart.set(qty - 1) }, '−'),
            input,
            el('button', { type: 'button', 'aria-label': 'Aumentar', disabled: qty >= state.max, onclick: () => cart.set(qty + 1) }, '+')
          ),
          el('button', { class: 'link-btn', type: 'button', onclick: () => cart.clear() }, 'Remover')
        )
      )
    )
  );
  foot.append(
    el(
      'div',
      { class: 'totals' },
      el('div', {}, el('span', {}, 'Subtotal dos produtos'), el('strong', {}, money(qty * p.priceCents))),
      el('div', { class: 'muted' }, el('span', {}, 'Entrega'), el('span', {}, 'calculada no checkout'))
    ),
    el('a', { class: 'btn btn-gold btn-block', href: '/checkout' }, 'Finalizar compra')
  );
}

/* ---------- calculadora de frete ---------- */
$('#cep-calc').addEventListener('input', (e) => (e.target.value = masks.cep(e.target.value)));
$('#cep-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('#cep-result');
  const cep = digits($('#cep-calc').value);
  if (cep.length !== 8) {
    out.textContent = 'Digite um CEP com 8 números.';
    return;
  }
  out.textContent = 'Consultando…';
  const qty = Math.max(1, cart.get().qty || state.qty);
  try {
    const r = await api(`/api/cep/${cep}?qty=${qty}`);
    const a = r.address;
    out.replaceChildren();
    out.append(el('div', {}, `${a.street ? `${a.street}, ` : ''}${a.neighborhood ? `${a.neighborhood} — ` : ''}${a.city}/${a.uf}`));
    if (!r.quote.available) out.append(el('div', { class: 'soldout' }, r.quote.message));
    else
      out.append(
        el(
          'div',
          { style: 'margin-top:6px;color:var(--ivory)' },
          `Entrega para ${qty} unidade(s): `,
          el('strong', { class: 'gold-text' }, r.quote.free ? 'Grátis' : money(r.quote.shippingCents))
        ),
        el('div', {}, r.quote.message)
      );
  } catch (err) {
    out.textContent = err.message;
  }
});

init();
