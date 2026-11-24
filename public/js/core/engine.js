// Motor de cálculo: convierte una estructura de simulación y los parámetros
// del usuario en métricas en el tiempo. Determinista y sin dependencias.
import { at, clamp } from './format.js';

export const RESOURCES = { bajos: 0.55, medios: 1, altos: 2 };
export const DEPENDENCIES = { pocas: 0.8, algunas: 1, muchas: 1.35 };
export const TOLERANCE = { baja: 0.4, media: 0.55, alta: 0.7 };
export const DEFAULT_PARAMS = { horizon: 5, resources: 'medios', deps: 'algunas', tolerance: 'media', valve: false };

export function compute(structure, params = {}) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const depMul = DEPENDENCIES[p.deps] ?? 1;

  const nodes = structure.nodes.map(n => ({ ...n, p: n.p || [] }));
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  nodes.forEach(n => { n.children = nodes.filter(c => c.p.includes(n.id)).map(c => c.id); });

  // Intensidad de un nodo en el tiempo t: las válvulas atenúan dependencias e irreversibles
  function intensity(n, t) {
    if (t < n.h - 0.001) return 0;
    let v = at(n.curve, t);
    const structural = n.type === 'dependency' || n.type === 'irreversible';
    if (p.valve && (structural || n.valve)) v *= 0.6;
    if (structural) v *= 0.85 + 0.15 * depMul;
    return clamp(v);
  }

  // Costo de revertir la decisión en cada horizonte
  const reversal = structure.reversal.map((c, h) => {
    let v = c * depMul;
    if (p.valve && h >= 2) v *= 0.45;
    return +v.toFixed(2);
  });
  const budget = +(structure.capacity * (RESOURCES[p.resources] ?? 1)).toFixed(2);

  // Punto de no retorno: cuando revertir cuesta más de lo que puedes absorber
  let noReturnT = null;
  for (let h = 0; h < reversal.length; h++) {
    if (reversal[h] > budget) {
      if (h === 0) noReturnT = 0;
      else {
        const a = reversal[h - 1], b = reversal[h];
        noReturnT = h - 1 + clamp((budget - a) / ((b - a) || 1));
      }
      break;
    }
  }

  const options = structure.options.map((o, i) => {
    let { costly, closes } = o;
    if (p.deps === 'muchas') {
      if (closes != null) closes = Math.max(1, closes - 1);
      if (costly != null) costly = Math.max(0, costly - 1);
    }
    if (p.valve && o.saves) { closes = null; if (costly != null) costly = Math.min(6, costly + 1); }
    return { ...o, i, costly, closes };
  });
  const optionStatus = (o, t) => {
    if (o.closes != null && t >= o.closes) return 'lost';
    if (o.costly != null && t >= o.costly) return 'costly';
    return 'open';
  };
  const lostAt = h => options.filter(o => optionStatus(o, h) === 'lost').length;

  const riskNodes = nodes.filter(n => n.type === 'risk' || n.type === 'irreversible');
  const baseRisk = h => riskNodes.reduce((a, n) => a + intensity(n, h), 0) / Math.max(1, riskNodes.length);
  const structuralAt = h => nodes.filter(n => (n.type === 'dependency' || n.type === 'irreversible') && n.h <= h).length;

  const H = [0, 1, 2, 3, 4, 5];
  const scenarios = structure.scenarios.map(s => {
    const after = h => s.shock == null || h >= s.shock;
    const hit = h => s.shock != null && h >= s.shock;
    const risk = H.map(h => clamp(baseRisk(h) * (after(h) ? s.riskMul : 1) * 1.4));
    const cost = H.map(h => Math.max(0, reversal[h] + s.costAdd[h] * depMul));
    const rev = H.map(h => clamp(budget / (budget + cost[h])));
    const deps = H.map(h => Math.max(0, structuralAt(h) + (hit(h) ? Math.sign(s.lost) * Math.ceil(Math.abs(s.lost) / 3) : 0)));
    const lost = H.map(h => clamp(lostAt(h) + (hit(h) ? s.lost : 0), 0, options.length));
    const kept = lost.map(l => options.length - l);
    return { ...s, optionsDelta: s.lost, risk, cost, rev, deps, lost, kept };
  });

  return {
    structure, params: p, nodes, byId, links: structure.links,
    reversal, budget, noReturnT, options, optionStatus, intensity, scenarios,
    critical: TOLERANCE[p.tolerance] ?? 0.55,
    unit: structure.unit,
    costAt: t => at(reversal, t)
  };
}

// Resumen en cifras para un momento dado (lo usan la vista general y las pruebas)
export function snapshot(sim, t) {
  const c = { open: 0, costly: 0, lost: 0 };
  sim.options.forEach(o => { c[sim.optionStatus(o, t)]++; });
  const active = sim.nodes.filter(n => n.id !== 'o' && t >= n.h);
  const locked = active.filter(n => n.type === 'irreversible').length;
  const critical = active.filter(n => n.type === 'risk' && sim.intensity(n, t) >= sim.critical).length;
  return { ...c, total: sim.options.length, cost: sim.costAt(t), locked, critical, consequences: active.length };
}
