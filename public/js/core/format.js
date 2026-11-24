// Utilidades de formato compartidas por el cliente y el servidor.
export const HORIZONS = ['Hoy', '30 días', '90 días', '1 año', '3 años', '5 años'];
export const DAYS = [0, 30, 90, 365, 1095, 1825];

export const TYPES = {
  decision: 'Decisión de origen',
  consequence: 'Consecuencia',
  dependency: 'Dependencia crítica',
  opportunity: 'Oportunidad',
  risk: 'Riesgo',
  irreversible: 'Punto irreversible'
};

export const TYPE_COLOR = {
  decision: 'var(--paper)', consequence: 'var(--paper)', dependency: 'var(--paper)',
  opportunity: 'var(--blue)', risk: 'var(--amber)', irreversible: 'var(--red)'
};

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;

// Interpola un arreglo de 6 horizontes en un tiempo continuo t ∈ [0, 5]
export function at(arr, t) {
  const i = Math.max(0, Math.min(arr.length - 1, Math.floor(t)));
  const j = Math.min(arr.length - 1, i + 1);
  return lerp(arr[i], arr[j], clamp(t - i));
}

export function timeLabel(t) {
  if (t <= 0.02) return 'hoy';
  const d = at(DAYS, t);
  if (d < 60) return `${Math.round(d)} días`;
  if (d < 700) return `${Math.round(d / 30.4)} meses`;
  return `${(d / 365).toFixed(1).replace('.', ',').replace(',0', '')} años`;
}

export const fmt = v => (v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace('.', ',').replace(',0', ''));

export function level(v) {
  return v <= 0.01 ? 'Latente' : v < 0.35 ? 'Baja' : v < 0.65 ? 'Media' : 'Alta';
}

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function wrapText(text, max) {
  const out = [];
  let cur = '';
  String(text).split(/\s+/).forEach(w => {
    if ((cur + ' ' + w).trim().length > max && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  });
  if (cur) out.push(cur);
  return out;
}
