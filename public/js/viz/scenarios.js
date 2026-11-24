// Escenarios: cinco corrientes que nacen del mismo punto.
// El grosor de cada una es el costo acumulado de revertir.
import { HORIZONS, at, timeLabel, fmt, level, esc } from '../core/format.js';
import { el, linePath } from './svg.js';

export function createDelta({ svg, onPick }) {
  const D = { bands: {} };

  function build({ sim }) {
    svg.innerHTML = '';
    const rect = svg.getBoundingClientRect();
    const W = Math.max(340, rect.width), H = Math.max(360, rect.height || 460);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const narrow = W < 700;
    const x0 = 28, x1 = W - (narrow ? 70 : 290);
    const X = t => x0 + (t / 5) * (x1 - x0);
    D.X = X;
    const oy = H / 2 + 10;
    const maxCost = Math.max(1, ...sim.scenarios.flatMap(c => c.cost));
    HORIZONS.forEach((l, i) => {
      const g = el('g', { class: 'd-col' }, svg);
      el('text', { x: X(i), y: 16, 'text-anchor': i === 0 ? 'start' : 'middle' }, g).textContent = l;
      el('line', { x1: X(i), x2: X(i), y1: 26, y2: H - 8 }, g);
    });
    D.now = el('line', { class: 'd-now', y1: 26, y2: H - 8 }, svg);
    D.bands = {};
    sim.scenarios.forEach((c, i) => {
      const endY = 54 + (i / (sim.scenarios.length - 1)) * (H - 100);
      const cy = t => {
        let f = Math.pow(t / 5, 1.6);
        if (c.shock != null && t > c.shock - 0.5) f = Math.min(1, f + 0.25 * Math.min(1, t - c.shock + 0.5));
        return oy + (endY - oy) * Math.min(1, f);
      };
      const top = [], bot = [], mid = [];
      for (let k = 0; k <= 60; k++) {
        const t = (k / 60) * 5;
        const w = 1.5 + (at(c.cost, t) / maxCost) * (narrow ? 24 : 44);
        top.push([X(t), cy(t) - w / 2]); bot.push([X(t), cy(t) + w / 2]); mid.push([X(t), cy(t)]);
      }
      const d = linePath(top) + 'L' + linePath(bot.reverse()).slice(1) + 'Z';
      const g = el('g', { class: 'band-group', tabindex: 0, role: 'button', 'aria-label': `Escenario ${c.k}: ${c.name}` }, svg);
      const band = el('path', { d, class: 'band' }, g);
      const line = el('path', { d: linePath(mid), class: 'band-line' }, g);
      const key = el('text', { x: X(5) + 16, y: endY + 9, class: 'band-key' }, g); key.textContent = c.k;
      const name = el('text', { x: X(5) + 42, y: endY + 4, class: 'band-name' }, g);
      name.textContent = narrow ? '' : (c.name.length > 34 ? c.name.slice(0, 33) + '…' : c.name);
      el('title', {}, g).textContent = `${c.name}. ${c.desc}`;
      if (c.shock != null) {
        const good = c.optionsDelta < 0;
        el('circle', { cx: X(c.shock), cy: cy(c.shock), r: 4.5, class: good ? 'shock good' : 'shock' }, g);
        const end = c.shock === 5;
        el('text', { x: X(c.shock) + (end ? -8 : 8), y: cy(c.shock) - 10, class: good ? 'shock-label good' : 'shock-label', 'text-anchor': end ? 'end' : 'start' }, g)
          .textContent = good ? 'giro' : 'impacto';
      }
      g.addEventListener('click', () => onPick(c.k));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(c.k); } });
      D.bands[c.k] = { g, band, line, key, name };
    });
    el('circle', { cx: X(0), cy: oy, r: 5, class: 'd-origin' }, svg);
  }

  function update({ state }) {
    const nx = D.X(state.t);
    D.now.setAttribute('x1', nx); D.now.setAttribute('x2', nx);
    Object.entries(D.bands).forEach(([k, b]) => {
      const cls = state.pick[0] === k ? 'sel-a' : state.pick[1] === k ? 'sel-b' : '';
      b.band.setAttribute('class', `band ${cls}`);
      b.line.setAttribute('class', `band-line ${cls}`);
      b.key.setAttribute('class', `band-key ${cls}`);
      b.name.setAttribute('class', `band-name ${cls}`);
      b.g.setAttribute('aria-pressed', String(!!cls));
    });
  }

  return { build, update };
}

const METRICS = sim => [
  { key: 'risk', name: 'Exposición al riesgo', f: v => level(v), lower: true },
  { key: 'cost', name: `Costo de revertir (${sim.unit})`, f: v => fmt(v), lower: true },
  { key: 'rev', name: 'Reversibilidad', f: v => Math.round(v * 100) + '%', lower: false },
  { key: 'deps', name: 'Dependencias activas', f: v => String(Math.round(v)), lower: true },
  { key: 'kept', name: 'Futuros conservados', f: v => `${Math.round(v)} de ${sim.options.length}`, lower: false },
  { key: 'lost', name: 'Futuros perdidos', f: v => String(Math.round(v)), lower: true }
];

// Frase que resume la diferencia entre dos futuros en el momento elegido
function summary(sim, A, B, t) {
  const when = timeLabel(t) === 'hoy' ? 'Hoy' : `A ${timeLabel(t)}`;
  if (!B) return `${when}, revertir en el escenario ${A.k} costaría ${fmt(at(A.cost, t))} ${sim.unit} y conservarías ${Math.round(at(A.kept, t))} de ${sim.options.length} futuros.`;
  const dc = at(B.cost, t) - at(A.cost, t);
  const dk = Math.round(at(B.kept, t)) - Math.round(at(A.kept, t));
  const costPart = Math.abs(dc) < 0.05 ? `revertir cuesta lo mismo en ${A.k} y en ${B.k}` :
    `revertir en ${dc > 0 ? B.k : A.k} cuesta ${fmt(Math.abs(dc))} ${sim.unit} más que en ${dc > 0 ? A.k : B.k}`;
  const keptPart = dk === 0 ? 'ambos conservan los mismos futuros' :
    `${dk < 0 ? B.k : A.k} deja ${Math.abs(dk)} ${Math.abs(dk) === 1 ? 'futuro' : 'futuros'} menos al alcance`;
  return `${when}, ${costPart} y ${keptPart}.`;
}

export function renderCompare(box, sim, pick, t) {
  const sc = pick.map(k => sim.scenarios.find(c => c.k === k)).filter(Boolean);
  if (!sc.length) { box.innerHTML = '<p class="cmp__empty">Elige uno o dos futuros en el diagrama para compararlos.</p>'; return; }
  const [A, B] = sc;
  const who = sc.map((c, i) => `<div class="${i ? 'cmp__b' : 'cmp__a'}"><span class="k">Escenario ${c.k}</span><h3>${esc(c.name)}</h3><p>${esc(c.desc)}</p></div>`).join('');
  const w = 220, h = 52;
  const html = METRICS(sim).map(m => {
    const all = sc.flatMap(c => c[m.key]);
    const mx = Math.max(...all, 0.0001), mn = Math.min(0, ...all);
    const Y = v => h - 4 - ((v - mn) / (mx - mn || 1)) * (h - 8);
    const X = tt => (tt / 5) * w;
    const path = arr => linePath(Array.from({ length: 41 }, (_, i) => { const tt = (i / 40) * 5; return [X(tt), Y(at(arr, tt))]; }));
    const va = at(A[m.key], t), vb = B ? at(B[m.key], t) : null;
    return `<div class="metric"><h4>${m.name}</h4>
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
        <line class="m-now" x1="${X(t)}" x2="${X(t)}" y1="0" y2="${h}"/>
        <path class="m-a" d="${path(A[m.key])}"/>${B ? `<path class="m-b" d="${path(B[m.key])}"/>` : ''}
        <circle class="m-dot-a" cx="${X(t)}" cy="${Y(va)}" r="2.5"/>${B ? `<circle class="m-dot-b" cx="${X(t)}" cy="${Y(vb)}" r="2.5"/>` : ''}
      </svg>
      <div class="vals"><span class="va">${A.k} ${m.f(va)}</span>${B ? `<span class="vb">${B.k} ${m.f(vb)}</span>` : ''}</div></div>`;
  }).join('');
  box.innerHTML = `<p class="cmp__summary">${esc(summary(sim, A, B, t))}</p><div class="cmp__who">${who}</div><div class="cmp__metrics">${html}</div>`;
}
