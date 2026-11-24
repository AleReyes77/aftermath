import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAI, mergeExpansion, fromModel, pickModel } from '../public/js/core/structure.js';
import { compute, snapshot } from '../public/js/core/engine.js';
import { timeLabel, at } from '../public/js/core/format.js';
import { MODELS } from '../public/js/core/models.js';
import { AI_OUTPUT } from './fixtures.js';

test('normaliza la salida de la IA y corrige errores estructurales', () => {
  const s = normalizeAI(AI_OUTPUT, '¿Qué pasa si me mudo por un trabajo?');
  const ids = s.nodes.map(n => n.id);
  assert.equal(new Set(ids).size, ids.length, 'ids únicos');
  assert.equal(s.nodes[0].id, 'o');
  assert.equal(s.nodes.filter(n => n.type === 'decision').length, 1, 'solo el origen es decisión');
  const byId = Object.fromEntries(s.nodes.map(n => [n.id, n]));
  for (const n of s.nodes.slice(1)) {
    assert.ok(n.p.length > 0, `${n.id} tiene padre`);
    for (const pid of n.p) {
      assert.ok(byId[pid], `${n.id}: el padre ${pid} existe`);
      if (pid !== 'o') assert.ok(byId[pid].h < n.h, `${n.id} aparece después de ${pid}`);
    }
    assert.equal(n.curve.length, 6);
    n.curve.forEach((v, i) => { if (i < n.h) assert.equal(v, 0, `${n.id} no tiene intensidad antes de aparecer`); });
  }
  assert.equal(byId.n6.h, 4, 'el efecto se mueve después de su causa');
  assert.equal(s.links.length, 1, 'se descartan vínculos a nodos inexistentes');
  const inverted = s.options.find(o => o.label === 'Mudarse otra vez');
  assert.ok(inverted.costly < inverted.closes, 'se encarece antes de cerrarse');
  assert.deepEqual(s.scenarios.map(x => x.k), ['A', 'B', 'C', 'D', 'E'], 'siempre cinco escenarios');
  assert.equal(s.assumptions.length, 1, 'se descartan supuestos vacíos');
});

test('rechaza respuestas vacías', () => {
  assert.throws(() => normalizeAI({ nodes: [] }, 'decisión'), /muy pocas consecuencias/);
  assert.throws(() => normalizeAI(null, 'decisión'), /formato/);
});

test('calcula el punto de no retorno y el estado de las opciones', () => {
  const s = normalizeAI(AI_OUTPUT, 'decisión');
  const sim = compute(s, { resources: 'medios' });
  assert.equal(sim.budget, 3);
  assert.ok(sim.noReturnT > 2 && sim.noReturnT < 3, 'cruza la capacidad entre 90 días y un año');
  const back = sim.options.find(o => o.label === 'Volver a tu ciudad');
  assert.equal(sim.optionStatus(back, 0), 'open');
  assert.equal(sim.optionStatus(back, 3.5), 'costly');
  assert.equal(sim.optionStatus(back, 4), 'lost');
  const withValves = compute(s, { valve: true });
  const backV = withValves.options.find(o => o.label === 'Volver a tu ciudad');
  assert.equal(withValves.optionStatus(backV, 5), 'costly', 'las válvulas mantienen la opción abierta');
  assert.ok(withValves.reversal[4] < sim.reversal[4], 'las válvulas abaratan revertir');
  const rich = compute(s, { resources: 'altos' });
  assert.ok(rich.noReturnT == null || rich.noReturnT > sim.noReturnT, 'más recursos retrasan el no retorno');
});

test('los escenarios conservan su dirección y comparan métricas', () => {
  const sim = compute(normalizeAI(AI_OUTPUT, 'decisión'), {});
  const E = sim.scenarios.find(x => x.k === 'E');
  const B = sim.scenarios.find(x => x.k === 'B');
  assert.equal(E.optionsDelta, -2);
  assert.ok(B.cost[5] > E.cost[5]);
  assert.ok(B.kept[5] <= E.kept[5]);
  const snap = snapshot(sim, 5);
  assert.equal(snap.open + snap.costly + snap.lost, snap.total);
});

test('los modelos locales producen estructuras válidas', () => {
  for (const m of [...MODELS.list, MODELS.generic]) {
    const s = fromModel(m, m.example || '¿Qué pasa si cambio de carrera?');
    const sim = compute(s, {});
    assert.ok(sim.nodes.length > 8, m.id);
    assert.equal(sim.scenarios.length, 5, m.id);
    assert.ok(s.assumptions.length >= 3, m.id);
  }
  assert.equal(pickModel('Voy a pedir un préstamo hipotecario').id, 'debt');
  assert.equal(pickModel('Aprender a tocar piano').id, 'generic');
});

test('una expansión agrega nodos posteriores al punto explorado', () => {
  const s = normalizeAI(AI_OUTPUT, 'decisión');
  const { structure, added } = mergeExpansion(s, {
    nodes: [{ id: 'n1', horizon: 0, parents: [], type: 'risk', label: 'Nuevo efecto', detail: 'x', intensity: [0, 0, 0, 0.5, 0.6, 0.6], valve: '' }],
    links: []
  }, 'n4');
  assert.equal(added.length, 1);
  const n = structure.nodes.find(x => x.id === added[0]);
  assert.notEqual(n.id, 'n1', 'no reutiliza un id existente');
  assert.deepEqual(n.p, ['n4']);
  assert.ok(n.h > s.nodes.find(x => x.id === 'n4').h);
  assert.throws(() => mergeExpansion(s, { nodes: [], links: [] }, 'n4'), /No se encontraron/);
});

test('formatea el tiempo en lenguaje natural', () => {
  assert.equal(timeLabel(0), 'hoy');
  assert.equal(timeLabel(1), '30 días');
  assert.equal(timeLabel(3), '12 meses');
  assert.equal(timeLabel(5), '5 años');
  assert.equal(at([0, 10, 20, 30, 40, 50], 2.5), 25);
});
