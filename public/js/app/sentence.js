// Frase de escenario: los parámetros se eligen dentro de una oración.
const OPTIONS = {
  horizon: [[2, '90 días'], [3, '12 meses'], [4, '3 años'], [5, '5 años']],
  resources: [['bajos', 'pocos recursos'], ['medios', 'recursos suficientes'], ['altos', 'recursos holgados']],
  deps: [['pocas', 'pocas dependencias'], ['algunas', 'algunas dependencias'], ['muchas', 'muchas dependencias']],
  tolerance: [['baja', 'baja'], ['media', 'media'], ['alta', 'alta']]
};
const LABELS = {
  horizon: 'Horizonte de tiempo',
  resources: 'Recursos para cambiar de rumbo',
  deps: 'Dependencias que ya existen',
  tolerance: 'Tolerancia al riesgo'
};

function select(key, value) {
  const opts = OPTIONS[key].map(([v, l]) => `<option value="${v}"${String(v) === String(value) ? ' selected' : ''}>${l}</option>`).join('');
  return `<select class="inline-select" data-param="${key}" aria-label="${LABELS[key]}">${opts}</select>`;
}

export function renderSentence(el, params, onChange) {
  el.innerHTML = `Mira los próximos ${select('horizon', params.horizon)}, con ${select('resources', params.resources)} para cambiar de rumbo, ${select('deps', params.deps)} previas y una tolerancia ${select('tolerance', params.tolerance)} al riesgo.`;
  el.querySelectorAll('select').forEach(s => s.addEventListener('change', () => {
    const key = s.dataset.param;
    onChange(key, key === 'horizon' ? parseInt(s.value, 10) : s.value);
  }));
}
