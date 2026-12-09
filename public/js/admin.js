import { $, $$, el, money, masks, fill } from './common.js';

const main = $('#admin-main');

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api/admin${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    location.replace('/admin/login');
    throw new Error('Sessão expirada.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Erro ao salvar.');
  return data;
}

const PAY = {
  awaiting_payment: ['Aguardando pagamento', 'b-mute'],
  pending: ['Pendente', 'b-warn'],
  approved: ['Aprovado', 'b-ok'],
  rejected: ['Recusado', 'b-bad'],
  expired: ['Expirado', 'b-mute'],
  refunded: ['Estornado', 'b-info'],
  review: ['Em revisão', 'b-bad'],
  cancelled: ['Cancelado', 'b-mute'],
  in_process: ['Em análise', 'b-warn'],
  charged_back: ['Chargeback', 'b-bad'],
};
const FUL = {
  waiting_payment: ['Aguardando pagamento', 'b-mute'],
  to_ship: ['A enviar', 'b-warn'],
  shipped: ['Saiu para entrega', 'b-info'],
  delivered: ['Entregue', 'b-ok'],
  cancelled: ['Cancelado', 'b-mute'],
};
const badge = (map, k) => el('span', { class: `badge ${(map[k] || [k, 'b-mute'])[1]}` }, (map[k] || [k])[0]);
const dt = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const method = (m) => (m === 'pix' ? 'PIX' : m === 'card' ? 'Cartão' : '—');
const toCents = (s) => {
  const v = String(s).trim().replace(/\./g, '').replace(',', '.');
  if (v === '') return null;
  const n = Math.round(Number(v) * 100);
  return Number.isFinite(n) ? n : NaN;
};
const fromCents = (c) => (c / 100).toFixed(2).replace('.', ',');

function errorBox(msg) {
  return el('div', { class: 'alert alert-error', role: 'alert' }, msg);
}
function flash(container, msg, ok = true) {
  const box = el('div', { class: `alert ${ok ? 'alert-ok' : 'alert-error'}`, role: 'status' }, msg);
  container.querySelector('.flash')?.remove();
  box.classList.add('flash');
  container.prepend(box);
  setTimeout(() => box.remove(), 4000);
}

/* ---------------- Faturamento ---------------- */
async function viewDashboard() {
  const d = await api('/dashboard');
  const r = d.revenue;
  const count = (arr, k) => arr.find((x) => x.status === k)?.n ?? 0;
  const kpi = (label, value, sub) => el('div', { class: 'kpi' }, el('div', { class: 'label' }, label), el('div', { class: 'value gold-text' }, value), sub ? el('div', { class: 'sub' }, sub) : null);

  // últimos 30 dias
  const days = [];
  const byDay = Object.fromEntries(d.daily.map((x) => [x.day, x]));
  for (let i = 29; i >= 0; i--) {
    const dte = new Date(Date.now() - 3 * 3600_000 - i * 86400_000).toISOString().slice(0, 10);
    days.push({ day: dte, total: byDay[dte]?.total ?? 0, orders: byDay[dte]?.orders ?? 0 });
  }
  const max = Math.max(1, ...days.map((x) => x.total));
  const bars = el('div', { class: 'bars', role: 'img', 'aria-label': 'Faturamento diário dos últimos 30 dias' },
    days.map((x) => el('div', {
      class: 'bar',
      style: `height:${Math.max(x.total ? 4 : 1, (x.total / max) * 100)}%;${x.total ? '' : 'opacity:.25'}`,
      'data-tip': `${x.day.split('-').reverse().slice(0, 2).join('/')}: ${money(x.total)} (${x.orders} ped.)`,
    })));

  fill(main, 
    el('h1', {}, 'Faturamento'),
    d.alerts.length
      ? el('div', { class: 'alert alert-error' }, el('strong', {}, 'Atenção: '), ...d.alerts.slice(0, 3).map((a) => el('div', {}, `${a.order_id}: ${a.message}`)))
      : null,
    el('div', { class: 'kpis' },
      kpi('Faturamento total', money(r.totalCents), `${r.orders} pedidos pagos`),
      kpi('Hoje', money(r.todayCents), `${r.todayOrders} pedido(s)`),
      kpi('Produtos', money(r.productsCents), `${r.units} panetone(s) vendidos`),
      kpi('Fretes cobrados', money(r.shippingCents)),
      kpi('Ticket médio', money(r.averageTicketCents)),
      kpi('Estoque disponível', String(d.stock.available), `${d.stock.reservedInOpenOrders} reservado(s) em pedidos abertos`)
    ),
    el('div', { class: 'two-col' },
      el('div', { class: 'card' }, el('h3', {}, 'Últimos 30 dias'), bars, el('div', { class: 'bars-legend' }, el('span', {}, days[0].day.split('-').reverse().join('/')), el('span', {}, 'hoje'))),
      el('div', { class: 'card' },
        el('h3', {}, 'Entregas (pedidos pagos)'),
        el('div', { class: 'kpis', style: 'grid-template-columns:repeat(3,1fr);margin:0' },
          kpi('A enviar', String(count(d.byFulfillment, 'to_ship'))),
          kpi('Em rota', String(count(d.byFulfillment, 'shipped'))),
          kpi('Entregues', String(count(d.byFulfillment, 'delivered')))),
        el('h3', { style: 'margin-top:18px' }, 'Pagamentos'),
        el('div', { class: 'actions' }, d.byPayment.map((p) => el('span', {}, badge(PAY, p.status), ` ${p.n}  `))),
        el('h3', { style: 'margin-top:18px' }, 'Por forma de pagamento'),
        el('div', {}, d.byMethod.length ? d.byMethod.map((m) => el('div', {}, `${method(m.method)}: ${m.n} pedido(s) · ${money(m.total)}`)) : el('span', { class: 'hint' }, 'Nenhuma venda ainda.'))
      )
    )
  );
}

/* ---------------- Pedidos ---------------- */
const orderFilters = { payment: '', fulfillment: '', q: '', page: 1 };
async function viewOrders() {
  const qs = new URLSearchParams(Object.entries(orderFilters).filter(([, v]) => v)).toString();
  const d = await api(`/orders?${qs}`);
  const sel = (id, label, map, key) => {
    const s = el('select', { id }, el('option', { value: '' }, 'Todos'), Object.entries(map).filter(([k]) => k !== 'in_process' && k !== 'charged_back').map(([k, [l]]) => el('option', { value: k, selected: orderFilters[key] === k }, l)));
    s.addEventListener('change', () => { orderFilters[key] = s.value; orderFilters.page = 1; viewOrders(); });
    return el('div', { class: 'field' }, el('label', { for: id }, label), s);
  };
  const search = el('input', { id: 'f-q', placeholder: 'Nº, nome, e-mail, CPF, telefone', value: orderFilters.q });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { orderFilters.q = search.value.trim(); orderFilters.page = 1; viewOrders(); } });

  const quick = (label, payment, fulfillment) => el('button', {
    class: 'btn btn-ghost btn-sm', type: 'button',
    onclick: () => { Object.assign(orderFilters, { payment, fulfillment, q: '', page: 1 }); viewOrders(); },
  }, label);

  fill(main, 
    el('h1', {}, 'Pedidos'),
    el('div', { class: 'actions', style: 'margin-bottom:14px' },
      quick('Todos', '', ''), quick('A enviar', 'approved', 'to_ship'), quick('Em rota', 'approved', 'shipped'),
      quick('Entregues', 'approved', 'delivered'), quick('Pagamento pendente', 'pending', ''), quick('Aguardando pagamento', 'awaiting_payment', '')),
    el('div', { class: 'toolbar' }, sel('f-pay', 'Pagamento', PAY, 'payment'), sel('f-ful', 'Entrega', FUL, 'fulfillment'),
      el('div', { class: 'field', style: 'flex:1' }, el('label', { for: 'f-q' }, 'Buscar (Enter)'), search)),
    el('div', { class: 'table-wrap' },
      el('table', {},
        el('thead', {}, el('tr', {}, ['Pedido', 'Data', 'Cliente', 'Cidade', 'Qtd', 'Total', 'Pagamento', 'Forma', 'Entrega'].map((h, i) => el('th', { class: [4, 5].includes(i) ? 'num' : '' }, h)))),
        el('tbody', {}, d.orders.length ? d.orders.map((o) => el('tr', { class: 'clickable', tabindex: 0, onclick: () => openOrder(o.id), onkeydown: (e) => e.key === 'Enter' && openOrder(o.id) },
          el('td', {}, el('strong', {}, o.id)), el('td', {}, dt(o.created_at)), el('td', {}, o.customer_name), el('td', {}, `${o.city}/${o.uf}`),
          el('td', { class: 'num' }, o.quantity), el('td', { class: 'num' }, money(o.total_cents)), el('td', {}, badge(PAY, o.payment_status)),
          el('td', {}, method(o.payment_method)), el('td', {}, badge(FUL, o.fulfillment_status))))
          : el('tr', {}, el('td', { colspan: 9, class: 'hint' }, 'Nenhum pedido encontrado.'))))),
    pager(d, (p) => { orderFilters.page = p; viewOrders(); })
  );
}

function pager(d, go) {
  return el('div', { class: 'pager' }, `${d.total} registro(s) · página ${d.page} de ${d.pages}`,
    el('button', { class: 'btn btn-ghost btn-sm', disabled: d.page <= 1, onclick: () => go(d.page - 1) }, '‹'),
    el('button', { class: 'btn btn-ghost btn-sm', disabled: d.page >= d.pages, onclick: () => go(d.page + 1) }, '›'));
}

const modal = $('#modal');
function closeModal() { modal.hidden = true; }
modal.addEventListener('click', (e) => e.target === modal && closeModal());
document.addEventListener('keydown', (e) => e.key === 'Escape' && closeModal());

async function openOrder(id) {
  modal.hidden = false;
  const body = $('#modal-body');
  fill(body, el('p', {}, 'Carregando…'));
  try {
    renderOrder(await api(`/orders/${encodeURIComponent(id)}`));
  } catch (e) {
    fill(body, errorBox(e.message));
  }
}

function renderOrder({ order: o, payments, events }) {
  const body = $('#modal-body');
  const notes = el('textarea', { rows: 3, id: 'notes' }, o.admin_notes);
  const setFul = (status) => async () => {
    try {
      renderOrder(await api(`/orders/${o.id}`, { method: 'PATCH', body: { fulfillmentStatus: status } }));
      flash($('#modal-body'), 'Status de entrega atualizado.');
      route();
    } catch (e) { flash($('#modal-body'), e.message, false); }
  };
  const paid = o.payment_status === 'approved';
  fill(body, 
    el('button', { class: 'icon-btn close', 'aria-label': 'Fechar', onclick: closeModal }, '×'),
    el('h2', {}, `Pedido ${o.id}`),
    el('div', { class: 'actions', style: 'margin-bottom:16px' }, badge(PAY, o.payment_status), badge(FUL, o.fulfillment_status), o.cep_verified ? null : el('span', { class: 'badge b-warn' }, 'CEP não verificado no ViaCEP')),
    el('div', { class: 'two-col' },
      el('div', {},
        el('h3', {}, 'Cliente e entrega'),
        el('dl', { class: 'kv' },
          el('dt', {}, 'Nome'), el('dd', {}, o.customer_name),
          el('dt', {}, 'E-mail'), el('dd', {}, el('a', { href: `mailto:${o.email}` }, o.email)),
          el('dt', {}, 'Telefone'), el('dd', {}, el('a', { href: `https://wa.me/55${o.phone}`, target: '_blank', rel: 'noopener' }, masks.phone(o.phone))),
          el('dt', {}, 'CPF'), el('dd', {}, masks.cpf(o.cpf)),
          el('dt', {}, 'Endereço'), el('dd', {}, `${o.street}, ${o.number}${o.complement ? ` – ${o.complement}` : ''}`),
          el('dt', {}, 'Bairro'), el('dd', {}, o.neighborhood),
          el('dt', {}, 'Cidade'), el('dd', {}, `${o.city}/${o.uf} · CEP ${masks.cep(o.cep)}`),
          o.reference ? [el('dt', {}, 'Referência'), el('dd', {}, o.reference)] : null)),
      el('div', {},
        el('h3', {}, 'Valores'),
        el('dl', { class: 'kv' },
          el('dt', {}, 'Produto'), el('dd', {}, `${o.quantity}x ${o.product_name} (${money(o.unit_price_cents)})`),
          el('dt', {}, 'Produtos'), el('dd', {}, money(o.subtotal_cents)),
          el('dt', {}, 'Frete'), el('dd', {}, money(o.shipping_cents)),
          el('dt', {}, 'Total'), el('dd', {}, el('strong', { class: 'gold-text' }, money(o.total_cents))),
          el('dt', {}, 'Criado em'), el('dd', {}, dt(o.created_at)),
          el('dt', {}, 'Pago em'), el('dd', {}, dt(o.paid_at)),
          el('dt', {}, 'Enviado em'), el('dd', {}, dt(o.shipped_at)),
          el('dt', {}, 'Entregue em'), el('dd', {}, dt(o.delivered_at))))),
    el('h3', { style: 'margin-top:20px' }, 'Entrega'),
    el('div', { class: 'actions' },
      el('button', { class: 'btn btn-ghost btn-sm', disabled: !paid || o.fulfillment_status === 'to_ship', onclick: setFul('to_ship') }, 'A enviar'),
      el('button', { class: 'btn btn-gold btn-sm', disabled: !paid || o.fulfillment_status === 'shipped', onclick: setFul('shipped') }, 'Saiu para entrega'),
      el('button', { class: 'btn btn-gold btn-sm', disabled: !paid || o.fulfillment_status === 'delivered', onclick: setFul('delivered') }, 'Marcar como entregue'),
      el('button', { class: 'btn btn-ghost btn-sm', disabled: o.fulfillment_status === 'cancelled', onclick: () => confirm('Marcar a entrega como cancelada? (Estornos são feitos no Mercado Pago.)') && setFul('cancelled')() }, 'Cancelar entrega')),
    el('h3', { style: 'margin-top:20px' }, 'Pagamentos no Mercado Pago'),
    el('div', { class: 'table-wrap' }, el('table', {},
      el('thead', {}, el('tr', {}, ['ID MP', 'Forma', 'Status', 'Detalhe', 'Valor', 'Líquido', 'Parcelas', 'Cartão', 'Atualizado'].map((h) => el('th', {}, h)))),
      el('tbody', {}, payments.length ? payments.map((p) => el('tr', {},
        el('td', {}, p.mp_payment_id), el('td', {}, method(p.method)), el('td', {}, badge(PAY, p.status)), el('td', {}, p.status_detail || '—'),
        el('td', { class: 'num' }, money(p.amount_cents)), el('td', { class: 'num' }, p.net_received_cents != null ? money(p.net_received_cents) : '—'),
        el('td', {}, p.installments ?? '—'), el('td', {}, p.card ? `•••• ${p.card.lastFour}` : '—'), el('td', {}, dt(p.updated_at))))
        : el('tr', {}, el('td', { colspan: 9, class: 'hint' }, 'Nenhuma tentativa de pagamento.'))))),
    el('div', { class: 'actions', style: 'margin-top:10px' },
      el('button', {
        class: 'btn btn-ghost btn-sm', disabled: !payments.length,
        onclick: async (e) => {
          e.target.disabled = true;
          try { renderOrder(await api(`/orders/${o.id}/refresh`, { method: 'POST' })); flash($('#modal-body'), 'Consultado no Mercado Pago.'); route(); }
          catch (err) { flash($('#modal-body'), err.message, false); e.target.disabled = false; }
        },
      }, 'Consultar no Mercado Pago agora')),
    el('h3', { style: 'margin-top:20px' }, 'Observações internas'),
    el('div', { class: 'field' }, notes),
    el('button', {
      class: 'btn btn-ghost btn-sm', style: 'margin-top:8px',
      onclick: async () => {
        try { renderOrder(await api(`/orders/${o.id}`, { method: 'PATCH', body: { notes: $('#notes').value } })); flash($('#modal-body'), 'Observação salva.'); }
        catch (e) { flash($('#modal-body'), e.message, false); }
      },
    }, 'Salvar observação'),
    el('h3', { style: 'margin-top:20px' }, 'Histórico'),
    el('ul', { class: 'timeline' }, events.map((ev) => el('li', { class: ev.type === 'alert' ? 'alert-ev' : '' }, el('time', {}, dt(ev.created_at)), ev.message)))
  );
}

/* ---------------- Pagamentos ---------------- */
const payFilters = { status: '', page: 1 };
async function viewPayments() {
  const qs = new URLSearchParams(Object.entries(payFilters).filter(([, v]) => v)).toString();
  const d = await api(`/payments?${qs}`);
  const s = el('select', { id: 'p-status' }, el('option', { value: '' }, 'Todos'),
    ['approved', 'pending', 'in_process', 'rejected', 'cancelled', 'refunded', 'charged_back'].map((k) => el('option', { value: k, selected: payFilters.status === k }, PAY[k][0])));
  s.addEventListener('change', () => { payFilters.status = s.value; payFilters.page = 1; viewPayments(); });
  fill(main, 
    el('h1', {}, 'Pagamentos'),
    el('p', { class: 'hint' }, 'Cada tentativa registrada no Mercado Pago. O status é sempre o retornado pela API do Mercado Pago.'),
    el('div', { class: 'toolbar' }, el('div', { class: 'field' }, el('label', { for: 'p-status' }, 'Status'), s)),
    el('div', { class: 'table-wrap' }, el('table', {},
      el('thead', {}, el('tr', {}, ['ID MP', 'Pedido', 'Cliente', 'Forma', 'Status', 'Detalhe', 'Valor', 'Criado'].map((h) => el('th', {}, h)))),
      el('tbody', {}, d.payments.length ? d.payments.map((p) => el('tr', { class: 'clickable', onclick: () => openOrder(p.order_id) },
        el('td', {}, p.mp_payment_id), el('td', {}, p.order_id), el('td', {}, p.customer_name), el('td', {}, method(p.method)),
        el('td', {}, badge(PAY, p.status)), el('td', {}, p.status_detail || '—'), el('td', { class: 'num' }, money(p.amount_cents)), el('td', {}, dt(p.created_at))))
        : el('tr', {}, el('td', { colspan: 8, class: 'hint' }, 'Nenhum pagamento ainda.'))))),
    pager(d, (p) => { payFilters.page = p; viewPayments(); })
  );
}

/* ---------------- Produto e estoque ---------------- */
async function viewProduct() {
  const { product: p } = await api('/product');
  const f = (id, label, value, attrs = {}) => el('div', { class: 'field' }, el('label', { for: id }, label), el('input', { id, value, ...attrs }));
  const form = el('form', { class: 'card', novalidate: true },
    el('h3', {}, p.name),
    el('div', { class: 'grid-2' },
      f('price', 'Preço promocional (R$)', fromCents(p.price_cents), { inputmode: 'decimal', required: true }),
      f('original', 'Preço original "De" (R$) — 0 para ocultar', fromCents(p.original_price_cents), { inputmode: 'decimal' })),
    el('div', { class: 'grid-2', style: 'margin-top:12px' },
      f('stock', 'Estoque disponível (unidades)', p.stock, { type: 'number', min: 0, step: 1 }),
      el('div', { class: 'field' }, el('label', {}, 'Venda'), el('label', { class: 'check' }, el('input', { type: 'checkbox', id: 'active', checked: p.active === 1 }), 'Produto ativo na loja'))),
    el('div', { class: 'field', style: 'margin-top:12px' }, el('label', { for: 'desc' }, 'Descrição'), el('textarea', { id: 'desc', rows: 3 }, p.description)),
    f('image', 'Imagem (caminho em /img/ ou URL https)', p.image),
    el('p', { class: 'hint' }, 'Para usar a foto real do produto, envie o arquivo para public/img/ (ex.: /img/panetone.jpg) e informe o caminho acima.'),
    el('button', { class: 'btn btn-gold', type: 'submit', style: 'margin-top:12px' }, 'Salvar'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const price = toCents($('#price').value);
    const original = toCents($('#original').value) ?? 0;
    if (!Number.isFinite(price) || !Number.isFinite(original)) return flash(form, 'Valores inválidos. Use o formato 59,90.', false);
    try {
      await api('/product', { method: 'PUT', body: {
        priceCents: price, originalPriceCents: original, stock: Number($('#stock').value),
        active: $('#active').checked, description: $('#desc').value, image: $('#image').value,
      } });
      flash(form, 'Produto atualizado. Os novos valores valem para os próximos pedidos.');
    } catch (err) { flash(form, err.message, false); }
  });
  fill(main, el('h1', {}, 'Produto e estoque'),
    el('p', { class: 'hint' }, 'O estoque é reservado quando o cliente gera o pedido e devolvido automaticamente se o pagamento expirar.'), form);
}

/* ---------------- Frete ---------------- */
async function viewShipping() {
  const { shipping: s, ufs } = await api('/shipping');
  const money2 = (id, label, cents) => el('div', { class: 'field' }, el('label', { for: id }, label), el('input', { id, inputmode: 'decimal', value: fromCents(cents) }));
  const modeSel = el('select', { id: 'mode' }, el('option', { value: 'fixed', selected: s.mode === 'fixed' }, 'Valor único para todo o Brasil'), el('option', { value: 'by_uf', selected: s.mode === 'by_uf' }, 'Tabela por estado (UF)'));
  const ufGrid = el('div', { class: 'uf-grid' }, ufs.map((uf) => el('div', { class: 'uf-cell' },
    el('input', { type: 'checkbox', id: `al-${uf}`, checked: !s.allowedUfs.length || s.allowedUfs.includes(uf), 'aria-label': `Entregar em ${uf}` }),
    el('label', { for: `al-${uf}` }, uf),
    el('input', { type: 'text', id: `uf-${uf}`, inputmode: 'decimal', placeholder: 'padrão', value: s.ufTable[uf] != null ? fromCents(s.ufTable[uf]) : '', 'aria-label': `Frete ${uf}` }))));
  const tableHint = el('p', { class: 'hint' });
  const syncMode = () => (tableHint.textContent = modeSel.value === 'by_uf'
    ? 'Preencha o valor por estado (R$). Estados em branco usam o valor padrão.'
    : 'No modo "valor único", os valores por estado são ignorados. Desmarque os estados onde NÃO entrega.');
  modeSel.addEventListener('change', syncMode);
  syncMode();

  const form = el('form', { class: 'card', novalidate: true },
    el('div', { class: 'grid-2' }, el('div', { class: 'field' }, el('label', { for: 'mode' }, 'Forma de cálculo'), modeSel), money2('fixed', 'Valor padrão do frete (R$)', s.fixedCents)),
    el('div', { class: 'grid-2', style: 'margin-top:12px' },
      money2('extra', 'Acréscimo por unidade adicional (R$)', s.perExtraUnitCents),
      money2('free', 'Frete grátis a partir de (R$) — 0 desativa', s.freeAboveCents)),
    el('div', { class: 'field', style: 'margin-top:12px' }, el('label', { for: 'eta' }, 'Prazo exibido ao cliente'), el('input', { id: 'eta', value: s.etaText })),
    el('h3', { style: 'margin-top:20px' }, 'Área de entrega e valores por estado'),
    tableHint,
    el('div', { class: 'actions', style: 'margin-bottom:10px' },
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => $$('[id^="al-"]').forEach((c) => (c.checked = true)) }, 'Marcar todos'),
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => $$('[id^="al-"]').forEach((c) => (c.checked = false)) }, 'Desmarcar todos')),
    ufGrid,
    el('button', { class: 'btn btn-gold', type: 'submit', style: 'margin-top:16px' }, 'Salvar frete'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ufTable = {};
    for (const uf of ufs) {
      const v = $(`#uf-${uf}`).value;
      if (v.trim() !== '') ufTable[uf] = toCents(v);
    }
    const allowed = ufs.filter((uf) => $(`#al-${uf}`).checked);
    if (!allowed.length) return flash(form, 'Selecione pelo menos um estado de entrega.', false);
    try {
      await api('/shipping', { method: 'PUT', body: {
        mode: modeSel.value, fixedCents: toCents($('#fixed').value) ?? 0, perExtraUnitCents: toCents($('#extra').value) ?? 0,
        freeAboveCents: toCents($('#free').value) ?? 0, etaText: $('#eta').value,
        ufTable, allowedUfs: allowed.length === ufs.length ? [] : allowed,
      } });
      flash(form, 'Frete atualizado.');
    } catch (err) { flash(form, err.message, false); }
  });
  fill(main, el('h1', {}, 'Frete'), form);
}

/* ---------------- Notificações ---------------- */
async function viewWebhooks() {
  const { events } = await api('/webhooks');
  fill(main, 
    el('h1', {}, 'Notificações do Mercado Pago'),
    el('p', { class: 'hint' }, 'Webhooks recebidos. Notificações com assinatura inválida são recusadas e não alteram pedidos.'),
    el('div', { class: 'table-wrap' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Recebido', 'Tipo', 'ID', 'Assinatura', 'Resultado'].map((h) => el('th', {}, h)))),
      el('tbody', {}, events.length ? events.map((w) => el('tr', {}, el('td', {}, dt(w.received_at)), el('td', {}, w.topic || '—'), el('td', {}, w.resource_id || '—'),
        el('td', {}, w.signature_valid ? el('span', { class: 'badge b-ok' }, 'válida') : el('span', { class: 'badge b-bad' }, 'inválida')), el('td', {}, w.result || '')))
        : el('tr', {}, el('td', { colspan: 5, class: 'hint' }, 'Nenhuma notificação recebida ainda.')))))
  );
}

/* ---------------- roteamento ---------------- */
const VIEWS = {
  'visao-geral': viewDashboard, pedidos: viewOrders, pagamentos: viewPayments,
  produto: viewProduct, frete: viewShipping, notificacoes: viewWebhooks,
};
async function route() {
  const tab = location.hash.replace('#/', '') || 'visao-geral';
  const view = VIEWS[tab] || viewDashboard;
  for (const a of $$('.admin-nav a')) a.classList.toggle('active', a.dataset.tab === tab);
  try {
    await view();
  } catch (e) {
    if (e.message !== 'Sessão expirada.') fill(main, errorBox(e.message));
  }
}
window.addEventListener('hashchange', route);
$('#logout').addEventListener('click', async () => {
  await api('/logout', { method: 'POST' }).catch(() => {});
  location.replace('/admin/login');
});

fetch('/api/admin/me').then((r) => r.json()).then((r) => (r.authenticated ? route() : location.replace('/admin/login')));
