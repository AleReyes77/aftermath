// Servidor de Aftermath: archivos estáticos, API de simulaciones y motor de IA.
import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createStore } from './store.js';
import { aiStatus, simulateWithAI, expandWithAI, EngineError } from './ai.js';
import { normalizeAI, mergeExpansion, fromModel, pickModel } from '../public/js/core/structure.js';
import { authorized, createLimiter, isLocalHost, knownHost, sameSite, securityHeaders, visitor } from './guard.js';
import { DEFAULT_PARAMS, RESOURCES, DEPENDENCIES, TOLERANCE } from '../public/js/core/engine.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(here, '../public');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'
};
const ROUTES = { '/': 'index.html', '/app': 'app.html' };
// Las cabeceras de seguridad se ponen una vez, al llegar la petición (ver guard.js).
function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

async function readJSON(req, limit = 32 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new EngineError('La solicitud es demasiado grande.', 413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw new EngineError('La solicitud no es JSON válido.', 400); }
}

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function cleanParams(p = {}) {
  const out = { ...DEFAULT_PARAMS };
  if ([2, 3, 4, 5].includes(p.horizon)) out.horizon = p.horizon;
  if (p.resources in RESOURCES) out.resources = p.resources;
  if (p.deps in DEPENDENCIES) out.deps = p.deps;
  if (p.tolerance in TOLERANCE) out.tolerance = p.tolerance;
  out.valve = p.valve === true;
  return out;
}

// Los errores de validación de la estructura son mensajes para la persona
function asEngineError(fn) {
  try { return fn(); } catch (err) { throw new EngineError(err.message, 502); }
}

// Respuesta en flujo (Server-Sent Events) para informar el avance de la IA
function openStream(res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  return evt => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(evt)}\n\n`); };
}

export function createApp({ dataFile = path.resolve(here, '../data/simulations.json'), publicUrl = '', password = '', trustProxy = false, limit = { max: 30, windowMs: 10 * 60_000 } } = {}) {
  const store = createStore(dataFile);
  const headers = Object.entries(securityHeaders(publicUrl));
  // Crear y explorar gastan la clave de IA. Los intentos de contraseña se cuentan aparte.
  const tooMany = createLimiter(limit);
  const tooManyKeys = createLimiter({ max: 20, windowMs: 10 * 60_000 });

  async function api(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]

    if (req.method === 'POST') {
      const wait = tooMany(visitor(req, trustProxy));
      if (wait) return send(res, 429, { error: 'Demasiadas simulaciones seguidas. Espera unos minutos.' }, { 'Retry-After': wait });
    }

    if (req.method === 'GET' && parts[1] === 'status') return send(res, 200, aiStatus());

    if (parts[1] !== 'simulations') return send(res, 404, { error: 'Ruta no encontrada.' });
    const id = parts[2];

    if (!id && req.method === 'GET') return send(res, 200, await store.list());

    if (!id && req.method === 'POST') {
      const body = await readJSON(req);
      const decision = text(body.decision, 800);
      if (decision.length < 8) throw new EngineError('Describe la decisión con al menos una frase.', 400);
      const input = { decision, context: text(body.context, 400), constraints: text(body.constraints, 400) };
      const params = cleanParams(body.params);
      const emit = openStream(res);
      const status = aiStatus();
      try {
        let structure, source, model;
        if (status.ai && body.engine !== 'local') {
          const controller = new AbortController();
          res.on('close', () => { if (!res.writableEnded) controller.abort(); });
          const raw = await simulateWithAI(input, { signal: controller.signal, onProgress: p => emit({ type: 'progress', ...p }) });
          structure = asEngineError(() => normalizeAI(raw, decision));
          source = 'ia'; model = status.model;
        } else {
          const m = pickModel(decision);
          structure = fromModel(m, decision);
          source = 'modelo'; model = m.name;
        }
        const record = await store.create({ ...input, params, source, model, structure });
        emit({ type: 'done', record });
      } catch (err) {
        emit({ type: 'error', message: err instanceof EngineError ? err.message : 'No se pudo completar la simulación.' });
        if (!(err instanceof EngineError)) console.error(err);
      }
      return res.end();
    }

    const record = id ? await store.get(id) : null;
    if (!record) return send(res, 404, { error: 'No existe esa simulación.' });

    if (parts.length === 3 && req.method === 'GET') return send(res, 200, record);

    if (parts.length === 3 && req.method === 'PATCH') {
      const body = await readJSON(req);
      return send(res, 200, await store.update(id, { params: cleanParams(body.params) }));
    }

    if (parts.length === 3 && req.method === 'DELETE') {
      await store.remove(id);
      return send(res, 204, '');
    }

    if (parts[3] === 'expand' && req.method === 'POST') {
      const body = await readJSON(req);
      const nodeId = text(body.nodeId, 40);
      if (!record.structure.nodes.some(n => n.id === nodeId)) throw new EngineError('Ese punto no existe en la simulación.', 400);
      if (!aiStatus().ai) throw new EngineError('Explorar más a fondo requiere el motor de IA. Agrega tu clave en el archivo .env.', 409);
      const emit = openStream(res);
      try {
        const controller = new AbortController();
        res.on('close', () => { if (!res.writableEnded) controller.abort(); });
        const raw = await expandWithAI(record, nodeId, { signal: controller.signal, onProgress: p => emit({ type: 'progress', ...p }) });
        const { structure, added } = asEngineError(() => mergeExpansion(record.structure, raw, nodeId));
        const updated = await store.update(id, { structure });
        emit({ type: 'done', record: updated, added });
      } catch (err) {
        emit({ type: 'error', message: err instanceof EngineError ? err.message : 'No se pudo explorar este punto.' });
        if (!(err instanceof EngineError)) console.error(err);
      }
      return res.end();
    }

    return send(res, 405, { error: 'Método no permitido.' });
  }

  async function serveStatic(req, res, url) {
    let rel;
    try { rel = ROUTES[url.pathname] || decodeURIComponent(url.pathname).replace(/^\/+/, ''); } catch { return send(res, 400, { error: 'Dirección no válida.' }); }
    const file = path.resolve(PUBLIC, rel);
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'Prohibido.' });
    try {
      const data = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    } catch {
      const page = await fs.readFile(path.join(PUBLIC, '404.html')).catch(() => 'No encontrado');
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(page);
    }
  }

  return http.createServer(async (req, res) => {
    for (const [name, value] of headers) res.setHeader(name, value);
    // Una dirección imposible (por ejemplo «//») no debe pasar de aquí: antes apagaba el servidor.
    if (!URL.canParse(req.url, 'http://localhost')) return send(res, 400, { error: 'Dirección no válida.' });
    if (!knownHost(req, publicUrl)) return send(res, 403, { error: 'Este servidor no atiende ese nombre.' });
    if (!authorized(req, password)) {
      const wait = req.headers.authorization ? tooManyKeys(visitor(req, trustProxy)) : 0;
      if (wait) return send(res, 429, { error: 'Demasiados intentos. Espera unos minutos.' }, { 'Retry-After': wait });
      return send(res, 401, { error: 'Hace falta la contraseña.' }, { 'WWW-Authenticate': 'Basic realm="Aftermath", charset="UTF-8"' });
    }
    if (!sameSite(req)) return send(res, 403, { error: 'La solicitud viene de otra página.' });
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else if (req.method === 'GET' || req.method === 'HEAD') await serveStatic(req, res, url);
      else send(res, 405, { error: 'Método no permitido.' });
    } catch (err) {
      const status = err instanceof EngineError ? err.status : 500;
      if (status === 500) console.error(err);
      if (!res.headersSent) send(res, status, { error: err instanceof EngineError ? err.message : 'Error interno del servidor.' });
      else res.end();
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 5180;
  const host = process.env.HOST || 'localhost';
  const publicUrl = process.env.PUBLIC_URL || '';
  const password = process.env.AFTERMATH_PASSWORD || '';
  // No hay cuentas: cualquiera que entre ve y borra todo, y gasta la clave de IA.
  if ((publicUrl || !isLocalHost(host)) && (!publicUrl || !password)) {
    console.error('Para abrir Aftermath fuera de este equipo define PUBLIC_URL (la dirección del sitio) y AFTERMATH_PASSWORD en .env.');
    process.exit(1);
  }
  createApp({ publicUrl, password, trustProxy: process.env.TRUST_PROXY === '1' }).listen(port, host, () => {
    const s = aiStatus();
    console.log(`Aftermath en http://${host}:${port}`);
    console.log(s.ai ? `Motor de IA activo (${s.model})` : 'Motor de IA inactivo: se usarán los modelos estructurales locales. Agrega ANTHROPIC_API_KEY en .env para activarlo.');
  });
}
