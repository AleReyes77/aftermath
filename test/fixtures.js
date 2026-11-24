// Respuesta de ejemplo con la forma que devuelve el motor de IA.
export const AI_OUTPUT = {
  title: 'Mudarse a otra ciudad por un trabajo',
  summary: 'Ganas un salario mayor y experiencia nueva de inmediato. A cambio, tu red de apoyo y tu flexibilidad para volver se reducen con cada año.',
  unit: 'meses de ingreso',
  reversal_cost: [0.5, 1.5, 2, 4, 7, 9],
  reversal_capacity: 3,
  nodes: [
    { id: 'n1', horizon: 0, parents: ['o'], type: 'opportunity', label: 'Salario más alto', detail: 'El nuevo puesto paga 30% más.', intensity: [0.9, 0.9, 0.8, 0.7, 0.6, 0.5], valve: '' },
    { id: 'n2', horizon: 1, parents: ['o'], type: 'dependency', label: 'Contrato de renta anual', detail: 'Firmas una renta de 12 meses.', intensity: [0, 0.7, 0.7, 0.6, 0, 0], valve: 'Negocia una cláusula de salida anticipada.' },
    { id: 'n3', horizon: 1, parents: ['o'], type: 'consequence', label: 'Red de apoyo lejana', detail: 'Tu familia y amigos quedan a 800 km.', intensity: [0, 0.5, 0.6, 0.7, 0.7, 0.7], valve: '' },
    { id: 'n4', horizon: 2, parents: ['n3'], type: 'risk', label: 'Aislamiento social', detail: 'Construir amistades nuevas toma tiempo.', intensity: [0, 0, 0.5, 0.6, 0.4, 0.3], valve: '' },
    { id: 'n5', horizon: 3, parents: ['n1', 'n2'], type: 'irreversible', label: 'Compra de vivienda', detail: 'Con el ingreso nuevo compras casa.', intensity: [0, 0, 0, 0.8, 0.9, 1], valve: '' },
    // Errores típicos que el normalizador debe corregir:
    { id: 'n6', horizon: 1, parents: ['n5'], type: 'risk', label: 'Hipoteca sin margen', detail: 'Aparece antes que su causa.', intensity: [0.4, 0.4, 0.4, 0.4, 0.4, 0.4], valve: '' },
    { id: 'n1', horizon: 4, parents: ['zz'], type: 'decision', label: 'Id repetido y tipo inválido', detail: '', intensity: [1, 1], valve: '' },
    { id: 'n8', horizon: 4, parents: ['n5'], type: 'consequence', label: 'Trayectoria anclada a la ciudad', detail: 'Tu carrera se construye ahí.', intensity: [0, 0, 0, 0, 0.7, 0.8], valve: '' }
  ],
  links: [{ from: 'n4', to: 'n5', relation: 'presiona' }, { from: 'n4', to: 'no-existe', relation: 'x' }],
  options: [
    { group: 'Carrera', label: 'Volver a tu ciudad', becomes_costly_at: 3, closes_at: 4, preserved_by_valve: true, why: 'La casa te ancla.' },
    { group: 'Carrera', label: 'Trabajo remoto', becomes_costly_at: null, closes_at: null, preserved_by_valve: false, why: '' },
    { group: 'Vida', label: 'Mudarse otra vez', becomes_costly_at: 4, closes_at: 2, preserved_by_valve: false, why: 'Orden invertido a propósito.' }
  ],
  valves: [{ action: 'Renta mes a mes el primer año.', when: 1, effect: 'Mantiene la salida abierta.' }],
  scenarios: [
    { key: 'A', name: 'Todo sale bien', description: '', shock_at: null, risk_multiplier: 0.8, extra_cost: [0, 0, 0, 0, 0, 0], options_delta: 0 },
    { key: 'B', name: 'Recorte en la empresa', description: '', shock_at: 3, risk_multiplier: 1.4, extra_cost: [0, 0, 0, 2, 3, 3], options_delta: 2 },
    { key: 'E', name: 'Volver al año', description: '', shock_at: 3, risk_multiplier: 0.6, extra_cost: [0, 0, 0, 1, -1, -2], options_delta: -2 }
  ],
  assumptions: [{ text: 'El puesto será estable.', fragility: 'alta', if_fails: 'Escenario B.' }, { text: '', fragility: 'rara', if_fails: '' }]
};
