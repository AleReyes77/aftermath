/* AFTERMATH — campo de futuros de la portada.
   El punto final del titular es la decisión: de él nacen los caminos.
   Algunos crecen, otros se cierran. */
(function () {
  const canvas = document.getElementById('heroField');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dot = document.getElementById('heroDot');
  const countEl = document.getElementById('heroCount');
  const stateEl = document.getElementById('heroState');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CYCLE = 36;

  let W, H, DPR, segs, leaves, t0, seed = 7, scale, narrow, mouse = { x: 0.5, y: 0.5 }, visible = true, raf;
  let lastClose = 0;

  function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

  // Posición del origen: el centro del punto final del titular (o un ancla libre en móvil)
  function origin() {
    if (!narrow && dot) {
      const r = dot.getBoundingClientRect(), c = canvas.getBoundingClientRect();
      return [r.left + r.width / 2 - c.left, r.top + r.height / 2 - c.top];
    }
    return [W * 0.1, H * 0.16];
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    narrow = W < 760;
    scale = Math.max(0.5, Math.min(1.15, W / 1450));
    build();
  }

  // El árbol se construye en coordenadas relativas al origen
  function build() {
    segs = []; leaves = []; lastClose = 0;
    const maxDepth = 6;
    function grow(x, y, ang, depth, tStart) {
      const len = (78 + rand() * 82) * scale * (1 - depth * 0.05);
      const bend = (rand() - 0.5) * 0.5;
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      const cx = x + Math.cos(ang + bend) * len * 0.55, cy = y + Math.sin(ang + bend) * len * 0.55;
      const dur = 0.9 + rand() * 0.8;
      const closes = depth > 1 && rand() < 0.07 + depth * 0.025;
      const s = { x, y, cx, cy, x2, y2, depth, t: tStart, dur, closes, closeAt: null };
      segs.push(s);
      if (closes || depth >= maxDepth) { leaves.push(s); if (!closes) s.leaf = true; return; }
      const n = depth < 1 ? 3 : rand() < 0.45 ? 2 : rand() < 0.8 ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const spread = n === 1 ? (rand() - 0.5) * 0.3 : (i / (n - 1) - 0.5) * (depth === 0 ? 0.8 : 0.95 - depth * 0.07);
        grow(x2, y2, ang + spread, depth + 1, tStart + dur * (0.85 + rand() * 0.3));
      }
    }
    // En escritorio el abanico se abre hacia la derecha, donde no hay texto
    grow(0, 0, narrow ? 0.5 : 0.1, 0, 1.5);
    t0 = performance.now();
  }

  function point(s, k) {
    const u = 1 - k;
    return [u * u * s.x + 2 * u * k * s.cx + k * k * s.x2, u * u * s.y + 2 * u * k * s.cy + k * k * s.y2];
  }

  // Paralaje proporcional a la distancia: el origen queda fijo, los futuros lejanos se mueven más
  function warp(p) {
    const d = Math.min(1, Math.hypot(p[0], p[1]) / 700);
    return [p[0] + (mouse.x - 0.5) * 28 * d, p[1] + (mouse.y - 0.5) * 20 * d];
  }

  function frame(now) {
    const T = reduce ? 40 : (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    const [ox, oy] = origin();
    const fade = reduce ? 1 : Math.min(1, (CYCLE - T) / 2.5);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.globalAlpha = Math.max(0, fade);

    const openLeaves = leaves.filter(l => l.leaf && l.closeAt == null);
    if (!reduce && T > 10 && T - lastClose > 0.9 && openLeaves.length > 4) {
      const l = openLeaves[Math.floor(rand() * openLeaves.length)];
      l.closeAt = T; lastClose = T;
    }
    if (reduce && openLeaves.length > 6) {
      // Estado final estático: un tercio de los futuros cerrados
      openLeaves.filter((_, i) => i % 3 === 0).forEach(l => { l.closeAt = 0; });
    }

    let open = 0, closed = 0;
    for (const s of segs) {
      const k = Math.max(0, Math.min(1, (T - s.t) / s.dur));
      if (k <= 0) continue;
      const ease = 1 - Math.pow(1 - k, 3);
      const cl = s.closeAt != null ? Math.min(1, (T - s.closeAt) / 1.6) : 0;
      let a = 0.55 - s.depth * 0.055;
      if (s.closes) a *= 0.7;
      a *= 1 - cl * 0.7;
      ctx.beginPath();
      const p0 = warp([s.x, s.y]); ctx.moveTo(p0[0], p0[1]);
      for (let i = 1; i <= 16; i++) { const p = warp(point(s, (i / 16) * ease)); ctx.lineTo(p[0], p[1]); }
      if (s.closes) ctx.strokeStyle = `rgba(224,82,82,${a * 0.9})`;
      else if (cl > 0) ctx.strokeStyle = `rgba(${Math.round(234 - 10 * cl)},${Math.round(231 - 149 * cl)},${Math.round(223 - 141 * cl)},${a})`;
      else ctx.strokeStyle = `rgba(234,231,223,${a})`;
      ctx.lineWidth = s.depth === 0 ? 1.4 : 1;
      ctx.stroke();

      const end = warp([s.x2, s.y2]);
      if (k >= 1 && (s.closes || s.closeAt != null)) {
        const ang = Math.atan2(s.y2 - s.cy, s.x2 - s.cx) + Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(end[0] - Math.cos(ang) * 5, end[1] - Math.sin(ang) * 5);
        ctx.lineTo(end[0] + Math.cos(ang) * 5, end[1] + Math.sin(ang) * 5);
        ctx.strokeStyle = `rgba(224,82,82,${s.closes ? 0.85 : cl})`; ctx.lineWidth = 1.4; ctx.stroke();
        closed++;
      } else if (k >= 1 && s.leaf) {
        open++;
        ctx.beginPath(); ctx.arc(end[0], end[1], 1.8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(234,231,223,.85)'; ctx.fill();
      }
      if (!reduce && k >= 1 && !s.closes && s.closeAt == null && s.depth < 4) {
        const q = warp(point(s, (T * 0.35 + s.depth * 0.13 + s.t) % 1));
        ctx.beginPath(); ctx.arc(q[0], q[1], 1.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(229,161,74,.8)'; ctx.fill();
      }
    }
    // Pulso alrededor del punto: la decisión está ocurriendo ahora
    const pulse = reduce ? 0 : (Math.sin(T * 2) + 1) / 2;
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(0, 0, 13 + pulse * 9, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(229,161,74,${0.32 - pulse * 0.2})`; ctx.lineWidth = 1; ctx.stroke();
    if (narrow) { ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#E5A14A'; ctx.fill(); }
    ctx.restore();

    if (countEl) {
      countEl.textContent = `${open + closed} futuros trazados`;
      stateEl.textContent = closed > 0 && T > 10 ? `${closed} ya no son alcanzables` : 'futuros en expansión';
    }

    if (!reduce && T > CYCLE) { seed = (seed % 97) + 3; build(); }
    if (!reduce && visible) raf = requestAnimationFrame(frame);
  }

  window.addEventListener('resize', () => { resize(); if (reduce) frame(performance.now()); });
  window.addEventListener('pointermove', e => { mouse.x = e.clientX / window.innerWidth; mouse.y = e.clientY / window.innerHeight; }, { passive: true });
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !reduce) { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
  }).observe(canvas);

  const start = () => { resize(); if (reduce) frame(performance.now()); };
  // Esperar a la tipografía para medir bien la posición del punto
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else start();
})();
