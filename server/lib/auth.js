// Autenticação do painel administrativo: senha (scrypt) + cookie de sessão assinado (HMAC).
import crypto from 'node:crypto';

const COOKIE = 'de_admin';
const SESSION_HOURS = 12;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password, config) {
  if (typeof password !== 'string' || password.length > 200) return false;
  const stored = config.admin.passwordHash;
  if (stored) {
    const [alg, saltB64, hashB64] = stored.split('$');
    if (alg !== 'scrypt' || !saltB64 || !hashB64) return false;
    const expected = Buffer.from(hashB64, 'base64');
    const got = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length);
    return crypto.timingSafeEqual(expected, got);
  }
  if (!config.admin.password) return false;
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(config.admin.password).digest();
  return crypto.timingSafeEqual(a, b);
}

// A chave inclui a senha configurada: trocar a senha invalida as sessões existentes.
function key(config) {
  return crypto
    .createHash('sha256')
    .update(`${config.sessionSecret}|${config.admin.passwordHash || config.admin.password}`)
    .digest();
}

function sign(config, payload) {
  return crypto.createHmac('sha256', key(config)).update(payload).digest('base64url');
}

export function issueSession(res, config) {
  const payload = Buffer.from(JSON.stringify({ u: config.admin.user, exp: Date.now() + SESSION_HOURS * 3600_000 })).toString(
    'base64url'
  );
  const value = `${payload}.${sign(config, payload)}`;
  res.cookie(COOKIE, value, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.publicUrl.startsWith('https://'),
    maxAge: SESSION_HOURS * 3600_000,
    path: '/',
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function isAuthenticated(req, config) {
  const raw = readCookie(req, COOKIE);
  if (!raw) return false;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig) return false;
  const expected = sign(config, payload);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now();
  } catch {
    return false;
  }
}

/** Exige sessão válida; nas requisições que alteram dados exige também origem do próprio site (anti-CSRF). */
export function requireAdmin(config) {
  return (req, res, next) => {
    if (!isAuthenticated(req, config)) return res.status(401).json({ error: 'Não autenticado.' });
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (req.get('x-requested-with') !== 'fetch') return res.status(403).json({ error: 'Requisição recusada.' });
      const origin = req.get('origin');
      if (origin && origin !== config.publicUrl && origin !== `${req.protocol}://${req.get('host')}`)
        return res.status(403).json({ error: 'Origem não permitida.' });
    }
    next();
  };
}
