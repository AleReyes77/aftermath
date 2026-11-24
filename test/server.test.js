import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createApp } from '../server/index.js';
import { useClient } from '../server/ai.js';
import { AI_OUTPUT } from './fixtures.js';

let server, base, dir;

before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_AUTH_TOKEN;
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aftermath-'));
  server = createApp({ dataFile: path.join(dir, 'sims.json') });
  await new Promise(r => server.listen(0, 'localhost', r));
  base = `http://localhost:${server.address().port}`;
});
after(async () => {
  server.close();
  await fs.rm(dir, { recursive: true, force: true });
});

async function events(res) {
  const text = await res.text();
  return text.split('\n\n').filter(Boolean).map(c => JSON.parse(c.replace(/^data: /, '')));
}
const post = (url, body) => fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('sin clave usa los modelos locales y guarda la simulación', async () => {
  assert.deepEqual(await (await fetch(base + '/api/status')).json(), { ai: false, model: null });
  const evts = await events(await post('/api/simulations', { decision: '¿Qué pasa si tomo un crédito a cinco años?', params: { horizon: 4, resources: 'mucho' } }));
  const done = evts.find(e => e.type === 'done');
  assert.ok(done, 'termina la simulación');
  assert.equal(done.record.source, 'modelo');
  assert.equal(done.record.params.horizon, 4);
  assert.equal(done.record.params.resources, 'medios', 'valores inválidos vuelven al predeterminado');
  const list = await (await fetch(base + '/api/simulations')).json();
  assert.equal(list.length, 1);
  const id = done.record.id;
  const patched = await (await fetch(`${base}/api/simulations/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ params: { valve: true, deps: 'muchas' } }) })).json();
  assert.equal(patched.params.valve, true);
  assert.equal(patched.params.deps, 'muchas');
  const exp = await post(`/api/simulations/${id}/expand`, { nodeId: 'b2' });
  assert.equal(exp.status, 409, 'expandir requiere IA');
  assert.equal((await fetch(`${base}/api/simulations/${id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(`${base}/api/simulations/${id}`)).status, 404);
});

test('valida la entrada y protege los archivos', async () => {
  assert.equal((await post('/api/simulations', { decision: 'corta' })).status, 400);
  assert.equal((await fetch(base + '/api/otra')).status, 404);
  assert.equal((await fetch(base + '/..%2Fpackage.json')).status, 403);
  const page = await fetch(base + '/app');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
});

test('con IA: genera, normaliza, informa avance y permite expandir', async () => {
  process.env.ANTHROPIC_API_KEY = 'clave-de-prueba';
  const calls = [];
  const fakeStream = obj => {
    const text = JSON.stringify(obj);
    const chunks = text.match(/[\s\S]{1,300}/g);
    return {
      async *[Symbol.asyncIterator]() {
        for (const c of chunks) { await new Promise(r => setTimeout(r, 60)); yield { type: 'content_block_delta', delta: { type: 'text_delta', text: c } }; }
      },
      finalMessage: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] })
    };
  };
  let next = AI_OUTPUT;
  useClient({ beta: { messages: { stream: params => { calls.push(params); return fakeStream(next); } } } });
  try {
    const evts = await events(await post('/api/simulations', { decision: '¿Qué pasa si me mudo a otra ciudad por un trabajo?', context: 'Tengo 29 años' }));
    const done = evts.find(e => e.type === 'done');
    assert.ok(done, JSON.stringify(evts.find(e => e.type === 'error')));
    assert.equal(done.record.source, 'ia');
    assert.equal(done.record.structure.unit, 'meses de ingreso');
    assert.ok(evts.some(e => e.type === 'progress' && e.consequences > 0), 'informa consecuencias trazadas');
    const p = calls[0];
    assert.equal(p.model, 'claude-opus-5-5');
    assert.equal(p.output_config.format.type, 'json_schema');
    assert.equal(p.fallbacks, 'default');
    assert.match(p.messages[0].content, /Contexto: Tengo 29 años/);

    next = { nodes: [{ id: 'x1', horizon: 4, parents: ['n4'], type: 'risk', label: 'Regreso costoso', detail: 'd', intensity: [0, 0, 0, 0, 0.6, 0.7], valve: '' }], links: [] };
    const exp = await events(await post(`/api/simulations/${done.record.id}/expand`, { nodeId: 'n4' }));
    const expDone = exp.find(e => e.type === 'done');
    assert.deepEqual(expDone.added, ['x1']);
    assert.equal(expDone.record.structure.nodes.length, done.record.structure.nodes.length + 1);
    assert.match(calls[1].messages[0].content, /Nodo a explorar: n4/);

    // Una negativa del modelo se informa como mensaje claro
    useClient({ beta: { messages: { stream: () => ({ async *[Symbol.asyncIterator]() {}, finalMessage: async () => ({ stop_reason: 'refusal', content: [] }) }) } } });
    const refused = await events(await post('/api/simulations', { decision: '¿Qué pasa si hago algo extraño?' }));
    assert.match(refused.find(e => e.type === 'error').message, /no pudo analizar/);
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    useClient(null);
  }
});
