import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';
import { clearCepCache } from '../server/lib/viacep.js';
import { startMpMock } from './mocks/mp-mock.js';
import { startViaCepMock } from './mocks/viacep-mock.js';

export const WEBHOOK_SECRET = 'whsec-test-1234567890';
export const ADMIN_PASSWORD = 'senha-admin-teste';

export async function startStack(overrides = {}) {
  clearCepCache();
  const mp = await startMpMock({ webhookSecret: WEBHOOK_SECRET });
  const viacep = await startViaCepMock();
  const config = loadConfig({
    MP_MODE: 'mock',
    MP_API_BASE: mp.url,
    MP_ACCESS_TOKEN: mp.accessToken,
    MP_WEBHOOK_SECRET: WEBHOOK_SECRET,
    VIACEP_BASE: viacep.url,
    ADMIN_PASSWORD,
    SESSION_SECRET: 'x'.repeat(40),
    SWEEP_INTERVAL_MS: '0',
    ...overrides,
  });
  const logs = [];
  const app = createApp(config, { db: openDb(':memory:'), log: (m) => logs.push(m) });
  const server = await new Promise((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  config.publicUrl = base; // notification_url aponta para este servidor

  async function api(method, path, body, headers = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* não-JSON */
    }
    return { status: res.status, body: json, headers: res.headers, text };
  }

  async function adminLogin() {
    const r = await api('POST', '/api/admin/login', { user: 'admin', password: ADMIN_PASSWORD });
    const cookie = r.headers.get('set-cookie').split(';')[0];
    return (method, path, body) => api(method, path, body, { Cookie: cookie, 'X-Requested-With': 'fetch' });
  }

  return {
    base, app, db: app.ctx.db, config, mp, viacep, api, adminLogin, logs,
    close: async () => {
      await new Promise((r) => server.close(r));
      await mp.close();
      await viacep.close();
    },
  };
}

export const validCheckout = (over = {}) => ({
  customer: { name: 'Maria Souza', email: 'maria@example.com', phone: '(11) 98765-4321', cpf: '529.982.247-25' },
  address: {
    cep: '01310-100', street: 'Avenida Paulista', number: '1000', complement: 'Apto 12',
    neighborhood: 'Bela Vista', city: 'São Paulo', uf: 'SP', reference: '',
  },
  quantity: 2,
  ...over,
});

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(fn, { timeout = 3000, interval = 25 } = {}) {
  const start = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - start > timeout) throw new Error('waitFor: tempo esgotado');
    await wait(interval);
  }
}
