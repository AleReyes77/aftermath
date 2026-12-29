import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createApp } from '../server/index.js';
import { createLimiter, visitor } from '../server/guard.js';

let dir;
const servers = [];
async function start(options = {}) {
  const server = createApp({ dataFile: path.join(dir, `${servers.length}.json`), ...options });
  servers.push(server);
  await new Promise(r => server.listen(0, 'localhost', r));
  return { port: server.address().port, base: `http://localhost:${server.address().port}` };
}
// fetch corrige las direcciones raras; un atacante no.
const raw = (port, text) => new Promise((resolve, reject) => {
  const socket = net.connect(port, 'localhost', () => socket.write(text));
  let out = '';
  socket.on('data', d => { out += d; socket.end(); });
  socket.on('close', () => resolve(out.split('\r\n')[0]));
  socket.on('error', reject);
  setTimeout(() => socket.destroy(), 3000).unref();
});

before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aftermath-guard-')); });
after(async () => {
  for (const s of servers) s.close();
  await fs.rm(dir, { recursive: true, force: true });
});

test('una dirección imposible no apaga el servidor', async () => {
  const { port, base } = await start();
  for (const target of ['//', '/%', '/%E0%A4%A', 'http://['])
    assert.match(await raw(port, `GET ${target} HTTP/1.1\r\nHost: localhost\r\n\r\n`), / 400 /, target);
  assert.equal((await fetch(base + '/')).status, 200);
});

test('solo responde a su propio nombre', async () => {
  const { port } = await start();
  assert.match(await raw(port, 'GET /api/simulations HTTP/1.1\r\nHost: malo.example\r\n\r\n'), / 403 /);
  const online = await start({ publicUrl: 'https://aftermath.example' });
  assert.match(await raw(online.port, 'GET / HTTP/1.1\r\nHost: aftermath.example\r\n\r\n'), / 200 /);
  assert.match(await raw(online.port, 'GET / HTTP/1.1\r\nHost: localhost\r\n\r\n'), / 403 /);
});

test('otra página no puede crear ni borrar simulaciones', async () => {
  const { base } = await start();
  const send = headers => fetch(base + '/api/simulations', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ decision: 'corta' }) });
  assert.equal((await send({ Origin: 'https://malo.example' })).status, 403);
  assert.equal((await send({ 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await send({ Origin: base })).status, 400, 'la propia sí llega a la validación');
  assert.equal((await fetch(base + '/api/simulations/x', { method: 'DELETE', headers: { Origin: 'https://malo.example' } })).status, 403);
});

test('frena a quien crea simulaciones sin parar', async () => {
  const { base } = await start({ limit: { max: 2, windowMs: 60_000 } });
  const send = () => fetch(base + '/api/simulations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal((await send()).status, 400);
  assert.equal((await send()).status, 400);
  const blocked = await send();
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal((await fetch(base + '/api/status')).status, 200, 'consultar sigue libre');
});

test('con contraseña, nada se muestra sin ella', async () => {
  const { base } = await start({ password: 'correcta' });
  const enter = p => fetch(base + '/api/simulations', { headers: { Authorization: `Basic ${Buffer.from(`yo:${p}`).toString('base64')}` } });
  const closed = await fetch(base + '/');
  assert.equal(closed.status, 401);
  assert.match(closed.headers.get('www-authenticate'), /^Basic/);
  assert.equal((await enter('otra')).status, 401);
  assert.equal((await enter('correcta')).status, 200);
});

test('cabeceras: sin marcos ajenos, y HSTS solo con HTTPS', async () => {
  const local = await fetch((await start()).base + '/');
  assert.equal(local.headers.get('x-frame-options'), 'DENY');
  assert.equal(local.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.match(local.headers.get('content-security-policy'), /object-src 'none'/);
  assert.equal(local.headers.get('strict-transport-security'), null);
});

test('el límite se libera con el tiempo y no cree en direcciones inventadas', () => {
  let t = 0;
  const wait = createLimiter({ max: 1, windowMs: 1000, now: () => t });
  assert.equal(wait('a'), 0);
  assert.equal(wait('a'), 1);
  assert.equal(wait('b'), 0);
  t = 1001;
  assert.equal(wait('a'), 0);
  const req = { headers: { 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }, socket: { remoteAddress: '3.3.3.3' } };
  assert.equal(visitor(req), '3.3.3.3');
  assert.equal(visitor(req, true), '2.2.2.2');
});
