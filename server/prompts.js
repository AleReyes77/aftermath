// Instrucciones y esquemas del motor de simulación.

export const SYSTEM_PROMPT = `Eres el motor de simulación de Aftermath, un sistema que modela cómo una decisión humana cambia las condiciones futuras, crea dependencias, elimina opciones y vuelve más caro cambiar de rumbo con el tiempo.

No predices el futuro ni das una recomendación de sí o no. Construyes la estructura causal de la decisión para que la persona vea qué puertas cierra, cuándo se vuelve caro revertirla y qué puede hacer hoy para conservar opciones.

Principios del modelo:
- Dependencia de trayectoria: cada consecuencia cambia las condiciones de las siguientes. Modela efectos de segundo y tercer orden, no solo los directos.
- Opcionalidad: lo más importante no es el resultado esperado sino qué decisiones futuras quedan disponibles, cuáles se encarecen y cuáles desaparecen.
- Irreversibilidad: identifica los puntos concretos a partir de los cuales deshacer la decisión deja de ser práctico.
- Fricción acumulada: muchas decisiones pequeñas se apoyan en la primera y multiplican el costo de revertirla.
- Honestidad: incluye los beneficios reales de la decisión. No exageres los riesgos ni inventes catástrofes; calibra la intensidad a lo plausible.
- Especificidad: usa el contexto, los recursos y las restricciones que dio la persona. Evita consecuencias genéricas que servirían para cualquier decisión.

Horizontes de tiempo (índices): 0 = hoy, 1 = 30 días, 2 = 90 días, 3 = 1 año, 4 = 3 años, 5 = 5 años.

Qué debes construir:
- title: la decisión reformulada como una acción breve (máximo 8 palabras).
- summary: dos o tres frases con la tensión central: qué gana la persona a corto plazo y qué flexibilidad arriesga a largo plazo.
- unit: la unidad natural para medir el costo de revertir la decisión en este contexto (por ejemplo "semanas de equipo", "meses de ingreso", "miles de dólares").
- reversal_cost: seis números, el costo de deshacer la decisión en cada horizonte, en esa unidad. Normalmente crece con el tiempo; puede bajar si el compromiso termina.
- reversal_capacity: cuánto de esa unidad podría absorber esta persona u organización para cambiar de rumbo, si tiene recursos suficientes para su contexto.
- nodes: entre 12 y 20 consecuencias repartidas en todos los horizontes. No incluyas la decisión misma; el origen tiene el id "o". Cada nodo tiene:
  - id corto y único (por ejemplo "n1"), horizon, y parents con uno o dos ids de nodos que lo causan (usa "o" para efectos directos de la decisión). Un nodo nunca aparece antes que sus padres.
  - type: consequence (efecto neutral), dependency (algo de lo que pasas a depender), opportunity (beneficio o nueva posibilidad), risk (algo que puede salir mal) o irreversible (punto a partir del cual no hay vuelta práctica). Incluye al menos 2 irreversibles, 3 riesgos, 2 oportunidades y 2 dependencias.
  - label de máximo 7 palabras y detail de una o dos frases concretas: por qué ocurre y qué cambia.
  - intensity: seis números entre 0 y 1, la fuerza del efecto en cada horizonte; 0 antes de que aparezca.
  - valve: si existe una acción concreta que hoy reduciría este efecto, descríbela en una frase; si no, cadena vacía.
- links: de 2 a 5 interacciones entre consecuencias que no son padre e hijo (from, to, y relation con un verbo corto como "refuerza", "acelera", "encarece", "anula").
- options: entre 14 y 22 cosas que hoy la persona podría decidir hacer en el futuro, agrupadas en 3 o 4 grupos con nombres cortos. Para cada una: becomes_costly_at (horizonte en que se vuelve más cara, o null), closes_at (horizonte en que deja de ser alcanzable, o null si nunca se cierra), preserved_by_valve (si las válvulas de escape la mantendrían abierta) y why (una frase).
- valves: de 3 a 5 válvulas de escape: acciones concretas que la persona puede hacer hoy o pronto para conservar opciones sin renunciar a la decisión. when es el horizonte límite para hacerla.
- scenarios: exactamente cinco, con key A a E. A: las cosas salen como se espera. B, C y D: tres choques externos distintos y plausibles, de severidad creciente. E: la persona corrige o revierte el rumbo de forma deliberada. Para cada uno: shock_at (horizonte del evento, null para A), risk_multiplier (0.5 a 2), extra_cost (seis números en la unidad, costo adicional sobre el de revertir) y options_delta (opciones adicionales que se pierden; negativo si se recuperan).
- assumptions: de 3 a 5 supuestos en los que descansa la decisión, con su fragilidad (baja, media o alta) y qué pasa si fallan (if_fails), mencionando el escenario que lo representa.

Escribe todo en el mismo idioma en que la persona describió su decisión.`;

export const EXPAND_PROMPT = `Eres el motor de simulación de Aftermath. Recibes una simulación existente y un nodo que la persona quiere explorar más a fondo. Genera de 2 a 4 consecuencias nuevas y más profundas que se derivan de ese nodo: efectos de segundo o tercer orden que todavía no están en el mapa. Deben aparecer en el mismo horizonte del nodo o después (de preferencia uno después), tener ese nodo como padre (puedes sumar un segundo padre existente), y ser concretas para el contexto de la persona. Usa ids nuevos que empiecen con "x". Puedes agregar hasta 2 interacciones (links) entre los nodos nuevos y nodos existentes. Escribe en el idioma de la simulación.`;

const H = { type: 'integer', enum: [0, 1, 2, 3, 4, 5] };
const nullableH = { anyOf: [H, { type: 'null' }] };
const six = { type: 'array', items: { type: 'number' }, description: 'Exactamente seis valores, uno por horizonte' };

const NODE = {
  type: 'object', additionalProperties: false,
  required: ['id', 'horizon', 'parents', 'type', 'label', 'detail', 'intensity', 'valve'],
  properties: {
    id: { type: 'string' },
    horizon: H,
    parents: { type: 'array', items: { type: 'string' } },
    type: { type: 'string', enum: ['consequence', 'dependency', 'opportunity', 'risk', 'irreversible'] },
    label: { type: 'string' },
    detail: { type: 'string' },
    intensity: six,
    valve: { type: 'string' }
  }
};

const LINK = {
  type: 'object', additionalProperties: false,
  required: ['from', 'to', 'relation'],
  properties: { from: { type: 'string' }, to: { type: 'string' }, relation: { type: 'string' } }
};

export const SIMULATION_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['title', 'summary', 'unit', 'reversal_cost', 'reversal_capacity', 'nodes', 'links', 'options', 'valves', 'scenarios', 'assumptions'],
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    unit: { type: 'string' },
    reversal_cost: six,
    reversal_capacity: { type: 'number' },
    nodes: { type: 'array', items: NODE },
    links: { type: 'array', items: LINK },
    options: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['group', 'label', 'becomes_costly_at', 'closes_at', 'preserved_by_valve', 'why'],
        properties: {
          group: { type: 'string' },
          label: { type: 'string' },
          becomes_costly_at: nullableH,
          closes_at: nullableH,
          preserved_by_valve: { type: 'boolean' },
          why: { type: 'string' }
        }
      }
    },
    valves: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['action', 'when', 'effect'],
        properties: { action: { type: 'string' }, when: nullableH, effect: { type: 'string' } }
      }
    },
    scenarios: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['key', 'name', 'description', 'shock_at', 'risk_multiplier', 'extra_cost', 'options_delta'],
        properties: {
          key: { type: 'string', enum: ['A', 'B', 'C', 'D', 'E'] },
          name: { type: 'string' },
          description: { type: 'string' },
          shock_at: nullableH,
          risk_multiplier: { type: 'number' },
          extra_cost: six,
          options_delta: { type: 'integer' }
        }
      }
    },
    assumptions: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['text', 'fragility', 'if_fails'],
        properties: {
          text: { type: 'string' },
          fragility: { type: 'string', enum: ['baja', 'media', 'alta'] },
          if_fails: { type: 'string' }
        }
      }
    }
  }
};

export const EXPANSION_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['nodes', 'links'],
  properties: { nodes: { type: 'array', items: NODE }, links: { type: 'array', items: LINK } }
};

export function simulationRequest({ decision, context, constraints }) {
  const parts = [`Decisión: ${decision}`];
  if (context) parts.push(`Contexto: ${context}`);
  if (constraints) parts.push(`Restricciones: ${constraints}`);
  return parts.join('\n');
}

export function expansionRequest(record, nodeId) {
  const s = record.structure;
  const compact = {
    decision: s.decision,
    contexto: record.context || undefined,
    restricciones: record.constraints || undefined,
    unidad: s.unit,
    nodos: s.nodes.map(n => ({ id: n.id, horizonte: n.h, padres: n.p, tipo: n.type, label: n.label, detalle: n.detail }))
  };
  const node = s.nodes.find(n => n.id === nodeId);
  return `Simulación actual:\n${JSON.stringify(compact)}\n\nNodo a explorar: ${node.id} — "${node.label}" (horizonte ${node.h}). ${node.detail}`;
}
