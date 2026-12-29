# Aftermath

Simulador de consecuencias de decisiones. No intenta adivinar el futuro: descompone una decisión en su estructura causal y mide lo que casi ninguna herramienta muestra, **cuánta libertad futura cuesta comprometerse con un camino**.

Para cada decisión, Aftermath construye:

- **Mapa de consecuencias**: efectos directos, de segundo y tercer orden, ubicados en el tiempo (hoy, 30 días, 90 días, 1 año, 3 años, 5 años), con dependencias, riesgos, oportunidades y puntos irreversibles.
- **Costo de revertir y punto de no retorno**: cuánto costaría deshacer la decisión en cada momento y cuándo ese costo supera lo que la persona puede absorber.
- **Futuros al alcance**: las decisiones que todavía podría tomar después, y cuándo se encarecen o se cierran.
- **Escenarios**: cinco futuros desde el mismo punto (todo sale bien, tres choques externos y una corrección deliberada), comparables en riesgo, costo, reversibilidad, dependencias y opciones.
- **Supuestos**: en qué se apoya la decisión, qué tan frágil es cada supuesto y qué pasa si falla.
- **Válvulas de escape**: acciones concretas para conservar opciones sin renunciar a la decisión.

Todo se explora con un control de tiempo compartido. Los parámetros (horizonte, recursos, dependencias previas y tolerancia al riesgo) se ajustan en vivo sin volver a generar la simulación.

## Requisitos

- Node.js 22 o superior.
- Una clave de la API de Anthropic para el motor de IA (opcional, ver abajo).

## Instalación

```
npm install
cp .env.example .env
```

Edita `.env` y agrega tu clave en `ANTHROPIC_API_KEY`.

## Uso

```
npm start
```

Abre http://localhost:5180. La portada está en `/` y el espacio de trabajo en `/app`.

- Escribe una decisión, ajusta la frase de escenario y pulsa **Simular decisión**.
- En el mapa, selecciona un punto para ver por qué ocurre, qué lo provoca y qué desencadena. Con IA activa puedes **explorar consecuencias más profundas** a partir de cualquier punto.
- Las simulaciones se guardan en la biblioteca y se pueden compartir con su enlace o exportar en JSON.

### Sin servidor (Go Live)

Con **Go Live** en VS Code el simulador también funciona: `.vscode/settings.json` sirve la carpeta `public/` en http://127.0.0.1:5520. Sin el servidor de Node no hay `/api`, así que el navegador usa los modelos estructurales locales y guarda las simulaciones en su propio almacenamiento (`localStorage`), separadas de las de `data/simulations.json`. El motor de IA necesita el servidor (`npm start` o F5 «Abrir en el navegador»).

### Con y sin motor de IA

- **Con clave**: el motor de IA genera la estructura completa de cualquier decisión, adaptada al contexto y las restricciones que describas. Tarda alrededor de un minuto; el avance se muestra en vivo.
- **Sin clave**: Aftermath usa modelos estructurales locales (dependencia de un proveedor, compromiso financiero, eliminación de un control y un modelo general). Funcionan sin conexión, pero son menos específicos. Cada simulación indica qué motor la produjo.

Variables opcionales en `.env`: `AFTERMATH_MODEL`, `AFTERMATH_EFFORT` (`low`, `medium`, `high`, `xhigh`, `max`), `PORT` y `HOST`.

### Abrirlo fuera de tu equipo

Aftermath solo responde en tu propio equipo. Para publicarlo define en `.env`:

- `HOST=0.0.0.0` y `PUBLIC_URL`: la dirección desde la que se abrirá. Cualquier otra se rechaza.
- `AFTERMATH_PASSWORD`: el navegador la pedirá al entrar. Sin ella no arranca, porque cualquiera gastaría tu clave de IA.
- `TRUST_PROXY=1`: solo si delante hay un proxy tuyo que anota la dirección del visitante.

Pon siempre HTTPS delante: la contraseña viaja en cada petición.

## Pruebas

```
npm test
```

Cubren la normalización de la salida de la IA (ids repetidos, efectos antes de sus causas, vínculos rotos), el motor de cálculo, los modelos locales, la API y la ruta completa de IA con un cliente simulado.

## Estructura

```
server/
  index.js      servidor HTTP: archivos estáticos y API
  ai.js         motor de IA con salida estructurada y avance en flujo
  prompts.js    instrucciones y esquemas JSON del motor
  store.js      almacenamiento de simulaciones en data/simulations.json
public/
  index.html    portada
  app.html      espacio de trabajo
  js/core/      estructura, motor de cálculo, modelos locales y formato (compartidos con el servidor)
  js/viz/       mapa, futuros, curva de reversión, escenarios y control de tiempo
  js/app/       espacio de trabajo, cliente de la API y modo sin servidor (local.js)
  js/landing/   portada y campo animado
test/           pruebas con node:test
```

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/status` | Indica si el motor de IA está activo |
| GET | `/api/simulations` | Lista las simulaciones guardadas |
| POST | `/api/simulations` | Crea una simulación; responde en flujo (Server-Sent Events) con el avance y el resultado |
| GET | `/api/simulations/:id` | Devuelve una simulación |
| PATCH | `/api/simulations/:id` | Guarda los parámetros |
| DELETE | `/api/simulations/:id` | Elimina una simulación |
| POST | `/api/simulations/:id/expand` | Agrega consecuencias más profundas a partir de un punto (requiere IA) |

## Alcance

Aftermath modela estructuras, no predice resultados. Las cifras son relativas y sirven para comparar caminos y detectar a tiempo dónde una decisión empieza a cerrar opciones.

## Licencia

Todos los derechos reservados. El código se publica para verse, no para copiarse: lee [LICENSE](LICENSE). Para reportar un fallo de
seguridad, lee [SECURITY.md](SECURITY.md).
