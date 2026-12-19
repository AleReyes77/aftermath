// Mapa de consecuencias: el tiempo corre de izquierda a derecha.
import { HORIZONS, TYPES, timeLabel, level, wrapText } from '../core/format.js';
import { el } from './svg.js';

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ancestorsOf(sim, id, acc = new Set()) {
  (sim.byId[id]?.p || []).forEach(p => { if (!acc.has(p)) { acc.add(p); ancestorsOf(sim, p, acc); } });
  return acc;
}
export function descendantsOf(sim, id, acc = new Set()) {
  (sim.byId[id]?.children || []).forEach(c => { if (!acc.has(c)) { acc.add(c); descendantsOf(sim, c, acc); } });
  return acc;
}
export function isHidden(sim, collapsed, id, seen = new Set()) {
  if (id === 'o') return false;
  if (seen.has(id)) return false;
  seen.add(id);
  const n = sim.byId[id];
  return n.p.every(pid => collapsed.has(pid) || isHidden(sim, collapsed, pid, seen));
}

function shapeFor(type, r) {
  if (type === 'dependency') return { x: -r, y: -r, width: r * 2, height: r * 2 };
  if (type === 'risk' || type === 'irreversible') { const k = r * 1.25; return { d: `M0,${-k} L${k},0 L0,${k} L${-k},0Z` }; }
  return { r };
}

export function createGraph({ wrap, svg, onSelect, onToggle, narrowWidth = 920 }) {
  const G = { nodes: {}, edges: [], xlinks: [], L: null, traceKey: '', pan: 0, z: 1 };

  // El zoom agranda el dibujo dentro de su marco, que se desplaza
  function applyZoom() {
    if (!G.L) return;
    svg.style.width = G.L.W * G.z + 'px';
    svg.style.height = G.L.H * G.z + 'px';
  }

  function layout(sim) {
    const narrow = window.innerWidth <= 860;
    const W = Math.max(wrap.clientWidth, narrow ? narrowWidth : 0);
    const counts = [0, 1, 2, 3, 4, 5].map(h => sim.nodes.filter(n => n.h === h && n.id !== 'o').length);
    const H = Math.max(wrap.clientHeight, 520, Math.max(...counts) * 92 + 140);
    const left = 70, right = narrow ? 160 : 170;
    const colX = h => left + 140 + h * ((W - left - right - 140) / 5);
    const pos = { o: { x: left, y: H / 2 + 10 } };
    for (let h = 0; h <= 5; h++) {
      const col = sim.nodes.filter(n => n.h === h && n.id !== 'o');
      col.forEach(n => {
        const ps = n.p.filter(id => pos[id]);
        n._want = ps.length ? ps.reduce((a, id) => a + pos[id].y, 0) / ps.length : H / 2;
      });
      col.sort((a, b) => a._want - b._want);
      const gap = Math.min(100, (H - 130) / Math.max(1, col.length));
      const ys = col.map(n => n._want);
      for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap);
      const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
      let shift = mean(col.map(n => n._want)) - mean(ys);
      if (ys.length) {
        shift = Math.max(shift, 80 - ys[0]);
        shift = Math.min(shift, H - 50 - ys[ys.length - 1]);
      }
      col.forEach((n, i) => { pos[n.id] = { x: colX(h), y: ys[i] + shift }; });
    }
    return { W, H, colX, pos, step: colX(1) - colX(0) };
  }

  const curve = (a, b) => {
    const dx = (b.x - a.x) * 0.5;
    return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
  };

  function build({ sim }) {
    svg.innerHTML = '';
    const L = layout(sim);
    G.L = L;
    svg.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`);
    applyZoom();

    const defs = el('defs', {}, svg);
    const lg = el('linearGradient', { id: 'nowFade', x1: 0, x2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#E5A14A', 'stop-opacity': 0 }, lg);
    el('stop', { offset: 1, 'stop-color': '#E5A14A', 'stop-opacity': 0.07 }, lg);

    const cam = el('g', { class: 'g-cam' }, svg);
    G.cam = cam;
    const bg = el('rect', { x: -400, y: 0, width: L.W + 800, height: L.H, fill: 'transparent' }, cam);
    bg.addEventListener('click', () => onSelect(null));

    G.cols = HORIZONS.map((lab, h) => {
      const g = el('g', { class: 'g-col' }, cam);
      el('line', { x1: L.colX(h), x2: L.colX(h), y1: 34, y2: L.H - 16 }, g);
      el('text', { x: L.colX(h) + 6, y: 28 }, g).textContent = lab;
      return g;
    });
    G.nowBand = el('rect', { class: 'g-now-band', y: 34, height: L.H - 50 }, cam);
    G.limit = el('rect', { class: 'g-limit', y: 0, height: L.H }, cam);
    G.limitLabel = el('text', { class: 'g-limit-label', y: L.H / 2 }, cam);
    G.ret = el('g', {}, cam);
    G.retLine = el('line', { class: 'g-ret-line', y1: 40, y2: L.H - 16 }, G.ret);
    G.retText = el('text', { y: L.H - 22, class: 'g-ret-label' }, G.ret);
    G.now = el('g', { class: 'g-now' }, cam);
    el('line', { x1: 0, x2: 0, y1: 40, y2: L.H - 16 }, G.now);
    G.nowText = el('text', { x: 6, y: 50 }, G.now);

    const edgeLayer = el('g', {}, cam);
    G.flowLayer = el('g', {}, cam);
    const xLayer = el('g', {}, cam);
    const nodeLayer = el('g', {}, cam);

    G.edges = [];
    sim.nodes.forEach(n => n.p.forEach(pid => {
      if (!L.pos[pid]) return;
      const d = curve(L.pos[pid], L.pos[n.id]);
      G.edges.push({ from: pid, to: n.id, d, path: el('path', { d, class: `edge to-${n.type}` }, edgeLayer) });
    }));

    G.xlinks = sim.links.map(([a, b, label]) => {
      const A = L.pos[a], B = L.pos[b];
      const mx = (A.x + B.x) / 2, my = Math.min(A.y, B.y) - 44;
      const g = el('g', {}, xLayer);
      el('path', { class: 'xlink', d: `M${A.x},${A.y} Q${mx},${my} ${B.x},${B.y}` }, g);
      el('text', { class: 'xlink-label', x: mx, y: (A.y + B.y) / 2 - 22, 'text-anchor': 'middle' }, g).textContent = label;
      return { a, b, g };
    });

    G.nodes = {};
    sim.nodes.forEach(n => {
      const P = L.pos[n.id];
      const isO = n.id === 'o';
      const g = el('g', { class: `node t-${n.type}`, transform: `translate(${P.x},${P.y})`, tabindex: 0, role: 'button', 'data-id': n.id }, nodeLayer);
      const halo = el('circle', { class: 'node-halo', r: 0 }, g);
      // Tarjeta detrás del nombre: las líneas pasan por debajo y salen por su borde
      const card = el('rect', { class: 'node-card', rx: isO ? 11 : 8 }, g);
      const ring = el('circle', { class: 'node-ring', r: 14 }, g);
      const shape = el(n.type === 'dependency' ? 'rect' : (n.type === 'risk' || n.type === 'irreversible') ? 'path' : 'circle', { class: 'node-shape' }, g);
      const lock = n.type === 'irreversible' ? el('line', { class: 'lock' }, g) : null;
      const lines = wrapText(n.label, isO ? 18 : Math.max(12, Math.floor((L.step - 44) / 6.3)));
      const lh = isO ? 21 : 15;
      const x = isO ? -8 : 16;
      const label = el('text', { class: 'node-label', x, y: isO ? -24 - (lines.length - 1) * lh : 4 }, g);
      lines.forEach((ln, i) => { el('tspan', { x, dy: i ? lh : 0 }, label).textContent = ln; });
      const sub = el('text', { class: 'node-sub', x, y: isO ? -24 - (lines.length - 1) * lh - 24 : 19 + (lines.length - 1) * lh }, g);
      sub.textContent = isO ? 'Tu decisión' : '';
      // El ancho de la tarjeta cabe el nombre y el texto más largo que tendrá debajo
      const lb = label.getBBox();
      let subW = 0;
      const candidates = isO ? ['Tu decisión'] : [`Aparece en ${HORIZONS[n.h].toLowerCase()}`, 'Intensidad latente', 'Intensidad media', 'Intensidad baja', 'Intensidad alta'];
      candidates.forEach(t => { sub.textContent = t; subW = Math.max(subW, sub.getComputedTextLength() || t.length * 6); });
      sub.textContent = isO ? 'Tu decisión' : '';
      const textRight = Math.max(lb.x + (lb.width || n.label.length * 6.7), x + subW);
      const subY = parseFloat(sub.getAttribute('y'));
      if (isO) {
        const top = subY - 20;
        card.setAttribute('x', -22); card.setAttribute('y', top);
        card.setAttribute('width', textRight + 16 + 22); card.setAttribute('height', 26 - top);
      } else {
        const top = (lb.height ? lb.y : -8) - 8;
        card.setAttribute('x', -14); card.setAttribute('y', top);
        card.setAttribute('width', textRight + 11 + 14); card.setAttribute('height', subY + 8 - top);
      }
      let toggle = null;
      if (n.children.length && !isO) {
        toggle = el('g', { class: 'toggle', transform: 'translate(0,-22)', role: 'button', tabindex: -1, 'aria-label': 'Contraer o expandir rama' }, g);
        el('circle', { r: 6 }, toggle);
        el('path', { d: 'M-3,0H3' }, toggle);
        toggle._v = el('path', { d: 'M0,-3V3' }, toggle);
        toggle.addEventListener('click', e => { e.stopPropagation(); onToggle(n.id); });
      }
      g.addEventListener('click', e => { e.stopPropagation(); onSelect(n.id); });
      g.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(n.id); }
        if ((e.key === '-' || e.key === '+') && toggle) { e.preventDefault(); onToggle(n.id); }
      });
      G.nodes[n.id] = { n, g, halo, shape, ring, lock, sub, toggle, wasActive: null };
    });
    G.traceKey = '';
  }

  function update({ sim, state }) {
    const { t, selected: sel, collapsed } = state;
    const L = G.L;
    const xAt = tt => L.colX(0) + (L.colX(5) - L.colX(0)) * (Math.max(0, tt) / 5);
    const nx = xAt(t);
    G.now.setAttribute('transform', `translate(${nx},0)`);
    G.nowText.textContent = timeLabel(t);
    G.nowBand.setAttribute('x', L.pos.o.x);
    G.nowBand.setAttribute('width', Math.max(0, nx - L.pos.o.x));
    G.cols.forEach((g, h) => g.classList.toggle('is-past', h <= t + 0.001));

    const hz = sim.params.horizon;
    if (hz < 5) {
      const lx = (L.colX(hz) + L.colX(hz + 1)) / 2;
      G.limit.setAttribute('x', lx); G.limit.setAttribute('width', L.W - lx + 400);
      G.limitLabel.setAttribute('x', lx + 14); G.limitLabel.textContent = 'Fuera de tu horizonte';
    } else { G.limit.setAttribute('width', 0); G.limitLabel.textContent = ''; }

    if (sim.noReturnT != null) {
      const rx = xAt(sim.noReturnT);
      G.ret.style.display = '';
      G.retLine.setAttribute('x1', rx); G.retLine.setAttribute('x2', rx);
      G.retText.setAttribute('x', rx + 6);
      G.retText.textContent = `Punto de no retorno, ${timeLabel(sim.noReturnT)}`;
      G.ret.classList.toggle('is-crossed', t >= sim.noReturnT);
    } else G.ret.style.display = 'none';

    const focus = sel ? new Set([sel, ...ancestorsOf(sim, sel), ...descendantsOf(sim, sel)]) : null;
    const trace = sel ? new Set([sel, ...ancestorsOf(sim, sel)]) : null;
    const hiddenSet = new Set(sim.nodes.filter(n => isHidden(sim, collapsed, n.id)).map(n => n.id));

    Object.values(G.nodes).forEach(o => {
      const n = o.n;
      const hide = hiddenSet.has(n.id);
      o.g.style.display = hide ? 'none' : '';
      if (hide) return;
      const v = sim.intensity(n, t);
      const active = n.id === 'o' || t >= n.h - 0.001;
      const r = n.id === 'o' ? 9 : active ? 4.5 + v * 5 : 4.5;
      const a = shapeFor(n.type, r);
      for (const k in a) o.shape.setAttribute(k, a[k]);
      o.ring.setAttribute('r', r + 8);
      const critical = active && n.type === 'risk' && v >= sim.critical;
      o.g.classList.toggle('is-latent', !active);
      o.g.classList.toggle('is-critical', critical);
      o.g.classList.toggle('is-selected', sel === n.id);
      o.g.classList.toggle('is-dim', !!focus && !focus.has(n.id));
      o.halo.setAttribute('r', active && (critical || n.type === 'irreversible') && v > 0.4 ? r + 10 + v * 6 : 0);
      if (o.lock) {
        const k = r * 0.7;
        o.lock.setAttribute('x1', -k); o.lock.setAttribute('y1', k); o.lock.setAttribute('x2', k); o.lock.setAttribute('y2', -k);
        o.lock.style.display = active ? '' : 'none';
      }
      if (o.wasActive === false && active && !reduce()) {
        o.g.classList.remove('is-new'); void o.g.getBBox(); o.g.classList.add('is-new');
      }
      o.wasActive = active;
      if (n.id !== 'o') o.sub.textContent = active ? `Intensidad ${level(v).toLowerCase()}` : `Aparece en ${HORIZONS[n.h].toLowerCase()}`;
      if (o.toggle) {
        const c = collapsed.has(n.id);
        o.toggle._v.style.display = c ? '' : 'none';
        o.toggle.setAttribute('aria-expanded', String(!c));
      }
      o.g.setAttribute('aria-label', `${n.label}. ${TYPES[n.type]}. ${active ? 'Intensidad ' + level(v).toLowerCase() : 'Aparece en ' + HORIZONS[n.h]}`);
      o.g.setAttribute('aria-pressed', String(sel === n.id));
    });

    const flows = [];
    G.edges.forEach(e => {
      const hide = hiddenSet.has(e.to) || hiddenSet.has(e.from) || collapsed.has(e.from);
      e.path.style.display = hide ? 'none' : '';
      const latent = t < sim.byId[e.to].h - 0.001;
      e.path.classList.toggle('is-latent', latent);
      const onFocus = focus && focus.has(e.to) && focus.has(e.from);
      e.path.classList.toggle('is-trace', !!onFocus);
      e.path.classList.toggle('is-dim', !!focus && !onFocus);
      if (trace && trace.has(e.to) && trace.has(e.from) && !latent && !hide) flows.push(e);
    });
    // El flujo animado muestra la cadena causal; se reconstruye solo si cambia
    const key = flows.map(e => e.from + '>' + e.to).join('|');
    if (key !== G.traceKey) {
      G.traceKey = key;
      G.flowLayer.innerHTML = '';
      if (!reduce()) flows.forEach(e => el('path', { d: e.d, class: 'edge-flow' }, G.flowLayer));
    }
    G.xlinks.forEach(x => {
      const show = !hiddenSet.has(x.a) && !hiddenSet.has(x.b) && t >= sim.byId[x.a].h && t >= sim.byId[x.b].h;
      x.g.style.display = show ? '' : 'none';
      x.g.style.opacity = focus && !(focus.has(x.a) && focus.has(x.b)) ? 0.15 : 1;
    });
  }

  // Mueve la cámara para que el nodo elegido no quede bajo el inspector
  function reveal(id, coveredRight) {
    if (!G.L) return;
    let shift = 0;
    if (id && coveredRight > 0) {
      const visibleRight = wrap.scrollLeft + wrap.clientWidth - coveredRight - 40;
      const nodeRight = G.L.pos[id].x + 200;
      shift = Math.max(0, nodeRight - visibleRight);
    }
    G.pan = shift;
    G.cam.style.transform = `translateX(${-shift}px)`;
  }

  function markAdded(ids) {
    ids.forEach(id => {
      const o = G.nodes[id];
      if (o) { o.g.classList.add('is-added'); setTimeout(() => o.g.classList.remove('is-added'), 2600); }
    });
  }

  function zoom(k) {
    G.z = k === 0 ? 1 : Math.max(0.5, Math.min(2.5, G.z * k));
    applyZoom();
  }

  return { build, update, reveal, markAdded, zoom, pos: id => G.L?.pos[id] };
}
