// Portada: compositor de decisión y ejemplo vivo de futuros al alcance.
import { renderSentence } from '../app/sentence.js';
import { DEFAULT_PARAMS, compute } from '../core/engine.js';
import { MODELS } from '../core/models.js';
import { fromModel } from '../core/structure.js';
import { createField } from '../viz/futures.js';
import { timeLabel, fmt } from '../core/format.js';

const $ = s => document.querySelector(s);
const params = { ...DEFAULT_PARAMS };

/* Compositor: la simulación se ejecuta en el espacio de trabajo */
const input = $('#decisionInput');
const autosize = () => { input.style.height = 'auto'; input.style.height = input.scrollHeight + 'px'; };
input.addEventListener('input', () => { autosize(); $('#decisionError').textContent = ''; });
input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#decisionForm').requestSubmit(); } });
renderSentence($('#sentence'), params, (k, v) => { params[k] = v; });
$('#decisionForm').addEventListener('submit', e => {
  e.preventDefault();
  const decision = input.value.trim();
  if (decision.length < 8) {
    $('#decisionError').textContent = 'Describe la decisión con al menos una frase, por ejemplo: ¿Qué pasa si cambio de trabajo este año?';
    input.focus();
    return;
  }
  sessionStorage.setItem('aftermath:draft', JSON.stringify({ decision, params, run: true }));
  location.href = 'app.html';
});

/* Ejemplo: el modelo local de dependencia de un proveedor */
const model = MODELS.list.find(m => m.id === 'vendor');
const structure = fromModel(model, model.example);
const sim = compute(structure, params);
const field = createField({ svg: $('#exField') });
const state = { t: 0 };
const range = $('#exTime');

function paint() {
  const c = field.update({ sim, state });
  const when = state.t <= 0.02 ? 'Hoy' : `A <em>${timeLabel(state.t)}</em>`;
  $('#exSentence').innerHTML = `${when}, <em>${c.open + c.costly} de ${sim.options.length}</em> futuros siguen al alcance. ${c.lost ? `<span class="lost">${c.lost} ya se ${c.lost === 1 ? 'cerró' : 'cerraron'}.</span>` : ''}`;
  const crossed = sim.noReturnT != null && state.t >= sim.noReturnT;
  $('#exNote').textContent = `Revertir la decisión costaría ${fmt(sim.costAt(state.t))} ${sim.unit}.` + (crossed ? ' Ya pasó el punto de no retorno.' : '');
  $('#exBadge').hidden = !crossed;
  range.style.setProperty('--p', (state.t / 5) * 100 + '%');
  range.setAttribute('aria-valuetext', timeLabel(state.t));
}
function build() { field.build({ sim, state }); paint(); }
range.addEventListener('input', () => { state.t = parseFloat(range.value); paint(); });

// Al entrar en vista, el tiempo avanza solo una vez para mostrar el efecto
let played = false;
new IntersectionObserver(([e]) => {
  if (!e.isIntersecting || played || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  played = true;
  const start = performance.now();
  const step = now => {
    const k = Math.min(1, (now - start) / 6000);
    state.t = 3.6 * (1 - Math.pow(1 - k, 2));
    range.value = state.t;
    paint();
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}, { threshold: 0.45 }).observe($('#futuros'));

let rt;
window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 150); });
build();
autosize();

/* Navegación activa */
const links = [...document.querySelectorAll('.nav nav a[href^="#"]')];
const io = new IntersectionObserver(entries => entries.forEach(en => {
  if (en.isIntersecting) links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + en.target.id));
}), { rootMargin: '-45% 0px -50% 0px' });
['decision', 'futuros', 'sistema'].forEach(id => io.observe(document.getElementById(id)));
