import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { createMpClient } from './lib/mercadopago.js';
import { sweepExpired } from './lib/orders.js';
import { publicRoutes } from './routes/public.js';
import { adminRoutes } from './routes/admin.js';
import { webhookRoutes } from './routes/webhook.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function securityHeaders(config) {
  const mp = 'https://*.mercadopago.com https://*.mercadopago.com.br https://*.mercadolibre.com https://*.mercadolivre.com https://*.mlstatic.com';
  const mockConnect = config.mp.mode === 'mock' ? ` ${new URL(config.mp.apiBase).origin}` : '';
  const csp = [
    "default-src 'self'",
    `script-src 'self' https://sdk.mercadopago.com ${mp}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com ${mp}`,
    `font-src 'self' data: https://fonts.gstatic.com ${mp}`,
    "img-src 'self' data: https:",
    `connect-src 'self' https://api.mercadopago.com ${mp}${mockConnect}`,
    `frame-src ${mp}`,
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
  return (req, res, next) => {
    res.set({
      'Content-Security-Policy': csp,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(self)',
    });
    if (config.publicUrl.startsWith('https://')) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  };
}

export function createApp(config, { db = openDb(config.dbPath), mp, log = console.log } = {}) {
  const ctx = {
    config,
    db,
    log,
    mp: mp ?? createMpClient({ apiBase: config.mp.apiBase, accessToken: config.mp.accessToken }),
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(securityHeaders(config));
  app.use(express.json({ limit: '50kb' }));

  app.use('/api/webhooks', webhookRoutes(ctx));
  app.use('/api/admin', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, adminRoutes(ctx));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, publicRoutes(ctx));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

  // Páginas com URL limpa
  const pages = {
    '/': 'index.html',
    '/checkout': 'checkout.html',
    '/pedido/aprovado': 'pedido/aprovado.html',
    '/pedido/pendente': 'pedido/pendente.html',
    '/pedido/recusado': 'pedido/recusado.html',
    '/admin': 'admin/index.html',
    '/admin/login': 'admin/login.html',
  };
  for (const [route, file] of Object.entries(pages)) {
    app.get(route, (req, res) => {
      res.set('Cache-Control', 'no-cache');
      if (route.startsWith('/admin') || route.startsWith('/pedido')) res.set('X-Robots-Tag', 'noindex');
      res.sendFile(path.join(PUBLIC_DIR, file));
    });
  }
  app.use(express.static(PUBLIC_DIR, { index: false, maxAge: config.production ? '1h' : 0 }));
  app.use((req, res) => {
    const notFound = path.join(PUBLIC_DIR, '404.html');
    if (fs.existsSync(notFound)) res.status(404).sendFile(notFound);
    else res.status(404).send('Página não encontrada');
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
    log(`Erro: ${err.stack || err}`);
    res.status(500).json({ error: 'Erro interno. Tente novamente.' });
  });

  let timer = null;
  app.startBackgroundJobs = () => {
    if (config.sweepIntervalMs <= 0) return;
    timer = setInterval(() => {
      sweepExpired(ctx).catch((e) => log(`sweep: ${e.message}`));
    }, config.sweepIntervalMs);
    timer.unref();
  };
  app.stopBackgroundJobs = () => timer && clearInterval(timer);
  app.ctx = ctx;
  return app;
}
