// Estructura de una simulación: el formato común que produce el motor de IA
// o un modelo local, y que el motor de cálculo convierte en métricas.
import { MODELS } from './models.js';
import { clamp } from './format.js';

const NODE_TYPES = ['decision', 'consequence', 'dependency', 'opportunity', 'risk', 'irreversible'];
const KEYS = ['A', 'B', 'C', 'D', 'E'];
const FRAGILITY = ['baja', 'media', 'alta'];

const str = (v, max = 400, fallback = '') => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return (s || fallback).slice(0, max);
};
const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const hz = v => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.min(5, Math.round(Number(v)))));
function six(arr, fill = 0, lo = -Infinity, hi = Infinity) {
  const a = Array.isArray(arr) ? arr.slice(0, 6).map(v => num(v, fill)) : [];
  while (a.length < 6) a.push(a.length ? a[a.length - 1] : fill);
  return a.map(v => Math.max(lo, Math.min(hi, v)));
}

export function shortDecision(text) {
  let s = String(text).replace(/^[¿\s]*(qu[eé] (pasa|sucede|ocurre) si\s*)/i, '').replace(/[?¿]+\s*$/, '').trim();
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s.length > 64 ? s.slice(0, 62).trim() + '…' : s;
}

// Limpia nodos: ids únicos, padres existentes y anteriores en el tiempo, curvas válidas.
function cleanNodes(rawNodes, existing = []) {
  const known = new Map(existing.map(n => [n.id, n]));
  const out = [];
  const seen = new Set(existing.map(n => n.id));
  for (const r of rawNodes || []) {
    let id = str(r.id, 40).replace(/[^\w-]/g, '');
    if (!id || seen.has(id)) id = `n${seen.size + out.length + 1}`;
    while (seen.has(id)) id += '_';
    const type = NODE_TYPES.includes(r.type) ? r.type : 'consequence';
    out.push({
      id, type,
      h: hz(r.h ?? r.horizon) ?? 1,
      p: (Array.isArray(r.p ?? r.parents) ? (r.p ?? r.parents) : []).map(x => str(x, 40)),
      label: str(r.label, 90, 'Consecuencia sin nombre'),
      detail: str(r.detail, 600),
      curve: six(r.curve ?? r.intensity, 0, 0, 1),
      valve: str(r.valve, 400)
    });
    seen.add(id);
  }
  const all = new Map([...known, ...out.map(n => [n.id, n])]);
  for (const n of out) {
    n.type = n.type === 'decision' ? 'consequence' : n.type;
    n.p = [...new Set(n.p)].filter(pid => all.has(pid) && pid !== n.id);
    if (!n.p.length) n.p = ['o'];
  }
  // Un efecto no puede aparecer antes que su causa (varias pasadas por cadenas)
  for (let pass = 0; pass < 6; pass++) {
    for (const n of out) {
      const maxParent = Math.max(...n.p.map(pid => (pid === 'o' ? -1 : all.get(pid).h)));
      if (n.h <= maxParent) n.h = Math.min(5, maxParent + 1);
    }
  }
  // Ciclos o cadenas demasiado largas: se rompen los vínculos imposibles
  for (const n of out) n.p = n.p.filter(pid => pid === 'o' || all.get(pid).h < n.h);
  for (const n of out) {
    if (!n.p.length) n.p = ['o'];
    // Antes de aparecer, la intensidad es cero
    n.curve = n.curve.map((v, i) => (i < n.h ? 0 : v));
    if (n.curve.slice(n.h).every(v => v === 0)) n.curve = n.curve.map((v, i) => (i < n.h ? 0 : 0.5));
  }
  return out;
}

function cleanLinks(rawLinks, nodes) {
  const ids = new Set(nodes.map(n => n.id));
  return (rawLinks || [])
    .map(l => (Array.isArray(l) ? l : [l.from, l.to, l.relation]))
    .map(([a, b, rel]) => [str(a, 40), str(b, 40), str(rel, 30, 'afecta')])
    .filter(([a, b]) => ids.has(a) && ids.has(b) && a !== b)
    .slice(0, 8);
}

function cleanOptions(raw) {
  return (raw || []).slice(0, 28).map(o => {
    let costly = hz(o.costly ?? o.becomes_costly_at);
    let closes = hz(o.closes ?? o.closes_at);
    if (closes === 0) closes = 1;
    if (costly != null && closes != null && costly >= closes) costly = Math.max(0, closes - 1);
    return {
      group: str(o.group, 30, 'General'),
      label: str(o.label, 70, 'Opción'),
      costly, closes,
      saves: !!(o.saves ?? o.preserved_by_valve),
      why: str(o.why, 300)
    };
  });
}

function cleanScenarios(raw) {
  const list = (raw || []).slice(0, 5);
  return KEYS.map((k, i) => {
    const keyOf = x => x && (x.k ?? x.key);
    const s = list.find(x => keyOf(x) === k) || (list[i] && !KEYS.includes(keyOf(list[i])) ? list[i] : {});
    return {
      k,
      name: str(s.name, 70, `Escenario ${k}`),
      desc: str(s.desc ?? s.description, 400),
      shock: hz(s.shock ?? s.shock_at),
      riskMul: clamp(num(s.riskMul ?? s.risk_multiplier, 1), 0.3, 2.5),
      costAdd: six(s.costAdd ?? s.extra_cost, 0),
      lost: Math.round(clamp(num(s.lost ?? s.options_delta, 0), -12, 12))
    };
  });
}

function cleanReversal(raw) {
  const r = six(raw, 1, 0);
  return r.map(v => +v.toFixed(2));
}

// Convierte la salida del motor de IA en una estructura válida.
export function normalizeAI(raw, decision) {
  if (!raw || typeof raw !== 'object') throw new Error('La respuesta del motor no tiene el formato esperado.');
  const origin = {
    id: 'o', h: 0, p: [], type: 'decision',
    label: str(raw.title, 90, shortDecision(decision)),
    detail: str(raw.summary, 600, 'La decisión que describiste.'),
    curve: [1, 1, 1, 1, 1, 1], valve: ''
  };
  const rawNodes = (raw.nodes || []).filter(n => n && n.type !== 'decision' && n.id !== 'o');
  const nodes = [origin, ...cleanNodes(rawNodes, [origin])];
  if (nodes.length < 4) throw new Error('El motor devolvió muy pocas consecuencias. Intenta describir la decisión con más detalle.');
  const reversal = cleanReversal(raw.reversal_cost ?? raw.reversal);
  return {
    version: 1,
    title: origin.label,
    summary: origin.detail,
    decision: str(decision, 600),
    unit: str(raw.unit, 40, 'semanas de esfuerzo'),
    capacity: Math.max(0.1, num(raw.reversal_capacity ?? raw.capacity, reversal[3] || 1)),
    nodes,
    links: cleanLinks(raw.links, nodes),
    reversal,
    options: cleanOptions(raw.options),
    valves: (raw.valves || []).slice(0, 6).map(v => (typeof v === 'string'
      ? { action: str(v, 300), when: null, effect: '' }
      : { action: str(v.action, 300), when: hz(v.when), effect: str(v.effect, 300) })).filter(v => v.action),
    scenarios: cleanScenarios(raw.scenarios),
    assumptions: (raw.assumptions || []).slice(0, 6).map(a => ({
      text: str(a.text, 300),
      fragility: FRAGILITY.includes(a.fragility) ? a.fragility : 'media',
      ifFails: str(a.ifFails ?? a.if_fails, 300)
    })).filter(a => a.text)
  };
}

// Agrega consecuencias más profundas a partir de un nodo.
export function mergeExpansion(structure, raw, parentId) {
  const parent = structure.nodes.find(n => n.id === parentId);
  if (!parent) throw new Error('El nodo que quieres expandir ya no existe.');
  const incoming = (raw.nodes || []).map(n => ({ ...n, parents: (n.parents && n.parents.length ? n.parents : [parentId]) }));
  const added = cleanNodes(incoming, structure.nodes);
  if (!added.length) throw new Error('No se encontraron consecuencias nuevas para este punto.');
  const nodes = [...structure.nodes, ...added];
  const links = [...structure.links, ...cleanLinks(raw.links, nodes)].slice(0, 14);
  return { structure: { ...structure, nodes, links }, added: added.map(n => n.id) };
}

// Elige un modelo local según las palabras de la decisión.
export function pickModel(text) {
  return MODELS.list.find(m => m.match.test(text)) || MODELS.generic;
}

export function fromModel(model, decision) {
  const nodes = model.nodes.map(n => ({
    id: n.id, h: n.h, p: n.p || [], type: n.type,
    label: n.label === '{decision}' ? shortDecision(decision) : n.label,
    detail: n.detail, curve: n.curve.slice(), valve: n.valve || ''
  }));
  return {
    version: 1,
    title: nodes[0].label,
    summary: nodes[0].detail,
    decision,
    unit: model.unit,
    capacity: model.reversal[3],
    nodes,
    links: model.links.map(l => l.slice()),
    reversal: model.reversal.slice(),
    options: cleanOptions(model.options.map(([group, label, x, y, saves]) => {
      let costly, closes;
      if (x != null && y != null) { costly = Math.min(x, y); closes = Math.max(x, y); } else { costly = x ?? y; closes = null; }
      return { group, label, costly, closes, saves };
    })),
    valves: model.valves.map(v => ({ action: v, when: null, effect: '' })),
    scenarios: cleanScenarios(model.scenarios),
    assumptions: model.assumptions.map(a => ({ ...a })),
    model: model.name
  };
}
