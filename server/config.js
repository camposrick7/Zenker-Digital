// Configuração lida das variáveis de ambiente.
// Credenciais privadas (MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET, SESSION_SECRET, senha do admin)
// ficam somente no servidor e nunca são enviadas ao navegador.

function int(v, def) {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? n : def;
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const mpMode = env.MP_MODE === 'mock' ? 'mock' : 'live';

  const config = {
    production,
    port: int(env.PORT, 3000),
    publicUrl: (env.PUBLIC_URL || `http://localhost:${int(env.PORT, 3000)}`).replace(/\/+$/, ''),
    dbPath: env.DB_PATH || 'data/loja.db',
    trustProxy: env.TRUST_PROXY ? (/^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY) : false,
    storeName: env.STORE_NAME || 'Doce Encanto',
    mp: {
      mode: mpMode,
      accessToken: env.MP_ACCESS_TOKEN || '',
      publicKey: env.MP_PUBLIC_KEY || '',
      webhookSecret: env.MP_WEBHOOK_SECRET || '',
      apiBase: (env.MP_API_BASE || 'https://api.mercadopago.com').replace(/\/+$/, ''),
      statementDescriptor: (env.MP_STATEMENT_DESCRIPTOR || 'DOCEENCANTO').slice(0, 13),
      maxInstallments: Math.min(12, Math.max(1, int(env.MP_MAX_INSTALLMENTS, 12))),
    },
    viacepBase: (env.VIACEP_BASE || 'https://viacep.com.br').replace(/\/+$/, ''),
    admin: {
      user: env.ADMIN_USER || 'admin',
      password: env.ADMIN_PASSWORD || '',
      passwordHash: env.ADMIN_PASSWORD_HASH || '',
    },
    sessionSecret: env.SESSION_SECRET || '',
    orderTtlMinutes: int(env.ORDER_TTL_MINUTES, 60),
    pixTtlMinutes: Math.max(30, int(env.PIX_TTL_MINUTES, 30)),
    maxQtyPerOrder: Math.max(1, int(env.MAX_QTY_PER_ORDER, 20)),
    sweepIntervalMs: int(env.SWEEP_INTERVAL_MS, 60_000),
  };

  const problems = [];
  if (!config.admin.password && !config.admin.passwordHash) problems.push('ADMIN_PASSWORD_HASH (ou ADMIN_PASSWORD)');
  if (config.sessionSecret.length < 32) problems.push('SESSION_SECRET (mínimo 32 caracteres)');
  if (mpMode === 'live') {
    if (!config.mp.accessToken) problems.push('MP_ACCESS_TOKEN');
    if (!config.mp.publicKey) problems.push('MP_PUBLIC_KEY');
    if (!config.mp.webhookSecret) problems.push('MP_WEBHOOK_SECRET');
  }
  if (production) {
    if (mpMode === 'mock') problems.push('MP_MODE=mock não é permitido em produção');
    if (!config.publicUrl.startsWith('https://')) problems.push('PUBLIC_URL precisa ser https:// em produção');
  }
  config.problems = problems;
  return config;
}
