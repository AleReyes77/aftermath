// Aftermath sin servidor (Go Live): simula y guarda en el navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLocalApi, memoryStorage } from '../public/js/app/local.js';

const DECISION = '¿Qué pasa si construyo todo mi producto sobre un único proveedor?';

test('sin servidor: simula con un modelo local y guarda la simulación', async () => {
  const api = createLocalApi(memoryStorage());
  assert.deepEqual(await api.status(), { ai: false, model: null, local: true });

  const { type, record } = await api.simulate({ decision: DECISION, params: { horizon: 3, resources: 'altos' } });
  assert.equal(type, 'done');
  assert.equal(record.source, 'modelo');
  assert.match(record.id, /^[\w-]+$/);
  assert.equal(record.params.horizon, 3);
  assert.equal(record.params.resources, 'altos');
  assert.ok(record.structure.nodes.length > 0);

  const list = await api.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].title, record.structure.title);
  assert.deepEqual(await api.get(record.id), record);
});

test('sin servidor: valida la entrada y limpia los parámetros como el servidor', async () => {
  const api = createLocalApi(memoryStorage());
  await assert.rejects(api.simulate({ decision: 'corta' }), /al menos una frase/);

  const { record } = await api.simulate({ decision: DECISION, params: null });
  const saved = await api.saveParams(record.id, { horizon: 9, deps: 'muchas', tolerance: 'rara', valve: 'sí' });
  assert.equal(saved.params.horizon, 5);
  assert.equal(saved.params.deps, 'muchas');
  assert.equal(saved.params.tolerance, 'media');
  assert.equal(saved.params.valve, false);
  assert.equal((await api.get(record.id)).params.deps, 'muchas');
});

test('sin servidor: elimina, avisa si falta una simulación y no expande sin IA', async () => {
  const api = createLocalApi(memoryStorage());
  const { record } = await api.simulate({ decision: DECISION });
  await assert.rejects(api.expand(record.id, 'a'), /motor de IA/);
  await api.remove(record.id);
  assert.deepEqual(await api.list(), []);
  await assert.rejects(api.get(record.id), /No existe/);
  await assert.rejects(api.saveParams(record.id, {}), /No existe/);
});

test('sin servidor: avisa cuando el navegador no tiene espacio', async () => {
  const full = { ...memoryStorage(), setItem() { throw new Error('QuotaExceededError'); } };
  const api = createLocalApi(full);
  await assert.rejects(api.simulate({ decision: DECISION }), /no tiene espacio/);
});

test('sin servidor: ignora datos guardados dañados', async () => {
  const storage = memoryStorage();
  storage.setItem('aftermath:simulations', '{no es json');
  assert.deepEqual(await createLocalApi(storage).list(), []);
});

test('los enlaces del sitio funcionan sin el servidor de Node', () => {
  for (const file of ['public/index.html', 'public/app.html', 'public/js/landing/landing.js']) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /href="\/(app)?"|location\.href = '\/app'/, file);
  }
});

test('el cliente usa el servidor si existe y el navegador si no', async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('Cannot GET /api/status', { status: 404, headers: { 'Content-Type': 'text/html' } });
    const { api: sinServidor } = await import('../public/js/app/api.js?modo=go-live');
    assert.equal((await sinServidor.status()).local, true);

    globalThis.fetch = async () => Response.json({ ai: false, model: null });
    const { api: conServidor } = await import('../public/js/app/api.js?modo=servidor');
    assert.equal((await conServidor.status()).local, undefined);
  } finally {
    globalThis.fetch = realFetch;
  }
});
