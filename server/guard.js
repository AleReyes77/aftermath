// Defensas del servidor: quién puede entrar, desde qué página y con qué frecuencia.
import crypto from 'node:crypto';

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
export const isLocalHost = host => LOCAL.test(host || '') || host === '::1';

/** Cabeceras de todas las respuestas. HSTS solo se envía cuando el sitio ya se sirve por HTTPS. */
export function securityHeaders(publicUrl = '') {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    ...(publicUrl.startsWith('https://') ? { 'Strict-Transport-Security': 'max-age=31536000' } : {})
  };
}

/**
 * Con el servidor en este equipo, una página ajena podría apuntar su dominio a 127.0.0.1 y leer
 * las simulaciones. Por eso solo se atiende el nombre propio.
 */
export function knownHost(req, publicUrl = '') {
  const host = req.headers.host || '';
  return publicUrl ? host.toLowerCase() === new URL(publicUrl).host : isLocalHost(host);
}

/** Los navegadores declaran de dónde sale cada envío: los que prepara otro sitio se rechazan. */
export function sameSite(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin' || site === 'none';
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

/** Autenticación básica. Sin contraseña configurada no se pide nada: es el uso normal, en este equipo. */
export function authorized(req, password) {
  if (!password) return true;
  const [scheme, value = ''] = (req.headers.authorization || '').split(' ');
  if (scheme.toLowerCase() !== 'basic') return false;
  const text = Buffer.from(value, 'base64').toString('utf8');
  const given = Buffer.from(text.slice(text.indexOf(':') + 1));
  const expected = Buffer.from(password);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** Detrás de un proxy propio, la última dirección es la que él anotó; las anteriores las escribe el visitante. */
export function visitor(req, trustProxy = false) {
  const noted = trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1)?.trim();
  return noted || req.socket.remoteAddress || '?';
}

/** Ventana deslizante en memoria. Devuelve los segundos que faltan, o 0 si puede pasar. */
export function createLimiter({ max, windowMs, now = Date.now }) {
  const hits = new Map();
  return key => {
    const t = now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.at(-1) <= t - windowMs) hits.delete(k);
    const recent = (hits.get(key) || []).filter(x => x > t - windowMs);
    if (recent.length >= max) return Math.ceil((recent[0] + windowMs - t) / 1000);
    recent.push(t);
    hits.set(key, recent);
    return 0;
  };
}
