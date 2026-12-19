// Cliente de la API de Aftermath.
import { createLocalApi } from './local.js';

async function json(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Error ${res.status}`);
  return body;
}

const server = {
  status: () => fetch('/api/status').then(json),
  list: () => fetch('/api/simulations').then(json),
  get: id => fetch(`/api/simulations/${encodeURIComponent(id)}`).then(json),
  remove: id => fetch(`/api/simulations/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(r => { if (!r.ok && r.status !== 204) throw new Error('No se pudo eliminar.'); }),
  saveParams: (id, params) => fetch(`/api/simulations/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ params })
  }).then(json),
  simulate: (body, opts) => stream('/api/simulations', body, opts),
  expand: (id, nodeId, opts) => stream(`/api/simulations/${encodeURIComponent(id)}/expand`, { nodeId }, opts)
};

// Con el servidor de Node (npm start o F5) se usa su API. Sin él, por ejemplo con Go Live,
// /api no existe y el simulador corre completo en el navegador (local.js).
let backend;
function pickBackend() {
  backend ??= fetch('/api/status')
    .then(res => (res.ok && (res.headers.get('content-type') || '').includes('application/json') ? server : createLocalApi()))
    .catch(() => createLocalApi());
  return backend;
}

export const api = Object.fromEntries(
  Object.keys(server).map(name => [name, async (...args) => (await pickBackend())[name](...args)])
);

// Lee una respuesta en flujo (Server-Sent Events) y entrega cada evento
async function stream(url, body, { signal, onEvent }) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  if (!(res.headers.get('content-type') || '').includes('text/event-stream')) return json(res).then(() => { throw new Error('Respuesta inesperada del servidor.'); });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let i;
    while ((i = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, i);
      buffer = buffer.slice(i + 2);
      const line = chunk.split('\n').find(l => l.startsWith('data: '));
      if (!line) continue;
      const evt = JSON.parse(line.slice(6));
      if (evt.type === 'error') throw new Error(evt.message);
      if (evt.type === 'done') result = evt;
      else onEvent?.(evt);
    }
  }
  if (!result) throw new Error('La conexión se cerró antes de terminar.');
  return result;
}
