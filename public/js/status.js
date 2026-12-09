// Páginas de status do pedido. O status exibido é SEMPRE o do servidor (confirmado pelo Mercado Pago);
// chegar em /pedido/aprovado não aprova nada — se o pedido não estiver pago, o cliente é redirecionado.
import { $, el, api, money, renderChrome, masks, orderSession, statusPageFor, rejectionMessage, cart, fill } from './common.js';

renderChrome({ cartButton: false });

const page = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const saved = orderSession.get();
const id = params.get('id') || saved?.id;
const token = params.get('t') || saved?.token;
const card = $('#status-card');

const FULFILLMENT = {
  waiting_payment: 'Aguardando pagamento',
  to_ship: 'Pagamento confirmado — preparando para envio',
  shipped: 'Saiu para entrega',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};

const link = (o) => `?id=${encodeURIComponent(o.id)}&t=${encodeURIComponent(token)}`;

function details(o) {
  const a = o.address;
  return el(
    'div',
    { class: 'order-box card', style: 'box-shadow:none;background:rgba(20,8,4,.45)' },
    el(
      'dl',
      {},
      el('dt', {}, 'Pedido'), el('dd', {}, el('strong', {}, o.id)),
      el('dt', {}, 'Produto'), el('dd', {}, `${o.item.quantity}x ${o.item.name} (${money(o.item.unitPriceCents)} cada)`),
      el('dt', {}, 'Produtos'), el('dd', {}, money(o.subtotalCents)),
      el('dt', {}, 'Entrega'), el('dd', {}, o.shippingCents ? money(o.shippingCents) : 'Grátis'),
      el('dt', {}, 'Total'), el('dd', {}, el('strong', { class: 'gold-text' }, money(o.totalCents))),
      el('dt', {}, 'Pagamento'), el('dd', {}, o.paymentMethod === 'pix' ? 'PIX' : o.paymentMethod === 'card' ? 'Cartão de crédito' : '—'),
      el('dt', {}, 'Entregar em'),
      el('dd', {}, `${a.street}, ${a.number}${a.complement ? ` – ${a.complement}` : ''}, ${a.neighborhood}, ${a.city}/${a.uf}, CEP ${masks.cep(a.cep)}`),
      el('dt', {}, 'Situação'), el('dd', {}, FULFILLMENT[o.fulfillmentStatus] ?? o.fulfillmentStatus)
    )
  );
}

function renderApproved(o) {
  cart.clear();
  fill(card, 
    el('div', { class: 'status-icon ok', 'aria-hidden': 'true' }, '✓'),
    el('div', { class: 'eyebrow' }, 'Pagamento confirmado'),
    el('h1', {}, 'Pedido ', el('span', { class: 'gold-text' }, 'aprovado!')),
    el('p', {}, `Obrigado, ${o.customer.name.split(' ')[0]}! Seu pagamento foi confirmado pelo Mercado Pago e seu panetone já está sendo preparado.`),
    o.shippingEta ? el('p', { class: 'hint' }, o.shippingEta) : null,
    details(o),
    el('p', { class: 'hint', style: 'margin-top:18px' }, 'Guarde o link desta página para acompanhar a entrega.'),
    el('a', { class: 'btn btn-ghost', href: '/', style: 'margin-top:8px' }, 'Voltar à loja')
  );
}

let pollTimer;
function renderPending(o) {
  const children = [
    el('div', { class: 'status-icon wait', 'aria-hidden': 'true' }, '⏳'),
    el('div', { class: 'eyebrow' }, o.paymentStatus === 'review' ? 'Em verificação' : 'Aguardando confirmação'),
    el('h1', {}, 'Pagamento ', el('span', { class: 'gold-text' }, 'pendente')),
  ];
  if (o.paymentStatus === 'review') {
    children.push(el('p', {}, 'Recebemos uma confirmação do Mercado Pago que precisa ser verificada pela nossa equipe. Entraremos em contato.'));
  } else if (o.pix) {
    children.push(
      el('p', {}, 'Pague o PIX abaixo pelo app do seu banco. Esta página atualiza sozinha assim que o pagamento for confirmado.'),
      el('img', { src: `data:image/png;base64,${o.pix.qrCodeBase64}`, alt: 'QR Code PIX', style: 'width:220px;height:220px;margin:12px auto;background:#fff;padding:10px;border-radius:14px' }),
      el('div', { class: 'copy-row field', style: 'max-width:520px;margin:0 auto' },
        el('input', { readonly: true, value: o.pix.qrCode, 'aria-label': 'Código PIX copia e cola', id: 'pix-code' }),
        el('button', {
          class: 'btn btn-gold btn-sm', type: 'button',
          onclick: async (e) => {
            await navigator.clipboard.writeText(o.pix.qrCode).catch(() => {});
            e.target.textContent = 'Copiado!';
          },
        }, 'Copiar'))
    );
  } else if (o.paymentMethod === 'card') {
    children.push(el('p', {}, 'Seu pagamento com cartão está em análise pelo Mercado Pago. Isso pode levar alguns minutos (em casos raros, até 2 dias úteis). Você não precisa pagar de novo.'));
  } else {
    children.push(el('p', {}, 'Ainda não recebemos a confirmação do pagamento.'), el('a', { class: 'btn btn-gold', href: `/checkout${link(o)}` }, 'Ir para o pagamento'));
  }
  children.push(el('p', { class: 'hint', style: 'margin-top:14px' }, el('span', { class: 'spinner', 'aria-hidden': 'true' }), ' Verificando automaticamente…'), details(o));
  fill(card, ...children);
  clearInterval(pollTimer);
  pollTimer = setInterval(load, 5000);
}

function renderRejected(o) {
  const canRetry = o.paymentStatus === 'rejected' && new Date(o.expiresAt) > new Date();
  const reason =
    o.paymentStatus === 'expired' ? 'O prazo para pagamento terminou e o pedido foi cancelado.'
      : o.paymentStatus === 'refunded' ? 'Este pagamento foi estornado.'
      : rejectionMessage(o.lastPayment?.statusDetail);
  fill(card, 
    el('div', { class: 'status-icon bad', 'aria-hidden': 'true' }, '✕'),
    el('div', { class: 'eyebrow' }, 'Pagamento não aprovado'),
    el('h1', {}, 'Pagamento ', el('span', { class: 'gold-text' }, o.paymentStatus === 'expired' ? 'expirado' : 'recusado')),
    el('p', {}, reason),
    el('p', { class: 'hint' }, 'Nenhum valor foi cobrado por esta tentativa.'),
    el(
      'div',
      { class: 'cta-row', style: 'justify-content:center' },
      canRetry
        ? el('a', { class: 'btn btn-gold', href: `/checkout${link(o)}` }, 'Tentar novamente')
        : el('a', { class: 'btn btn-gold', href: '/' }, 'Fazer novo pedido')
    ),
    details(o)
  );
}

async function load() {
  if (!id || !token) {
    fill(card, el('h1', {}, 'Pedido não encontrado'), el('p', {}, 'Use o link recebido ao finalizar a compra.'), el('a', { class: 'btn btn-gold', href: '/' }, 'Voltar à loja'));
    return;
  }
  let o;
  try {
    o = (await api(`/api/orders/${encodeURIComponent(id)}`, { headers: { 'x-order-token': token } })).order;
  } catch (err) {
    if (err.status === 404) {
      fill(card, el('h1', {}, 'Pedido não encontrado'), el('a', { class: 'btn btn-gold', href: '/' }, 'Voltar à loja'));
    }
    return;
  }
  const target = statusPageFor(o.paymentStatus);
  if (target !== `/pedido/${page}`) {
    clearInterval(pollTimer);
    location.replace(`${target}${link(o)}`);
    return;
  }
  if (page === 'aprovado') renderApproved(o);
  else if (page === 'pendente') {
    if (!pollTimer) renderPending(o);
  } else renderRejected(o);
}

load();
