// Aftermath sin servidor: cuando se abre con Go Live (o cualquier servidor de archivos),
// simula con los modelos estructurales locales y guarda las simulaciones en este navegador.
// Ofrece las mismas funciones que la API del servidor (api.js).
import { pickModel, fromModel } from '../core/structure.js';
import { DEFAULT_PARAMS, RESOURCES, DEPENDENCIES, TOLERANCE } from '../core/engine.js';

const KEY = 'aftermath:simulations';

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Mismas reglas que cleanParams en server/index.js
function cleanParams(p) {
  if (!p || typeof p !== 'object') p = {};
  const out = { ...DEFAULT_PARAMS };
  if ([2, 3, 4, 5].includes(p.horizon)) out.horizon = p.horizon;
  if (p.resources in RESOURCES) out.resources = p.resources;
  if (p.deps in DEPENDENCIES) out.deps = p.deps;
  if (p.tolerance in TOLERANCE) out.tolerance = p.tolerance;
  out.valve = p.valve === true;
  return out;
}

// Identificador corto, como los del servidor
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Almacenamiento en memoria: para pruebas o si el navegador bloquea localStorage
export function memoryStorage() {
  const data = new Map();
  return {
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: k => { data.delete(k); }
  };
}

function browserStorage() {
  try {
    const s = globalThis.localStorage;
    s.getItem(KEY);
    return s;
  } catch {
    return memoryStorage();
  }
}

export function createLocalApi(storage = browserStorage()) {
  function load() {
    try {
      const all = JSON.parse(storage.getItem(KEY) || '[]');
      return Array.isArray(all) ? all : [];
    } catch {
      return [];
    }
  }

  function save(all) {
    try {
      storage.setItem(KEY, JSON.stringify(all));
    } catch {
      throw new Error('Este navegador no tiene espacio para guardar más simulaciones. Elimina alguna de «Tus simulaciones».');
    }
  }

  function find(id) {
    const record = load().find(r => r.id === id);
    if (!record) throw new Error('No existe esa simulación.');
    return record;
  }

  return {
    async status() {
      return { ai: false, model: null, local: true };
    },

    async list() {
      return load()
        .map(r => ({ id: r.id, title: r.structure.title, createdAt: r.createdAt, updatedAt: r.updatedAt, source: r.source }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    async get(id) {
      return find(id);
    },

    async remove(id) {
      save(load().filter(r => r.id !== id));
    },

    async saveParams(id, params) {
      const all = load();
      const i = all.findIndex(r => r.id === id);
      if (i < 0) throw new Error('No existe esa simulación.');
      all[i] = { ...all[i], params: cleanParams(params), updatedAt: new Date().toISOString() };
      save(all);
      return all[i];
    },

    async simulate(body = {}) {
      const decision = text(body.decision, 800);
      if (decision.length < 8) throw new Error('Describe la decisión con al menos una frase.');
      const input = { decision, context: text(body.context, 400), constraints: text(body.constraints, 400) };
      const model = pickModel(decision);
      const now = new Date().toISOString();
      const record = {
        id: newId(), createdAt: now, updatedAt: now, ...input,
        params: cleanParams(body.params), source: 'modelo', model: model.name, structure: fromModel(model, decision)
      };
      save([...load(), record]);
      return { type: 'done', record };
    },

    async expand() {
      throw new Error('Explorar más a fondo requiere el motor de IA, que solo funciona con el servidor: ábrelo con F5 «Abrir en el navegador».');
    }
  };
}
