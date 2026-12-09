// Limitador simples em memória (janela fixa por IP). Suficiente para uma instância única.
export function rateLimit({ windowMs, max, message = 'Muitas tentativas. Aguarde alguns minutos.' }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, windowMs).unref();
  const mw = (req, res, next) => {
    const k = req.ip;
    const now = Date.now();
    let e = hits.get(k);
    if (!e || e.reset < now) {
      e = { n: 0, reset: now + windowMs };
      hits.set(k, e);
    }
    e.n++;
    if (e.n > max) {
      res.set('Retry-After', String(Math.ceil((e.reset - now) / 1000)));
      return res.status(429).json({ error: message });
    }
    next();
  };
  mw.reset = (ip) => hits.delete(ip);
  return mw;
}
