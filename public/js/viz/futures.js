// Futuros al alcance: cada línea es algo que hoy podrías decidir hacer.
// Abierta, más cara (discontinua) o rota antes de llegar (cerrada).
import { HORIZONS, at, timeLabel, fmt } from '../core/format.js';
import { el, linePath } from './svg.js';

export function createField({ svg }) {
  const F = { items: [] };

  function build({ sim }) {
    svg.innerHTML = '';
    const box = svg.parentElement.getBoundingClientRect();
    const W = Math.max(320, box.width);
    const groups = [...new Set(sim.options.map(o => o.group))];
    const rows = sim.options.length + groups.length;
    const H = Math.max(440, Math.min(880, rows * 27 + 40));
    const ox = 18, oy = H / 2;
    const labelW = W < 600 ? 190 : 300;
    const step = (H - 40) / rows;
    let row = 0;
    // Capas: paneles de grupo al fondo, luego caminos, luego etiquetas
    const panelLayer = el('g', {}, svg), pathLayer = el('g', {}, svg), dotLayer = el('g', {}, svg);
    F.items = [];
    const panels = [];
    groups.forEach(gname => {
      const panel = { name: gname, top: 20 + row * step + step * 0.3, items: [] };
      row++;
      sim.options.filter(o => o.group === gname).forEach(o => {
        const y = 20 + row * step + step / 2; row++;
        const k = (y - oy) / (H / 2);
        const x = (W - labelW) * (0.7 + 0.3 * Math.sqrt(Math.max(0, 1 - k * k)));
        const d = `M${ox},${oy} C${ox + (x - ox) * 0.45},${oy} ${x - (x - ox) * 0.35},${y} ${x},${y}`;
        const path = el('path', { d, class: 'f-path open' }, pathLayer);
        // La ruptura de un camino cerrado ocurre antes de llegar a su destino
        const len = path.getTotalLength();
        const c1 = path.getPointAtLength(len * 0.8), c0 = path.getPointAtLength(len * 0.8 - 2);
        const ang = Math.atan2(c1.y - c0.y, c1.x - c0.x) + Math.PI / 2;
        path.setAttribute('pathLength', 1);
        const g = el('g', { class: 'f-opt', tabindex: 0 }, dotLayer);
        const title = el('title', {}, g);
        const cut = el('line', {
          x1: c1.x - Math.cos(ang) * 6, y1: c1.y - Math.sin(ang) * 6, x2: c1.x + Math.cos(ang) * 6, y2: c1.y + Math.sin(ang) * 6, class: 'f-cut', style: 'opacity:0'
        }, g);
        const cutLab = el('text', { x: c1.x + 9, y: c1.y - 7, class: 'f-cut-label' }, g);
        // Cada futuro es una pastilla: el punto de llegada y su nombre
        const chip = el('rect', { class: 'f-chip open', rx: 6, x: x - 10, y: y - 11, height: 22, width: 40 }, g);
        const dot = el('circle', { cx: x, cy: y, r: 3.5, class: 'f-dot open' }, g);
        const lab = el('text', { x: x + 12, y: y + 4, class: 'f-label open' }, g);
        lab.textContent = o.label;
        const w = lab.getBBox().width || o.label.length * 6.4;
        chip.setAttribute('width', w + 32);
        panel.items.push({ x, y, right: x - 10 + w + 32 });
        F.items.push({ o, path, dot, cut, cutLab, chip, lab, title });
      });
      panels.push(panel);
    });

    // Paneles de grupo alineados entre sí, con su nombre en una pestaña
    const all = panels.flatMap(p => p.items);
    const left = Math.min(...all.map(m => m.x)) - 24;
    const right = Math.max(...all.map(m => m.right)) + 12;
    panels.forEach(p => {
      if (!p.items.length) return;
      const bottom = p.items[p.items.length - 1].y + step * 0.62;
      el('rect', { class: 'f-panel', x: left, y: p.top, width: right - left, height: bottom - p.top, rx: 10 }, panelLayer);
      const tab = el('rect', { class: 'f-tab', x: left + 10, y: p.top - 9, height: 18, width: 40, rx: 5 }, panelLayer);
      const name = el('text', { class: 'f-group', x: left + 19, y: p.top + 3.5 }, panelLayer);
      name.textContent = p.name;
      tab.setAttribute('width', (name.getBBox().width || p.name.length * 7) + 18);
    });

    // El origen es la decisión: un punto que brilla
    el('circle', { cx: ox, cy: oy, r: 17, class: 'f-origin-halo' }, svg);
    el('circle', { cx: ox, cy: oy, r: 10, class: 'f-origin-ring' }, svg);
    el('circle', { cx: ox, cy: oy, r: 6, class: 'f-origin' }, svg);

    // Si las etiquetas no caben, el dibujo se reduce en lugar de salirse
    const VW = Math.max(W, right + 4);
    svg.setAttribute('viewBox', `0 0 ${VW} ${H}`);
    svg.style.height = Math.round(H * (W / VW)) + 'px';
  }

  function update({ sim, state }) {
    const c = { open: 0, costly: 0, lost: 0 };
    F.items.forEach(it => {
      const o = sim.options[it.o.i] || it.o;
      const st = sim.optionStatus(o, state.t);
      c[st]++;
      it.path.setAttribute('class', `f-path ${st}`);
      it.dot.setAttribute('class', `f-dot ${st}`);
      it.chip.setAttribute('class', `f-chip ${st}`);
      it.lab.setAttribute('class', `f-label ${st}`);
      it.cut.style.opacity = st === 'lost' ? 1 : 0;
      it.cutLab.textContent = st === 'lost' && o.closes != null ? HORIZONS[o.closes].toLowerCase() : '';
      const parts = [o.label + '.'];
      parts.push(o.costly != null && o.costly <= 5 ? `Se encarece desde ${HORIZONS[o.costly].toLowerCase()}.` : 'No se encarece.');
      parts.push(o.closes != null ? `Se cierra en ${HORIZONS[o.closes].toLowerCase()}.` : 'No se cierra.');
      if (o.why) parts.push(o.why);
      it.title.textContent = parts.join(' ');
    });
    return c;
  }

  return { build, update };
}

// Curva del costo de cambiar de opinión frente a la capacidad de la persona
export function renderCurve(svg, sim, alt, t) {
  const W = Math.max(260, svg.getBoundingClientRect().width || 320), H = 190, pl = 4, pr = 4, pt = 16, pb = 22;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const max = Math.max(...sim.reversal, ...alt.reversal, sim.budget) * 1.12 || 1;
  const X = tt => pl + (tt / 5) * (W - pl - pr);
  const Y = v => H - pb - (v / max) * (H - pt - pb);
  const pathOf = arr => linePath(Array.from({ length: 61 }, (_, i) => { const tt = (i / 60) * 5; return [X(tt), Y(at(arr, tt))]; }));
  const line = pathOf(sim.reversal);
  let out = `<path class="c-area" d="${line}L${X(5)},${Y(0)}L${X(0)},${Y(0)}Z"/>`;
  out += `<path class="c-ghost" d="${pathOf(alt.reversal)}"/>`;
  out += `<path class="c-line" d="${line}"/>`;
  out += `<line class="c-budget" x1="${X(0)}" x2="${X(5)}" y1="${Y(sim.budget)}" y2="${Y(sim.budget)}"/>`;
  out += `<text class="c-label" x="${X(0)}" y="${Y(sim.budget) - 6}">Lo que puedes absorber para cambiar de rumbo</text>`;
  HORIZONS.forEach((l, i) => { out += `<text class="c-label" x="${X(i)}" y="${H - 4}" text-anchor="${i === 0 ? 'start' : i === 5 ? 'end' : 'middle'}">${l}</text>`; });
  if (sim.noReturnT != null) {
    const rx = X(sim.noReturnT), ry = Y(sim.budget);
    out += `<circle class="c-ret" cx="${rx}" cy="${ry}" r="4"/>`;
    out += `<text class="c-ret-label" x="${Math.min(rx + 8, W - 130)}" y="${ry + 16}">No retorno, ${timeLabel(sim.noReturnT)}</text>`;
  }
  const nx = X(t);
  out += `<line class="c-now" x1="${nx}" x2="${nx}" y1="${pt}" y2="${H - pb}"/><circle class="c-dot" cx="${nx}" cy="${Y(sim.costAt(t))}" r="3"/>`;
  svg.innerHTML = out;
  const now = sim.costAt(t);
  return `Revertir a ${timeLabel(t)} costaría unas ${fmt(now)} ${sim.unit}. ` +
    (sim.noReturnT != null ? `Después de ${timeLabel(sim.noReturnT)}, cuesta más de lo que puedes absorber.` : 'Con estos recursos, la salida sigue abierta durante todo el horizonte.') +
    ` La línea punteada es la curva ${sim.params.valve ? 'sin' : 'con'} válvulas de escape.`;
}
