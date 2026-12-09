import fs from 'node:fs';
import { loadConfig } from './config.js';
import { createApp } from './app.js';

// Carrega o .env (formato CHAVE=valor) se existir, sem sobrescrever variáveis já definidas.
if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const config = loadConfig();
if (config.problems.length) {
  console.error('Configuração incompleta. Defina no .env ou nas variáveis de ambiente:');
  for (const p of config.problems) console.error(`  - ${p}`);
  process.exit(1);
}

const app = createApp(config);
app.startBackgroundJobs();
app.listen(config.port, () => {
  console.log(`${config.storeName} rodando em ${config.publicUrl} (porta ${config.port}, Mercado Pago: ${config.mp.mode})`);
});
