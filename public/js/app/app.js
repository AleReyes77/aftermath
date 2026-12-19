// Espacio de trabajo de Aftermath.
import { api } from './api.js';
import { renderSentence } from './sentence.js';
import { compute, snapshot, DEFAULT_PARAMS } from '../core/engine.js';
import { HORIZONS, TYPES, TYPE_COLOR, timeLabel, fmt, level, esc } from '../core/format.js';
import { createGraph, ancestorsOf, isHidden } from '../viz/graph.js';
import { createField, renderCurve } from '../viz/futures.js';
import { createDelta, renderCompare } from '../viz/scenarios.js';
import { createTimeDock } from '../viz/timedock.js';
import { linePath } from '../viz/svg.js';

const $ = s => document.querySelector(s);
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => window.innerWidth <= 860;

const state = {
  status: { ai: false, model: null },
  library: [],
  record: null, sim: null, alt: null,
  params: { ...DEFAULT_PARAMS },
  t: 0, selected: null, collapsed: new Set(), pick: ['A', 'B'],
  view: 'map', built: {}, running: null, expanding: false
};

/* ---------- vistas ---------- */
const graph = createGraph({
  wrap: $('#graphWrap'), svg: $('#graph'),
  onSelect: id => select(id),
  onToggle: id => {
    state.collapsed.has(id) ? state.collapsed.delete(id) : state.collapsed.add(id);
    if (state.selected && isHidden(state.sim, state.collapsed, state.selected)) state.selected = null;
    update();
  }
});
const field = createField({ svg: $('#field') });
const delta = createDelta({
  svg: $('#delta'),
  onPick: k => {
    const p = state.pick;
    if (p.includes(k)) state.pick = p.filter(x => x !== k);
    else if (p.length < 2) state.pick = [...p, k];
    else state.pick = [p[0], k];
    update();
  }
});
const dock = createTimeDock($('#timedock'), { onChange: t => { state.t = t; update(); } });

function ctx() { return { sim: state.sim, state }; }

function buildView(view) {
  if (!state.sim) return;
  if (view === 'map') graph.build(ctx());
  if (view === 'futures') field.build(ctx());
  if (view === 'scenarios') delta.build(ctx());
  state.built[view] = true;
}

function rebuild() {
  state.built = {};
  renderOverview();
  renderValves();
  renderAssumptions();
  buildView(state.view);
  update();
}

function update() {
  const { sim, t } = state;
  if (!sim) return;
  if (state.built.map) { graph.update(ctx()); graph.reveal(state.selected, inspectorCover()); }
  renderInspector();
  if (state.built.futures) {
    const c = field.update(ctx());
    renderFuturesText(c);
    $('#curveNote').textContent = renderCurve($('#curve'), sim, state.alt, t);
  }
  if (state.built.scenarios) {
    delta.update(ctx());
    renderCompare($('#compare'), sim, state.pick, t);
  }
  renderFacts();
}

function applyView(view) {
  state.view = view;
  document.querySelectorAll('#views [role="tab"]').forEach(b => {
    const on = b.dataset.view === view;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.dataset.view !== view; });
  if (view !== 'map') select(null, true);
}

function setView(view) {
  applyView(view);
  if (!state.built[view]) buildView(view);
  update();
}

$('#views').addEventListener('click', e => { const b = e.target.closest('[role="tab"]'); if (b) setView(b.dataset.view); });
$('#views').addEventListener('keydown', e => {
  const tabs = [...document.querySelectorAll('#views [role="tab"]')];
  const i = tabs.findIndex(b => b.dataset.view === state.view);
  const next = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
  if (next) { e.preventDefault(); setView(next.dataset.view); next.focus(); }
});

/* ---------- pantallas ---------- */
function show(screen) {
  $('#composer').hidden = screen !== 'composer';
  $('#progress').hidden = screen !== 'progress';
  $('#workspace').hidden = screen !== 'workspace';
  $('#views').hidden = screen !== 'workspace';
  $('#timedock').hidden = screen !== 'workspace';
  document.body.classList.toggle('has-views', screen === 'workspace');
}

function showComposer({ draft } = {}) {
  state.record = null; state.sim = null;
  select(null, true);
  if (location.hash) history.replaceState(null, '', location.pathname);
  show('composer');
  renderLibrary();
  if (draft) {
    $('#decision').value = draft.decision || '';
    $('#context').value = draft.context || '';
    $('#constraints').value = draft.constraints || '';
    if (draft.context || draft.constraints) toggleMore(true);
    Object.assign(state.params, draft.params || {});
  }
  renderSentence($('#composer [data-sentence]'), state.params, (k, v) => { state.params[k] = v; });
  autosize();
  setTimeout(() => $('#decision').focus(), 50);
}

/* ---------- compositor ---------- */
const input = $('#decision');
function autosize() { input.style.height = 'auto'; input.style.height = input.scrollHeight + 'px'; }
input.addEventListener('input', () => { autosize(); $('#composerError').textContent = ''; });
input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composerForm').requestSubmit(); } });
document.querySelectorAll('[data-example]').forEach(b => b.addEventListener('click', () => {
  input.value = b.dataset.example; autosize(); input.focus();
}));
function toggleMore(force) {
  const more = $('#more'), btn = $('#moreToggle');
  const open = force ?? more.hidden;
  more.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = open ? 'Ocultar contexto y restricciones' : 'Agregar contexto y restricciones';
}
$('#moreToggle').addEventListener('click', () => toggleMore());

$('#composerForm').addEventListener('submit', e => {
  e.preventDefault();
  const decision = input.value.trim();
  if (decision.length < 8) {
    $('#composerError').textContent = 'Describe la decisión con al menos una frase, por ejemplo: ¿Qué pasa si cambio de trabajo este año?';
    input.focus();
    return;
  }
  runSimulation({ decision, context: $('#context').value.trim(), constraints: $('#constraints').value.trim(), params: { ...state.params } });
});

/* ---------- simulación ---------- */
const STAGES = {
  thinking: 'Descomponiendo la decisión en sus dependencias',
  writing: 'Trazando consecuencias, opciones y escenarios'
};

async function runSimulation(body) {
  const controller = new AbortController();
  state.running = controller;
  show('progress');
  $('#progressDecision').textContent = body.decision;
  $('#progressStage').textContent = state.status.ai ? STAGES.thinking : 'Aplicando un modelo estructural local';
  $('#progressCounts').innerHTML = '';
  const started = Date.now();
  const timer = setInterval(() => {
    const s = Math.round((Date.now() - started) / 1000);
    $('#progressTime').textContent = state.status.ai ? `${s} s. Una simulación completa suele tardar alrededor de un minuto.` : '';
  }, 500);
  try {
    const result = await api.simulate(body, {
      signal: controller.signal,
      onEvent: evt => {
        if (evt.stage) $('#progressStage').textContent = STAGES[evt.stage] || '';
        if (evt.consequences != null) {
          $('#progressCounts').innerHTML = [
            [evt.consequences, 'consecuencias'], [evt.options, 'futuros'], [evt.scenarios, 'escenarios'], [evt.assumptions, 'supuestos']
          ].map(([n, l]) => `<div><dt>${n}</dt><dd>${l}</dd></div>`).join('');
        }
      }
    });
    await refreshLibrary();
    open(result.record, { play: true });
  } catch (err) {
    show('composer');
    $('#composerError').textContent = controller.signal.aborted ? 'Simulación cancelada.' : err.message;
  } finally {
    clearInterval(timer);
    state.running = null;
  }
}
$('#cancelSim').addEventListener('click', () => state.running?.abort());

/* ---------- abrir una simulación ---------- */
function recompute() {
  const s = state.record.structure;
  state.sim = compute(s, state.params);
  state.alt = compute(s, { ...state.params, valve: !state.params.valve });
  dock.setMax(state.params.horizon);
  dock.setNoReturn(state.sim.noReturnT);
  if (state.t > state.params.horizon) state.t = state.params.horizon;
}

function open(record, { play = false } = {}) {
  state.record = record;
  state.params = { ...DEFAULT_PARAMS, ...record.params };
  state.collapsed = new Set();
  state.selected = null;
  state.pick = ['A', 'B'];
  history.replaceState(null, '', `#s=${record.id}`);
  document.title = `${record.structure.title} · Aftermath`;
  show('workspace');
  recompute();
  $('#valveToggle').checked = state.params.valve;
  renderSentence($('#workspace [data-sentence]'), state.params, changeParam);
  state.t = play ? 0 : Math.min(1, state.params.horizon);
  dock.set(state.t, true);
  applyView('map');
  rebuild();
  renderLibrary();
  closeLibrary();
  if (play) setTimeout(() => dock.play(), reduce() ? 0 : 500);
}

let saveTimer;
function changeParam(key, value) {
  state.params[key] = value;
  recompute();
  dock.set(state.t, true);
  rebuild();
  clearTimeout(saveTimer);
  const id = state.record.id;
  saveTimer = setTimeout(() => api.saveParams(id, state.params).catch(() => toast('No se pudieron guardar los parámetros.')), 600);
}
$('#valveToggle').addEventListener('change', e => changeParam('valve', e.target.checked));

/* ---------- vista general ---------- */
function renderOverview() {
  const r = state.record, s = r.structure;
  const date = new Date(r.createdAt).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
  $('#ovSource').textContent = r.source === 'ia' ? `Simulación con IA, ${date}` : `Modelo estructural local: ${r.model}, ${date}`;
  $('#ovTitle').textContent = s.title || s.decision;
  $('#ovDecision').textContent = s.decision || s.title;
  $('#ovSummary').textContent = s.summary;
  const n = state.sim.options.length;
  $('#ovCount').textContent = `${n} ${n === 1 ? 'futuro trazado' : 'futuros trazados'}`;
}

// Tramos del panel de resumen: qué aparece a corto, medio y largo plazo
const BANDS = [
  { name: 'Corto plazo', when: 'hoy a 90 días', from: 0, to: 2 },
  { name: 'Medio plazo', when: '1 año', from: 3, to: 3 },
  { name: 'Largo plazo', when: '3 a 5 años', from: 4, to: 5 }
];
const WEIGHT = { irreversible: 0, risk: 1, dependency: 2, consequence: 3, opportunity: 4 };

function renderSummary(snap) {
  const { sim, t } = state;
  const kept = snap.open + snap.costly;
  const pct = snap.total ? Math.round((kept / snap.total) * 100) : 0;
  $('#ovMeter').innerHTML = `<div class="meter__row"><span>Futuros al alcance</span><strong>${kept} de ${snap.total}</strong></div>
    <div class="meter__bar" role="img" aria-label="${pct} por ciento de los futuros siguen al alcance"><i style="width:${pct}%"></i></div>`;
  $('#ovHorizons').innerHTML = BANDS.map(b => {
    const out = b.from > sim.params.horizon;
    const ns = sim.nodes.filter(n => n.id !== 'o' && n.h >= b.from && n.h <= b.to).sort((a, c) => (WEIGHT[a.type] ?? 5) - (WEIGHT[c.type] ?? 5));
    const names = ns.slice(0, 2).map(n => esc(n.label)).join(', ');
    const more = ns.length > 2 ? ` y ${ns.length - 2} más` : '';
    const text = out ? 'Fuera de tu horizonte.' : ns.length ? `${names}${more}.` : 'Sin consecuencias en este tramo.';
    return `<li class="${!out && t >= b.from - 0.001 ? 'is-reached' : ''}">
      <span class="horizons__icon" aria-hidden="true"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M8 5v3.2l2.2 1.4"/></svg></span>
      <div><strong>${b.name} <span>(${b.when})</span></strong><p>${text}</p></div></li>`;
  }).join('');
  $('#ovMetricsTitle').textContent = t <= 0.02 ? 'Métricas de hoy' : `Métricas a ${timeLabel(t)}`;
  const rows = [
    ['Consecuencias activas', snap.consequences, ''],
    ['Riesgos críticos', snap.critical, snap.critical ? 'red' : 'green'],
    ['Puntos irreversibles', snap.locked, snap.locked ? 'red' : 'green'],
    ['Futuros cerrados', snap.lost, snap.lost ? 'red' : 'green'],
    ['Costo de revertir', `${fmt(snap.cost)} ${esc(sim.unit)}`, snap.cost > sim.budget ? 'red' : 'amber']
  ];
  $('#ovMetrics').innerHTML = rows.map(([k, v, c]) => `<div><dt>${k}</dt><dd class="${c}">${v}</dd></div>`).join('');
}

function renderFacts() {
  const { sim, t } = state;
  const snap = snapshot(sim, t);
  const when = t <= 0.02 ? 'Hoy' : `A ${timeLabel(t)}`;
  const ret = sim.noReturnT == null
    ? 'Con tus recursos, siempre puedes revertir dentro del horizonte.'
    : t >= sim.noReturnT
      ? `<span class="red">Ya pasaste el punto de no retorno (${timeLabel(sim.noReturnT)}).</span>`
      : `El punto de no retorno llega a ${timeLabel(sim.noReturnT)}.`;
  $('#ovFacts').innerHTML = `${when} siguen al alcance <strong>${snap.open + snap.costly} de ${snap.total}</strong> futuros y revertir costaría <strong>${fmt(snap.cost)} ${esc(sim.unit)}</strong>. ${ret}`;
  renderSummary(snap);
}

function renderFuturesText(c) {
  const { sim, t, alt } = state;
  const altLost = alt.options.filter(o => alt.optionStatus(o, t) === 'lost').length;
  const diff = Math.abs(altLost - c.lost);
  const when = t <= 0.02 ? 'Hoy' : `A ${timeLabel(t)}`;
  $('#futSentence').innerHTML = `${when}, <em>${c.open + c.costly}</em> de tus ${sim.options.length} futuros siguen al alcance.`;
  const sample = cls => `<svg viewBox="0 0 34 8" aria-hidden="true"><line x1="0" y1="4" x2="34" y2="4" class="${cls}"/>${cls === 'll-lost' ? '<line x1="26" y1="0" x2="26" y2="8" class="ll-cut"/>' : ''}</svg>`;
  $('#futLegend').innerHTML = `
    <dt>${sample('ll-open')}<span class="n">${c.open}</span></dt><dd>abiertos, sin costo adicional</dd>
    <dt>${sample('ll-costly')}<span class="n">${c.costly}</span></dt><dd>alcanzables, pero cada vez más caros</dd>
    <dt>${sample('ll-lost')}<span class="n">${c.lost}</span></dt><dd>cerrados por la decisión</dd>
    <dt>${sample('ll-valve')}<span class="n">${diff}</span></dt><dd>${state.params.valve ? 'recuperados por las válvulas de escape' : 'se conservarían con válvulas de escape'}</dd>`;
}

function renderValves() {
  const v = state.record.structure.valves;
  const list = $('#valveList');
  list.hidden = !state.params.valve;
  list.innerHTML = v.map(x => `<li>${esc(x.action)}${x.when != null || x.effect ? `<span class="when">${x.when != null ? `Antes de ${HORIZONS[x.when].toLowerCase()}. ` : ''}${esc(x.effect)}</span>` : ''}</li>`).join('');
}

function renderAssumptions() {
  const a = state.record.structure.assumptions;
  $('#assumptions').innerHTML = a.length ? a.map(x => `
    <li class="assumption frag-${x.fragility}">
      <div class="assumption__frag"><span class="frag-bars" aria-hidden="true"><i></i><i></i><i></i></span>Fragilidad ${x.fragility}</div>
      <div><p class="assumption__text">${esc(x.text)}</p>${x.ifFails ? `<p class="assumption__fail"><strong>Si falla:</strong> ${esc(x.ifFails)}</p>` : ''}</div>
    </li>`).join('') : '<li class="muted">Esta simulación no registró supuestos.</li>';
}

/* ---------- inspector ---------- */
function inspectorCover() {
  return state.selected && !narrow() && window.innerWidth <= 1100 ? $('#inspector').offsetWidth : 0;
}

function select(id, silent) {
  state.selected = id;
  const insp = $('#inspector');
  insp.classList.toggle('is-open', !!id);
  insp.inert = !id;
  if (silent) return;
  update();
  if (id && narrow() && state.built.map) {
    const p = graph.pos(id), wrap = $('#graphWrap');
    if (p) wrap.scrollTo({ left: p.x - wrap.clientWidth / 2, top: p.y - wrap.clientHeight / 3, behavior: reduce() ? 'auto' : 'smooth' });
  }
}

function spark(n) {
  const sim = state.sim, w = 300, h = 64, pad = 4;
  const pts = Array.from({ length: 51 }, (_, i) => { const t = (i / 50) * 5; return [pad + (t / 5) * (w - pad * 2), h - 14 - sim.intensity(n, t) * (h - 24)]; });
  const line = linePath(pts);
  const nx = pad + (state.t / 5) * (w - pad * 2), ny = h - 14 - sim.intensity(n, state.t) * (h - 24);
  const ticks = HORIZONS.map((l, i) => `<text class="sp-axis" x="${pad + (i / 5) * (w - pad * 2)}" y="${h}" text-anchor="${i === 0 ? 'start' : i === 5 ? 'end' : 'middle'}">${l}</text>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="color:${TYPE_COLOR[n.type]}" aria-hidden="true">
    <path class="sp-area" d="${line}L${w - pad},${h - 14}L${pad},${h - 14}Z"/><path class="sp-line" d="${line}"/>
    <line class="sp-now" x1="${nx}" x2="${nx}" y1="0" y2="${h - 14}"/><circle class="sp-dot" cx="${nx}" cy="${ny}" r="2.5"/>${ticks}</svg>`;
}

function renderInspector() {
  const body = $('#inspectorBody');
  const { sim, t } = state, id = state.selected;
  if (!id || !sim?.byId[id]) { body.innerHTML = ''; return; }
  const n = sim.byId[id], v = sim.intensity(n, t), active = id === 'o' || t >= n.h;
  const cost = sim.costAt(t);
  const rel = (ids, title) => ids.length ? `<div class="insp__rel"><h4>${title}</h4><ul>${ids.map(i => {
    const m = sim.byId[i];
    return `<li><button type="button" data-go="${esc(i)}"><span class="insp__swatch" style="background:${TYPE_COLOR[m.type]}"></span>${esc(m.label)}</button></li>`;
  }).join('')}</ul></div>` : '';
  const order = sim.nodes.filter(x => !isHidden(sim, state.collapsed, x.id)).map(x => x.id);
  const idx = order.indexOf(id);
  const rev = n.type === 'irreversible' ? (active ? 'Ya no' : `Hasta ${HORIZONS[n.h].toLowerCase()}`) : cost > sim.budget ? 'Solo con recursos extraordinarios' : 'Sí, con esfuerzo';
  const canExpand = state.record.source === 'ia' && state.status.ai && id !== 'o';
  body.innerHTML = `
    <div class="insp__nav">
      <button type="button" data-go="${esc(order[(idx - 1 + order.length) % order.length])}">Anterior</button>
      <button type="button" data-go="${esc(order[(idx + 1) % order.length])}">Siguiente</button>
    </div>
    <div class="insp__head">
      <p class="insp__type mono tag"><span class="insp__swatch" style="background:${TYPE_COLOR[n.type]}"></span>${TYPES[n.type]}</p>
      <button type="button" class="insp__close" data-close aria-label="Cerrar el detalle">×</button>
    </div>
    <h2 class="insp__title">${esc(n.label)}</h2>
    <p class="insp__detail">${esc(n.detail)}</p>
    ${id === 'o' ? '' : `<div class="insp__spark">${spark(n)}</div>`}
    <dl>
      <div class="insp__row"><dt>Aparece</dt><dd>${HORIZONS[n.h]}</dd></div>
      ${id === 'o' ? '' : `<div class="insp__row"><dt>Intensidad a ${timeLabel(t)}</dt><dd>${active ? level(v) : 'Aún no ocurre'}</dd></div>`}
      <div class="insp__row"><dt>¿Se puede revertir?</dt><dd>${rev}</dd></div>
      <div class="insp__row"><dt>Costo de revertir la decisión ahora</dt><dd>${fmt(cost)} ${esc(sim.unit)}</dd></div>
    </dl>
    ${rel(n.p, 'Lo provoca')}
    ${rel(n.children, 'Desencadena')}
    ${n.valve ? `<div class="insp__valve"><strong>${state.params.valve ? 'Válvula activa' : 'Válvula de escape'}</strong>${esc(n.valve)}</div>` : ''}
    ${id === 'o' ? '' : `<div class="insp__expand">
      <button type="button" class="cta cta--quiet" data-expand ${canExpand && !state.expanding ? '' : 'disabled'}><span class="cta__node" aria-hidden="true"></span><span class="cta__path" aria-hidden="true"></span>${state.expanding ? 'Explorando…' : 'Explorar consecuencias más profundas'}</button>
      <p class="muted">${canExpand ? 'La IA agrega efectos de segundo y tercer orden a partir de este punto.' : state.record.source === 'ia' ? 'Requiere el motor de IA activo.' : 'Disponible en simulaciones hechas con IA.'}</p>
    </div>`}`;
}

$('#inspector').addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) {
    const target = go.dataset.go;
    ancestorsOf(state.sim, target).forEach(a => state.collapsed.delete(a));
    select(target);
  }
  if (e.target.closest('[data-close]')) select(null);
  if (e.target.closest('[data-expand]')) expand(state.selected);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (state.selected) select(null);
    else closeLibrary();
  }
});

async function expand(nodeId) {
  if (!nodeId || state.expanding) return;
  state.expanding = true;
  renderInspector();
  try {
    const result = await api.expand(state.record.id, nodeId, {});
    state.record = result.record;
    recompute();
    state.built = {};
    buildView(state.view);
    update();
    graph.markAdded(result.added);
    toast(`${result.added.length} consecuencias nuevas en el mapa`);
    refreshLibrary();
  } catch (err) {
    toast(err.message);
  } finally {
    state.expanding = false;
    renderInspector();
  }
}

/* ---------- biblioteca ---------- */
async function refreshLibrary() {
  try { state.library = await api.list(); } catch { state.library = []; }
  renderLibrary();
}

function renderLibrary() {
  const list = $('#libList');
  $('#libEmpty').hidden = state.library.length > 0;
  $('#libCount').textContent = state.library.length || '';
  list.innerHTML = state.library.map(r => {
    const date = new Date(r.updatedAt).toLocaleDateString('es', { day: 'numeric', month: 'short' });
    const current = state.record?.id === r.id;
    return `<li class="lib-item${current ? ' is-current' : ''}">
      <a href="#s=${esc(r.id)}"${current ? ' aria-current="page"' : ''}><span class="lib-title">${esc(r.title)}</span><span class="lib-meta">${date}, ${r.source === 'ia' ? 'con IA' : 'modelo local'}</span></a>
      <button type="button" class="lib-del" data-del="${esc(r.id)}" aria-label="Eliminar ${esc(r.title)}">Eliminar</button>
    </li>`;
  }).join('');
}

$('#libList').addEventListener('click', async e => {
  const del = e.target.closest('[data-del]');
  if (!del) return;
  if (!del.classList.contains('is-armed')) {
    del.classList.add('is-armed'); del.textContent = 'Confirmar';
    setTimeout(() => { del.classList.remove('is-armed'); del.textContent = 'Eliminar'; }, 4000);
    return;
  }
  const id = del.dataset.del;
  try {
    await api.remove(id);
    await refreshLibrary();
    if (state.record?.id === id) showComposer();
    toast('Simulación eliminada');
  } catch (err) { toast(err.message); }
});

$('#newSim').addEventListener('click', () => { closeLibrary(); showComposer(); });

function openLibrary() { $('#library').classList.add('is-open'); $('#scrim').hidden = false; $('#libToggle').setAttribute('aria-expanded', 'true'); }
function closeLibrary() { $('#library').classList.remove('is-open'); $('#scrim').hidden = true; $('#libToggle').setAttribute('aria-expanded', 'false'); }
$('#libToggle').addEventListener('click', () => ($('#library').classList.contains('is-open') ? closeLibrary() : openLibrary()));
$('#scrim').addEventListener('click', closeLibrary);
$('#libClose').addEventListener('click', closeLibrary);

$('#zoomIn').addEventListener('click', () => graph.zoom(1.2));
$('#zoomOut').addEventListener('click', () => graph.zoom(1 / 1.2));
$('#zoomFit').addEventListener('click', () => graph.zoom(0));

/* ---------- acciones ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-visible'), 2600);
}

$('#copyLink').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); toast('Enlace copiado'); }
  catch { toast('No se pudo copiar. Copia la dirección desde el navegador.'); }
});
$('#exportJson').addEventListener('click', () => {
  const r = state.record;
  const blob = new Blob([JSON.stringify({ ...r, params: state.params }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  const slug = r.structure.title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  a.href = URL.createObjectURL(blob);
  a.download = `aftermath-${slug || r.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Simulación exportada');
});

/* ---------- navegación ---------- */
async function route() {
  const m = location.hash.match(/^#s=([\w-]+)/);
  if (m) {
    if (state.record?.id === m[1]) return;
    try { open(await api.get(m[1])); }
    catch { toast('No se encontró esa simulación.'); showComposer(); }
    return;
  }
  const draft = sessionStorage.getItem('aftermath:draft');
  if (draft) {
    sessionStorage.removeItem('aftermath:draft');
    const d = JSON.parse(draft);
    showComposer({ draft: d });
    if (d.run) $('#composerForm').requestSubmit();
    return;
  }
  showComposer();
}
window.addEventListener('hashchange', route);

let rt;
window.addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(() => { if (state.sim) { state.built = {}; buildView(state.view); update(); } }, 150);
});

async function init() {
  try { state.status = await api.status(); } catch { state.status = { ai: false }; }
  const eng = $('#engine');
  eng.classList.toggle('is-ai', state.status.ai);
  $('#engineText').textContent = state.status.ai ? 'Motor de IA activo' : 'Modelos locales';
  eng.title = state.status.ai ? `Modelo: ${state.status.model}`
    : state.status.local ? 'Sin servidor: tus simulaciones se guardan en este navegador'
    : 'Agrega ANTHROPIC_API_KEY en .env para activar el motor de IA';
  $('#engineNote').textContent = state.status.ai
    ? 'La IA construye el mapa causal completo de tu decisión. Tarda alrededor de un minuto.'
    : state.status.local
      ? 'Estás usando Aftermath sin su servidor (por ejemplo, con Go Live): se usará un modelo estructural local y tus simulaciones se guardan en este navegador. Para usar el motor de IA, ábrelo con F5 «Abrir en el navegador».'
      : 'El motor de IA no está activo, así que se usará un modelo estructural local, menos específico. Agrega tu clave en el archivo .env para activarlo.';
  await refreshLibrary();
  route();
}
init();
