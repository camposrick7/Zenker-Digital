// Cálculo do frete a partir da configuração feita no painel administrativo.
// O valor é sempre calculado no servidor; o navegador apenas exibe.

export function parseShippingSettings(s) {
  let table = {};
  try {
    table = JSON.parse(s.shipping_uf_table || '{}') || {};
  } catch {
    table = {};
  }
  const allowed = String(s.shipping_allowed_ufs || '')
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
  return {
    mode: s.shipping_mode === 'by_uf' ? 'by_uf' : 'fixed',
    fixedCents: Math.max(0, Number(s.shipping_fixed_cents) || 0),
    ufTable: table,
    allowedUfs: allowed,
    freeAboveCents: Math.max(0, Number(s.shipping_free_above_cents) || 0),
    perExtraUnitCents: Math.max(0, Number(s.shipping_per_extra_unit_cents) || 0),
    etaText: s.shipping_eta_text || '',
  };
}

/**
 * @returns {{available: boolean, shippingCents: number, message: string, free: boolean}}
 */
export function quoteShipping(settings, { uf, subtotalCents, quantity }) {
  const cfg = parseShippingSettings(settings);
  if (cfg.allowedUfs.length && !cfg.allowedUfs.includes(uf)) {
    return {
      available: false,
      shippingCents: 0,
      free: false,
      message: `Ainda não entregamos em ${uf}. Atendemos: ${cfg.allowedUfs.join(', ')}.`,
    };
  }
  let base = cfg.fixedCents;
  if (cfg.mode === 'by_uf' && Number.isFinite(Number(cfg.ufTable[uf]))) base = Math.max(0, Number(cfg.ufTable[uf]));
  let cents = base + cfg.perExtraUnitCents * Math.max(0, quantity - 1);
  let free = false;
  if (cfg.freeAboveCents > 0 && subtotalCents >= cfg.freeAboveCents) {
    cents = 0;
    free = true;
  }
  return { available: true, shippingCents: Math.round(cents), free, message: cfg.etaText };
}
