// Utilitários compartilhados: formatação, API, carrinho, cabeçalho e rodapé.

export const money = (cents) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return n;
}

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* sem corpo */
  }
  if (!res.ok) {
    const err = new Error(data?.error || 'Não foi possível concluir. Tente novamente.');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

let configPromise;
export const getConfig = () => (configPromise ??= api('/api/config'));

/* ---------- carrinho (apenas a quantidade; preços sempre vêm do servidor) ---------- */
const CART_KEY = 'de_cart_v1';
export const cart = {
  get() {
    try {
      const c = JSON.parse(localStorage.getItem(CART_KEY));
      return Number.isInteger(c?.qty) && c.qty > 0 ? c : { qty: 0 };
    } catch {
      return { qty: 0 };
    }
  },
  set(qty) {
    const q = Math.max(0, Math.floor(qty));
    if (q === 0) localStorage.removeItem(CART_KEY);
    else localStorage.setItem(CART_KEY, JSON.stringify({ qty: q }));
    window.dispatchEvent(new CustomEvent('cart:change', { detail: { qty: q } }));
  },
  clear() {
    this.set(0);
  },
};
window.addEventListener('storage', (e) => {
  if (e.key === CART_KEY) window.dispatchEvent(new CustomEvent('cart:change', { detail: cart.get() }));
});

export function toast(msg) {
  let t = $('.toast');
  if (!t) {
    t = el('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- layout ---------- */
export function renderChrome({ cartButton = true } = {}) {
  const header = el(
    'header',
    { class: 'site-header' },
    el(
      'div',
      { class: 'container' },
      el(
        'a',
        { class: 'brand', href: '/', 'aria-label': 'Doce Encanto — início' },
        el('img', { class: 'brand-logo', src: '/img/logo-dark.svg', alt: 'Doce Encanto — Panetones Especiais', width: 200, height: 60 })
      ),
      el(
        'nav',
        { class: 'nav', 'aria-label': 'Principal' },
        el('a', { href: '/#produto' }, 'Panetone'),
        el('a', { href: '/#entrega' }, 'Entrega'),
        el('a', { href: '/#duvidas' }, 'Dúvidas')
      ),
      cartButton
        ? el(
            'button',
            { class: 'cart-btn', type: 'button', id: 'open-cart', 'aria-label': 'Abrir carrinho' },
            iconBag(),
            el('span', {}, 'Carrinho'),
            el('span', { class: 'cart-count', id: 'cart-count' }, '0')
          )
        : el('span')
    )
  );
  document.body.prepend(header);

  const bokeh = el('div', { class: 'bokeh', 'aria-hidden': 'true' });
  const spots = [[8, 12, 90], [85, 8, 120], [70, 60, 70], [20, 70, 110], [50, 30, 60], [92, 80, 90], [35, 92, 60]];
  for (const [x, y, s] of spots)
    bokeh.append(el('span', { style: `left:${x}%;top:${y}%;width:${s}px;height:${s}px;animation-delay:${(x % 7) * -1.5}s` }));
  document.body.prepend(bokeh);

  const year = new Date().getFullYear();
  document.body.append(
    el(
      'footer',
      { class: 'site-footer' },
      el(
        'div',
        { class: 'container' },
        el('div', {}, el('img', { src: '/img/logo-dark.svg', alt: 'Doce Encanto — Panetones Especiais', width: 220, height: 66, style: 'margin-bottom:6px' }), el('div', {}, `© ${year} Doce Encanto · Entregas em domicílio`)),
        el('div', {}, 'Pagamentos processados com segurança pelo Mercado Pago · PIX e cartão de crédito')
      )
    )
  );

  const updateCount = () => {
    const c = $('#cart-count');
    if (c) c.textContent = String(cart.get().qty);
  };
  updateCount();
  window.addEventListener('cart:change', updateCount);
}

export function iconBag() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', '20');
  s.setAttribute('height', '20');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>';
  return s;
}

/* ---------- máscaras ---------- */
export const digits = (s) => String(s ?? '').replace(/\D/g, '');
export const masks = {
  cpf: (v) => digits(v).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'),
  cep: (v) => digits(v).slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2'),
  phone: (v) => {
    const d = digits(v).slice(0, 11);
    if (d.length <= 10) return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
    return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
  },
};

export function isValidCpf(value) {
  const cpf = digits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

/* ---------- sessão do pedido (para retomar o pagamento) ---------- */
const ORDER_KEY = 'de_order_v1';
export const orderSession = {
  get() {
    try {
      return JSON.parse(sessionStorage.getItem(ORDER_KEY));
    } catch {
      return null;
    }
  },
  set(v) {
    sessionStorage.setItem(ORDER_KEY, JSON.stringify(v));
  },
  clear() {
    sessionStorage.removeItem(ORDER_KEY);
  },
};

// Mensagens para os motivos de recusa do Mercado Pago (status_detail)
export const REJECTION_MESSAGES = {
  cc_rejected_bad_filled_card_number: 'Confira o número do cartão.',
  cc_rejected_bad_filled_date: 'Confira a data de validade.',
  cc_rejected_bad_filled_security_code: 'Confira o código de segurança (CVV).',
  cc_rejected_bad_filled_other: 'Confira os dados do cartão.',
  cc_rejected_call_for_authorize: 'Seu banco pediu autorização. Ligue para o banco e tente novamente.',
  cc_rejected_card_disabled: 'O cartão está bloqueado ou não ativado. Fale com o banco ou use outro cartão.',
  cc_rejected_duplicated_payment: 'Já existe um pagamento igual. Se precisar pagar de novo, use outro cartão ou PIX.',
  cc_rejected_high_risk: 'Pagamento recusado por segurança. Use outro cartão ou pague com PIX.',
  cc_rejected_insufficient_amount: 'Saldo/limite insuficiente. Use outro cartão ou pague com PIX.',
  cc_rejected_invalid_installments: 'O cartão não aceita esse número de parcelas.',
  cc_rejected_max_attempts: 'Limite de tentativas atingido. Use outro cartão ou pague com PIX.',
  cc_rejected_blacklist: 'Pagamento não autorizado. Use outro meio de pagamento.',
  cc_rejected_other_reason: 'O banco recusou o pagamento. Use outro cartão ou pague com PIX.',
};
export const rejectionMessage = (d) => REJECTION_MESSAGES[d] || 'O pagamento não foi aprovado. Tente outro cartão ou pague com PIX.';

export function statusPageFor(paymentStatus) {
  if (paymentStatus === 'approved') return '/pedido/aprovado';
  if (['rejected', 'expired', 'cancelled', 'refunded'].includes(paymentStatus)) return '/pedido/recusado';
  return '/pedido/pendente';
}

/** Substitui o conteúdo de um nó ignorando itens nulos/falsos. */
export const fill = (node, ...kids) => node.replaceChildren(...kids.flat(Infinity).filter((x) => x != null && x !== false));
