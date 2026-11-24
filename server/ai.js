// Motor de IA: descompone una decisión en su estructura causal usando la API de Anthropic.
import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM_PROMPT, EXPAND_PROMPT, SIMULATION_SCHEMA, EXPANSION_SCHEMA, simulationRequest, expansionRequest } from './prompts.js';

const MODEL = process.env.AFTERMATH_MODEL || 'claude-opus-5-5';
const EFFORT = process.env.AFTERMATH_EFFORT || 'high';

export class EngineError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

let client = null;
function getClient() {
  if (!client) client = new Anthropic();
  return client;
}

// Permite sustituir el cliente en las pruebas automáticas
export function useClient(c) { client = c; }

export function aiStatus() {
  const enabled = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) && process.env.AFTERMATH_AI !== 'off';
  return { ai: enabled, model: enabled ? MODEL : null };
}

// Cuenta lo que ya se ha escrito para informar el avance real de la generación
function progressOf(text) {
  const count = re => (text.match(re) || []).length;
  return {
    consequences: count(/"horizon"/g),
    options: count(/"closes_at"/g),
    scenarios: count(/"shock_at"/g),
    assumptions: count(/"if_fails"/g)
  };
}

async function generate({ system, user, schema, maxTokens, signal, onProgress }) {
  let stream;
  try {
    stream = getClient().beta.messages.stream({
      model: MODEL,
      max_tokens: maxTokens,
      // Si el modelo declina por una política de seguridad, la API reintenta con un modelo de respaldo
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: EFFORT, format: { type: 'json_schema', schema } },
      system,
      messages: [{ role: 'user', content: user }]
    }, { signal });

    onProgress?.({ stage: 'thinking' });
    let text = '';
    let last = 0;
    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        if (!text) onProgress?.({ stage: 'writing' });
        text += event.delta.text;
        const now = Date.now();
        if (now - last > 250) { last = now; onProgress?.({ stage: 'writing', ...progressOf(text) }); }
      }
    }
    const message = await stream.finalMessage();
    if (message.stop_reason === 'refusal') {
      throw new EngineError('El motor no pudo analizar esta decisión. Reformúlala con más contexto e inténtalo de nuevo.', 422);
    }
    if (message.stop_reason === 'max_tokens') {
      throw new EngineError('La simulación quedó incompleta por su tamaño. Inténtalo de nuevo o acota la decisión.', 502);
    }
    // Si hubo un relevo de modelo, solo cuenta el texto posterior al último relevo
    let start = 0;
    message.content.forEach((b, i) => { if (b.type === 'fallback') start = i + 1; });
    const out = message.content.slice(start).filter(b => b.type === 'text').map(b => b.text).join('');
    try {
      return JSON.parse(out);
    } catch {
      throw new EngineError('El motor devolvió una respuesta que no se pudo leer. Inténtalo de nuevo.', 502);
    }
  } catch (err) {
    if (err instanceof EngineError) throw err;
    if (err instanceof Anthropic.APIUserAbortError) throw new EngineError('Simulación cancelada.', 499);
    if (err instanceof Anthropic.AuthenticationError) throw new EngineError('La clave de la API no es válida. Revisa ANTHROPIC_API_KEY en el archivo .env.', 401);
    if (err instanceof Anthropic.PermissionDeniedError) throw new EngineError('La clave de la API no tiene permiso para usar este modelo.', 403);
    if (err instanceof Anthropic.RateLimitError) throw new EngineError('Se alcanzó el límite de uso de la API. Espera un minuto e inténtalo de nuevo.', 429);
    if (err instanceof Anthropic.BadRequestError) throw new EngineError(`La API rechazó la solicitud: ${err.message}`, 400);
    if (err instanceof Anthropic.APIConnectionError) throw new EngineError('No se pudo conectar con la API. Revisa tu conexión a internet.', 503);
    if (err instanceof Anthropic.APIError) throw new EngineError(`Error de la API (${err.status}). Inténtalo de nuevo en unos momentos.`, 502);
    throw err;
  }
}

export function simulateWithAI(input, { signal, onProgress } = {}) {
  return generate({
    system: SYSTEM_PROMPT,
    user: simulationRequest(input),
    schema: SIMULATION_SCHEMA,
    maxTokens: 64000,
    signal, onProgress
  });
}

export function expandWithAI(record, nodeId, { signal, onProgress } = {}) {
  return generate({
    system: EXPAND_PROMPT,
    user: expansionRequest(record, nodeId),
    schema: EXPANSION_SCHEMA,
    maxTokens: 16000,
    signal, onProgress
  });
}
