// Sobe a loja localmente com simuladores do Mercado Pago e do ViaCEP (sem credenciais reais).
// Uso: npm run dev:mock  → http://localhost:3000  (admin: /admin, usuário "admin", senha "admin12345")
// CEPs disponíveis no simulador: 01310-100 (SP), 20040-002 (RJ), 30130-010 (MG), 69005-010 (AM).
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { startMpMock } from '../test/mocks/mp-mock.js';
import { startViaCepMock } from '../test/mocks/viacep-mock.js';

const port = Number(process.env.PORT || 3000);
const secret = 'dev-webhook-secret';
const mp = await startMpMock({ webhookSecret: secret, port: Number(process.env.MOCK_MP_PORT || 0) });
const viacep = await startViaCepMock();
const config = loadConfig({
  ...process.env,
  PORT: String(port),
  PUBLIC_URL: `http://localhost:${port}`,
  MP_MODE: 'mock',
  MP_API_BASE: mp.url,
  MP_ACCESS_TOKEN: mp.accessToken,
  MP_WEBHOOK_SECRET: secret,
  VIACEP_BASE: viacep.url,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || 'admin12345',
  SESSION_SECRET: 'dev-session-secret-dev-session-secret-123',
  DB_PATH: process.env.DB_PATH || 'data/dev-mock.db',
});
const app = createApp(config);
app.startBackgroundJobs();
app.listen(port, () => {
  console.log(`Loja (modo simulado) em ${config.publicUrl}`);
  console.log(`Simulador Mercado Pago: ${mp.url}  (aprovar PIX: POST ${mp.url}/__mock/payments/<id>/status {"status":"approved"})`);
});
