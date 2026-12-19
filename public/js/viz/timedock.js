// Control de tiempo compartido por todas las vistas.
import { HORIZONS, timeLabel } from '../core/format.js';

export function createTimeDock(root, { onChange }) {
  root.innerHTML = `
    <button type="button" class="timedock__play" aria-label="Reproducir el paso del tiempo">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>
    </button>
    <div class="timedock__rail">
      <input type="range" class="time-range" min="0" max="5" step="0.01" value="0" aria-label="Momento en el tiempo">
      <span class="timedock__ret" hidden><span>no retorno</span></span>
      <ol class="timedock__ticks" aria-hidden="true"></ol>
    </div>
    <output class="timedock__now">hoy</output>`;
  const range = root.querySelector('input');
  const play = root.querySelector('.timedock__play');
  const icon = play.querySelector('path');
  const ticks = root.querySelector('.timedock__ticks');
  const ret = root.querySelector('.timedock__ret');
  const now = root.querySelector('.timedock__now');
  let max = 5, t = 0, playing = false, raf;

  function paint() {
    range.value = t;
    range.style.setProperty('--p', (t / max) * 100 + '%');
    range.setAttribute('aria-valuetext', timeLabel(t));
    now.textContent = timeLabel(t);
    ticks.querySelectorAll('li').forEach((li, i) => li.classList.toggle('is-past', i <= t + 0.001));
  }
  function set(v, silent) {
    t = Math.max(0, Math.min(max, v));
    paint();
    if (!silent) onChange(t);
  }
  function stop() {
    playing = false; cancelAnimationFrame(raf);
    icon.setAttribute('d', 'M4 2.5v11l9-5.5z');
    play.setAttribute('aria-label', 'Reproducir el paso del tiempo');
  }
  function start() {
    playing = true;
    icon.setAttribute('d', 'M4 2.5h3v11H4zM9 2.5h3v11H9z');
    play.setAttribute('aria-label', 'Pausar');
    const from = t >= max - 0.01 ? 0 : t, begin = performance.now(), dur = 2200 * (max - from);
    const step = n => {
      const k = Math.min(1, (n - begin) / Math.max(1, dur));
      set(from + (max - from) * k);
      if (k < 1 && playing) raf = requestAnimationFrame(step); else stop();
    };
    raf = requestAnimationFrame(step);
  }

  range.addEventListener('input', () => { stop(); set(parseFloat(range.value)); });
  play.addEventListener('click', () => (playing ? stop() : start()));

  return {
    get t() { return t; },
    set,
    play: () => { if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) start(); else set(max); },
    stop,
    setMax(m) {
      max = m;
      range.max = m;
      ticks.innerHTML = HORIZONS.slice(0, m + 1).map((l, i) => `<li style="left:${(i / m) * 100}%">${l}</li>`).join('');
      if (t > m) t = m;
      paint();
    },
    setNoReturn(v) {
      ret.hidden = v == null || v > max;
      if (v != null) ret.style.left = (v / max) * 100 + '%';
    }
  };
}
