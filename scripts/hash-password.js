// Gera o valor de ADMIN_PASSWORD_HASH. Uso: npm run hash-password -- "minha senha forte"
import { hashPassword } from '../server/lib/auth.js';

const pwd = process.argv[2];
if (!pwd || pwd.length < 10) {
  console.error('Informe uma senha com pelo menos 10 caracteres: npm run hash-password -- "sua senha"');
  process.exit(1);
}
console.log(`ADMIN_PASSWORD_HASH=${hashPassword(pwd)}`);
