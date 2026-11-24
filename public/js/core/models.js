/* AFTERMATH — modelos estructurales.
 Cada modelo describe cómo un tipo de decisión se propaga en el tiempo.
 Horizontes: 0 Hoy · 1 30 días · 2 90 días · 3 1 año · 4 3 años · 5 5 años */
// Modelos estructurales locales: se usan cuando el motor de IA no está disponible.
const HORIZONS = ['Hoy', '30 días', '90 días', '1 año', '3 años', '5 años'];

// Tipos de nodo y su significado
const TYPES = {
  decision: { name: 'Decisión de origen' },
  consequence: { name: 'Consecuencia' },
  dependency: { name: 'Dependencia crítica' },
  opportunity: { name: 'Oportunidad' },
  risk: { name: 'Riesgo' },
  irreversible: { name: 'Punto irreversible' }
};

const vendor = {
  id: 'vendor',
  name: 'Dependencia de un proveedor',
  match: /proveedor|plataforma|nube|cloud|aws|azure|google|api|vendor|saas|stripe|openai|tecnol/i,
  example: '¿Qué sucede si mi empresa construye todo su producto sobre un único proveedor tecnológico?',
  unit: 'semanas de equipo',
  nodes: [
    { id: 'o', h: 0, type: 'decision', label: 'Construir todo sobre un único proveedor', detail: 'La decisión inicial: concentrar infraestructura, datos y funciones clave en una sola plataforma.', curve: [1, 1, 1, 1, 1, 1] },
    { id: 'a1', h: 0, p: ['o'], type: 'opportunity', label: 'Lanzamiento más rápido', detail: 'Los servicios administrados eliminan semanas de trabajo de infraestructura. El beneficio es real y se nota de inmediato.', curve: [0.9, 0.85, 0.6, 0.35, 0.2, 0.1] },
    { id: 'a2', h: 1, p: ['o'], type: 'dependency', label: 'Datos en formato propietario', detail: 'Los datos viven en servicios cuyo formato y exportación controla el proveedor. Cada mes de operación agrega volumen difícil de mover.', curve: [0, 0.3, 0.5, 0.7, 0.85, 0.95], valve: 'Exportar los datos cada semana a un formato abierto mantiene una copia portable.' },
    { id: 'a3', h: 1, p: ['o'], type: 'consequence', label: 'Equipo especializado en su ecosistema', detail: 'El equipo aprende herramientas, certificaciones y atajos propios del proveedor. Es eficiente, pero ese conocimiento no se transfiere.', curve: [0, 0.4, 0.6, 0.7, 0.75, 0.8] },
    { id: 'a4', h: 1, p: ['o'], type: 'opportunity', label: 'Costos iniciales bajos', detail: 'Créditos de inicio y precios de entrada reducen el gasto del primer año.', curve: [0.6, 0.8, 0.7, 0.4, 0.15, 0.05] },
    { id: 'a5', h: 2, p: ['a2', 'a3'], type: 'dependency', label: 'Integraciones escritas con su SDK', detail: 'La lógica del producto llama directamente a las librerías del proveedor. Cambiar de proveedor implica reescribir cada punto de contacto.', curve: [0, 0, 0.5, 0.75, 0.9, 0.95], valve: 'Una capa de abstracción propia en la primera semana reduce el costo de migración hasta en un 60%.' },
    { id: 'a6', h: 2, p: ['a4'], type: 'risk', label: 'Precio sujeto a cambios unilaterales', detail: 'La estructura de precios puede cambiar sin negociación. Mientras exista alternativa, el riesgo es moderado.', curve: [0, 0, 0.3, 0.5, 0.7, 0.75] },
    { id: 'a7', h: 3, p: ['a5'], type: 'irreversible', label: 'Arquitectura acoplada a sus servicios', detail: 'A partir de aquí, el producto no puede funcionar sin servicios específicos del proveedor. Revertirlo exige un proyecto de reescritura.', curve: [0, 0, 0, 0.7, 0.9, 1] },
    { id: 'a8', h: 3, p: ['a6', 'a7'], type: 'risk', label: 'Negociar sin alternativa real', detail: 'Cuando migrar cuesta más que aceptar un aumento, el proveedor lo sabe. Tu poder de negociación desaparece.', curve: [0, 0, 0, 0.6, 0.85, 0.9] },
    { id: 'a9', h: 3, p: ['a3'], type: 'consequence', label: 'Contratación limitada al ecosistema', detail: 'Las nuevas contrataciones se filtran por experiencia en el proveedor. El grupo de candidatos se reduce.', curve: [0, 0, 0, 0.5, 0.6, 0.65] },
    { id: 'a10', h: 3, p: ['a5'], type: 'opportunity', label: 'Funciones avanzadas del proveedor', detail: 'Servicios de alto nivel permiten lanzar funciones complejas sin construirlas. Cada una profundiza la dependencia.', curve: [0, 0, 0, 0.7, 0.6, 0.4] },
    { id: 'a11', h: 4, p: ['a7', 'a8'], type: 'irreversible', label: 'Migrar cuesta más que el propio producto', detail: 'El costo estimado de salida supera los recursos disponibles. Cambiar de dirección deja de ser una opción práctica.', curve: [0, 0, 0, 0, 0.85, 1] },
    { id: 'a12', h: 4, p: ['a10'], type: 'risk', label: 'Retiro de una función esencial', detail: 'El proveedor depreca un servicio del que depende tu producto. No hay plazo que puedas negociar.', curve: [0, 0, 0, 0, 0.6, 0.7] },
    { id: 'a13', h: 4, p: ['a10', 'a9'], type: 'consequence', label: 'Hoja de ruta dictada por el proveedor', detail: 'Lo que tu producto puede hacer depende de lo que el proveedor decida ofrecer.', curve: [0, 0, 0, 0, 0.7, 0.8] },
    { id: 'a14', h: 5, p: ['a11', 'a12'], type: 'risk', label: 'Fin del servicio', detail: 'El escenario de menor probabilidad y mayor impacto: el servicio deja de existir y no hay ruta de salida preparada.', curve: [0, 0, 0, 0, 0, 0.5] },
    { id: 'a15', h: 5, p: ['a11'], type: 'consequence', label: 'Valoración castigada por concentración', detail: 'Inversionistas y compradores descuentan el riesgo de depender de un tercero sin alternativa.', curve: [0, 0, 0, 0, 0, 0.6] }
  ],
  links: [['a9', 'a7', 'refuerza'], ['a12', 'a13', 'acelera'], ['a6', 'a11', 'encarece']],
  reversal: [1, 3, 9, 28, 64, 120],
  options: [
    ['Infraestructura', 'Cambiar a otro proveedor', 2, 3, true],
    ['Infraestructura', 'Estrategia multi-nube', 1, 2, true],
    ['Infraestructura', 'Alojar en servidores propios', 2, 3, false],
    ['Infraestructura', 'Elegir región por costo', null, 4, true],
    ['Infraestructura', 'Usar herramientas de código abierto', 2, 4, true],
    ['Infraestructura', 'Optimizar costos por volumen', null, null, false],
    ['Producto', 'Integrar con plataformas abiertas', 3, 4, true],
    ['Producto', 'Ofrecer versión instalable al cliente', 1, 3, false],
    ['Producto', 'Funciones fuera de línea', 2, 4, true],
    ['Producto', 'Lanzar funciones con IA propia', null, 4, false],
    ['Producto', 'Controlar el rendimiento de punta a punta', 2, 3, true],
    ['Producto', 'Escalar sin rediseño', null, null, false],
    ['Negocio', 'Negociar precio con alternativas', 3, 4, true],
    ['Negocio', 'Vender a gobierno y banca', 2, 4, true],
    ['Negocio', 'Cumplir residencia de datos', 3, 5, true],
    ['Negocio', 'Ser adquirido sin descuento', 4, 5, true],
    ['Negocio', 'Cambiar de modelo de precios', null, 5, false],
    ['Negocio', 'Entrar a nuevos países', null, 4, true],
    ['Equipo', 'Contratar fuera del ecosistema', 3, 4, true],
    ['Equipo', 'Rotar personas entre stacks', 3, 5, false],
    ['Equipo', 'Formar equipo de plataforma propio', 4, 5, true],
    ['Equipo', 'Reducir guardias nocturnas', null, null, false],
    ['Equipo', 'Mantener conocimiento transferible', 2, 4, true],
    ['Equipo', 'Auditar seguridad de forma independiente', 4, 5, true]
  ],
  valves: [
    'Escribe una capa de abstracción entre tu código y el SDK del proveedor durante la primera semana.',
    'Exporta los datos cada semana a un formato abierto que otro sistema pueda leer.',
    'Negocia por contrato una cláusula de portabilidad y un aviso mínimo ante cambios de precio.',
    'Migra un servicio no crítico a otra plataforma una vez al año para comprobar que la salida sigue abierta.'
  ],
  assumptions: [
    { text: 'El proveedor mantendrá precios y condiciones parecidas durante los próximos años.', fragility: 'alta', ifFails: 'Los aumentos llegan cuando migrar ya cuesta más que pagar (escenario B).' },
    { text: 'Las funciones de las que dependes seguirán existiendo.', fragility: 'media', ifFails: 'Una deprecación obliga a reconstruir con prisa (escenario C).' },
    { text: 'El equipo podrá aprender otra plataforma si hace falta.', fragility: 'media', ifFails: 'El conocimiento acumulado no se transfiere y la salida se encarece.' }
  ],
  scenarios: [
    { k: 'A', name: 'El proveedor se mantiene estable', desc: 'Nada falla. La dependencia crece en silencio, sin costo visible hasta que necesitas moverte.', shock: null, riskMul: 0.8, costAdd: [0, 0, 0, 0, 0, 0], lost: 0 },
    { k: 'B', name: 'El proveedor sube sus precios', desc: 'Un aumento del 40% en el año uno. Pagar resulta más barato que migrar.', shock: 3, riskMul: 1.2, costAdd: [0, 0, 0, 12, 30, 45], lost: 2 },
    { k: 'C', name: 'Retira una función esencial', desc: 'Un servicio clave se depreca con seis meses de aviso. Hay que reconstruirlo con prisa.', shock: 4, riskMul: 1.35, costAdd: [0, 0, 0, 0, 40, 55], lost: 3 },
    { k: 'D', name: 'El servicio deja de existir', desc: 'Cierre o salida del mercado. Toda la operación depende de una migración forzada.', shock: 5, riskMul: 1.6, costAdd: [0, 0, 0, 0, 0, 90], lost: 6 },
    { k: 'E', name: 'La empresa intenta migrar', desc: 'Una decisión voluntaria en el año uno. Es caro, pero recupera opciones que parecían perdidas.', shock: 3, riskMul: 0.9, costAdd: [0, 0, 0, 35, 20, 10], lost: -6 }
  ]
};

const debt = {
  id: 'debt',
  name: 'Compromiso financiero a largo plazo',
  match: /deuda|cr[eé]dito|pr[eé]stamo|hipoteca|financ|tarjeta|auto|leasing/i,
  example: '¿Qué pasa si tomo un crédito a cinco años para comprar un auto nuevo?',
  unit: 'meses de ingreso',
  nodes: [
    { id: 'o', h: 0, type: 'decision', label: 'Firmar un crédito a cinco años', detail: 'Un pago mensual fijo que compromete una parte del ingreso futuro.', curve: [1, 1, 1, 1, 1, 1] },
    { id: 'b1', h: 0, p: ['o'], type: 'opportunity', label: 'Acceso inmediato al bien', detail: 'Obtienes hoy lo que de otra forma tomaría años ahorrar.', curve: [1, 0.9, 0.7, 0.5, 0.3, 0.2] },
    { id: 'b2', h: 1, p: ['o'], type: 'dependency', label: 'Pago mensual fijo', detail: 'Una parte del ingreso queda asignada antes de recibirlo. Tu margen mensual se reduce.', curve: [0, 0.6, 0.65, 0.7, 0.7, 0.7], valve: 'Mantener un fondo equivalente a seis pagos convierte el pago fijo en algo absorbible.' },
    { id: 'b3', h: 1, p: ['o'], type: 'consequence', label: 'Menor capacidad de ahorro', detail: 'El dinero que antes se acumulaba ahora sale cada mes.', curve: [0, 0.5, 0.6, 0.7, 0.75, 0.75] },
    { id: 'b4', h: 2, p: ['b2'], type: 'risk', label: 'Sin margen ante imprevistos', detail: 'Un gasto médico o una reparación ya no cabe en el presupuesto.', curve: [0, 0, 0.5, 0.6, 0.65, 0.6] },
    { id: 'b5', h: 2, p: ['b3'], type: 'consequence', label: 'Uso de tarjetas para cubrir huecos', detail: 'Los imprevistos se financian con deuda más cara. La primera deuda genera la segunda.', curve: [0, 0, 0.4, 0.6, 0.7, 0.7] },
    { id: 'b6', h: 3, p: ['b2', 'b4'], type: 'irreversible', label: 'Empleo actual se vuelve obligatorio', detail: 'Renunciar, cambiar de industria o tomar un año sabático deja de ser viable mientras exista el pago.', curve: [0, 0, 0, 0.7, 0.8, 0.6] },
    { id: 'b7', h: 3, p: ['b1'], type: 'consequence', label: 'El bien pierde valor', detail: 'La depreciación hace que debas más de lo que vale lo que compraste.', curve: [0, 0, 0, 0.6, 0.8, 0.9] },
    { id: 'b8', h: 3, p: ['b5'], type: 'risk', label: 'Historial crediticio presionado', detail: 'Más deuda reduce tu capacidad de obtener mejores condiciones después.', curve: [0, 0, 0, 0.5, 0.7, 0.6] },
    { id: 'b9', h: 4, p: ['b6'], type: 'risk', label: 'Oportunidad laboral rechazada', detail: 'Una propuesta con menor sueldo inicial pero mayor crecimiento no se puede aceptar.', curve: [0, 0, 0, 0, 0.7, 0.6] },
    { id: 'b10', h: 4, p: ['b8', 'b7'], type: 'irreversible', label: 'Crédito hipotecario fuera de alcance', detail: 'Tu nivel de endeudamiento impide calificar para la vivienda en la ventana que planeabas.', curve: [0, 0, 0, 0, 0.8, 0.7] },
    { id: 'b11', h: 5, p: ['b2'], type: 'opportunity', label: 'Liberación del pago', detail: 'Al terminar el plazo, el ingreso vuelve a estar disponible. Las opciones regresan, pero cinco años después.', curve: [0, 0, 0, 0, 0, 0.9] },
    { id: 'b12', h: 5, p: ['b9', 'b10'], type: 'consequence', label: 'Trayectoria fijada por el plazo', detail: 'Las decisiones de estos cinco años se tomaron alrededor del pago, no de tus metas.', curve: [0, 0, 0, 0, 0, 0.7] }
  ],
  links: [['b4', 'b5', 'empuja'], ['b7', 'b10', 'agrava']],
  reversal: [0.2, 1, 2, 5, 8, 4],
  options: [
    ['Carrera', 'Cambiar de industria', 3, 2, true],
    ['Carrera', 'Tomar un año sabático', 2, 1, true],
    ['Carrera', 'Aceptar un sueldo menor con más crecimiento', 4, 3, true],
    ['Carrera', 'Estudiar un posgrado', 3, 2, false],
    ['Carrera', 'Emprender un negocio', 3, 2, true],
    ['Carrera', 'Mudarse por trabajo', null, 3, true],
    ['Patrimonio', 'Comprar vivienda', 4, 3, true],
    ['Patrimonio', 'Invertir de forma constante', 2, 1, true],
    ['Patrimonio', 'Construir fondo de emergencia', 2, 1, true],
    ['Patrimonio', 'Aportar a retiro voluntario', 3, 2, false],
    ['Patrimonio', 'Pagar deudas anteriores', null, 2, false],
    ['Patrimonio', 'Obtener crédito en buenas condiciones', 4, 3, true],
    ['Vida', 'Viajar un mes', 3, 2, false],
    ['Vida', 'Apoyar a la familia ante una urgencia', 2, 1, true],
    ['Vida', 'Cambiar de ciudad', null, 3, true],
    ['Vida', 'Reducir horas de trabajo', 3, 2, true],
    ['Vida', 'Formar una familia sin presión', null, 4, false],
    ['Vida', 'Pasatiempos costosos', null, 2, false]
  ],
  valves: [
    'Antes de firmar, junta un fondo equivalente a seis pagos mensuales.',
    'Elige un crédito sin penalización por pago anticipado.',
    'Mantén el pago por debajo del 15% de tu ingreso neto.',
    'Revisa cada año si refinanciar o vender recupera opciones.'
  ],
  assumptions: [
    { text: 'Tu ingreso se mantendrá estable durante todo el plazo.', fragility: 'alta', ifFails: 'El pago fijo se vuelve la prioridad de cada mes (escenario C).' },
    { text: 'La tasa de interés no subirá.', fragility: 'media', ifFails: 'El pago crece justo cuando la economía se aprieta (escenario B).' },
    { text: 'No habrá gastos imprevistos grandes.', fragility: 'alta', ifFails: 'Los imprevistos se cubren con deuda más cara (escenario D).' }
  ],
  scenarios: [
    { k: 'A', name: 'Ingreso estable', desc: 'Todo marcha según lo planeado. El costo es lo que dejaste de hacer.', shock: null, riskMul: 0.7, costAdd: [0, 0, 0, 0, 0, 0], lost: 0 },
    { k: 'B', name: 'Suben las tasas', desc: 'Si la tasa es variable, el pago crece justo cuando la economía se aprieta.', shock: 3, riskMul: 1.2, costAdd: [0, 0, 0, 2, 4, 5], lost: 2 },
    { k: 'C', name: 'Pérdida de empleo', desc: 'Tres meses sin ingreso con el pago intacto.', shock: 3, riskMul: 1.6, costAdd: [0, 0, 0, 4, 6, 6], lost: 5 },
    { k: 'D', name: 'Gasto médico mayor', desc: 'Un imprevisto que se cubre con más deuda.', shock: 4, riskMul: 1.4, costAdd: [0, 0, 0, 0, 5, 6], lost: 3 },
    { k: 'E', name: 'Pago anticipado', desc: 'Usas un ingreso extra para liquidar en el año dos.', shock: 4, riskMul: 0.6, costAdd: [0, 0, 0, 0, -2, -4], lost: -6 }
  ]
};

const procedure = {
  id: 'procedure',
  name: 'Eliminación de un control',
  match: /eliminar|recortar|quitar|procedimiento|control|calidad|revisi[oó]n|proceso|ahorrar tiempo|saltar/i,
  example: '¿Qué pasa si eliminamos la revisión de calidad antes de cada entrega para ahorrar tiempo?',
  unit: 'semanas de corrección',
  nodes: [
    { id: 'o', h: 0, type: 'decision', label: 'Eliminar la revisión antes de entregar', detail: 'Se quita un paso que consumía tiempo y parecía no detectar nada importante.', curve: [1, 1, 1, 1, 1, 1] },
    { id: 'c1', h: 0, p: ['o'], type: 'opportunity', label: 'Entregas más rápidas', detail: 'El ciclo se acorta de inmediato. Todos lo notan y lo celebran.', curve: [1, 0.9, 0.7, 0.5, 0.3, 0.2] },
    { id: 'c2', h: 1, p: ['o'], type: 'consequence', label: 'Errores que llegan al cliente', detail: 'Fallos menores que antes se detectaban ahora aparecen en producción.', curve: [0, 0.4, 0.6, 0.7, 0.75, 0.8] },
    { id: 'c3', h: 1, p: ['o'], type: 'dependency', label: 'Calidad depende de la memoria del equipo', detail: 'Sin un paso formal, el conocimiento de qué revisar vive en pocas personas.', curve: [0, 0.4, 0.6, 0.75, 0.85, 0.9], valve: 'Documentar una lista mínima de revisión conserva el conocimiento aunque el paso desaparezca.' },
    { id: 'c4', h: 2, p: ['c2'], type: 'consequence', label: 'Tiempo perdido en correcciones', detail: 'El tiempo ahorrado se gasta en atender incidencias. El balance ya es negativo.', curve: [0, 0, 0.6, 0.75, 0.8, 0.8] },
    { id: 'c5', h: 2, p: ['c3'], type: 'risk', label: 'Salida de una persona clave', detail: 'Si se va quien sabía qué revisar, nadie lo sabe.', curve: [0, 0, 0.4, 0.6, 0.7, 0.7] },
    { id: 'c6', h: 3, p: ['c4', 'c2'], type: 'irreversible', label: 'La cultura acepta el error como normal', detail: 'Reinstaurar el control ya no es un cambio de proceso, es un cambio cultural.', curve: [0, 0, 0, 0.7, 0.85, 0.9] },
    { id: 'c7', h: 3, p: ['c2'], type: 'risk', label: 'Pérdida de un cliente importante', detail: 'Un error visible cuesta un contrato.', curve: [0, 0, 0, 0.6, 0.6, 0.5] },
    { id: 'c8', h: 4, p: ['c6', 'c5'], type: 'irreversible', label: 'Reputación de baja calidad', detail: 'El mercado ya asocia tu nombre con fallos. Recuperarla toma años.', curve: [0, 0, 0, 0, 0.8, 0.9] },
    { id: 'c9', h: 4, p: ['c7'], type: 'risk', label: 'Auditoría o sanción regulatoria', detail: 'En sectores regulados, la falta de evidencia de control es en sí una falta.', curve: [0, 0, 0, 0, 0.6, 0.7] },
    { id: 'c10', h: 5, p: ['c8'], type: 'consequence', label: 'Competir solo por precio', detail: 'Sin reputación de calidad, el único argumento que queda es ser más barato.', curve: [0, 0, 0, 0, 0, 0.8] }
  ],
  links: [['c5', 'c6', 'acelera'], ['c4', 'c1', 'anula']],
  reversal: [0.5, 2, 5, 16, 40, 70],
  options: [
    ['Mercado', 'Vender a clientes exigentes', 3, 2, true],
    ['Mercado', 'Cobrar precio premium', 4, 3, true],
    ['Mercado', 'Certificaciones de calidad', 3, 2, true],
    ['Mercado', 'Entrar a sectores regulados', 3, 2, false],
    ['Mercado', 'Expandir por recomendación', 4, 3, true],
    ['Operación', 'Escalar el volumen de entregas', 3, 2, true],
    ['Operación', 'Automatizar pruebas', null, 3, true],
    ['Operación', 'Delegar a nuevos integrantes', 2, 1, true],
    ['Operación', 'Reinstaurar el control fácilmente', 2, 1, true],
    ['Operación', 'Medir causas de error', null, 3, false],
    ['Equipo', 'Retener a las personas clave', 4, 2, false],
    ['Equipo', 'Incorporar personas con rapidez', 3, 2, true],
    ['Equipo', 'Trabajar sin urgencias constantes', 3, 2, true],
    ['Equipo', 'Liberar tiempo para innovar', 3, 2, false]
  ],
  valves: [
    'Sustituye la revisión completa por una lista mínima de cinco puntos.',
    'Revisa al azar una de cada diez entregas para medir el efecto real.',
    'Define un umbral de errores que active de nuevo el control.',
    'Documenta lo que el equipo sabe revisar antes de quitar el paso.'
  ],
  assumptions: [
    { text: 'La revisión no detectaba errores importantes.', fragility: 'alta', ifFails: 'Los errores llegan al cliente y el ahorro de tiempo se pierde en correcciones.' },
    { text: 'El equipo seguirá revisando de manera informal.', fragility: 'media', ifFails: 'Cuando sale la persona clave, nadie sabe qué revisar (escenario C).' },
    { text: 'Nadie externo exigirá evidencia del control.', fragility: 'media', ifFails: 'Una auditoría convierte la falta en un problema formal (escenario D).' }
  ],
  scenarios: [
    { k: 'A', name: 'Nada grave sucede', desc: 'Los errores son pequeños. El costo se acumula sin hacerse visible.', shock: null, riskMul: 0.8, costAdd: [0, 0, 0, 0, 0, 0], lost: 0 },
    { k: 'B', name: 'Un error llega a un cliente grande', desc: 'Un fallo visible en el peor momento.', shock: 3, riskMul: 1.3, costAdd: [0, 0, 0, 8, 12, 14], lost: 2 },
    { k: 'C', name: 'Sale la persona que sabía revisar', desc: 'El conocimiento informal desaparece con ella.', shock: 2, riskMul: 1.25, costAdd: [0, 0, 4, 8, 10, 12], lost: 2 },
    { k: 'D', name: 'Llega una auditoría', desc: 'Sin evidencia de control, la falta es documental además de técnica.', shock: 4, riskMul: 1.5, costAdd: [0, 0, 0, 0, 25, 30], lost: 4 },
    { k: 'E', name: 'Se reinstaura el control en el año uno', desc: 'Recuperar el proceso cuesta, pero detiene el deterioro.', shock: 3, riskMul: 0.7, costAdd: [0, 0, 0, 6, -10, -20], lost: -5 }
  ]
};

// Modelo general: se usa cuando la decisión no coincide con un modelo específico.
const generic = {
  id: 'generic',
  name: 'Compromiso general',
  match: /.*/,
  example: '',
  unit: 'semanas de esfuerzo',
  nodes: [
    { id: 'o', h: 0, type: 'decision', label: '{decision}', detail: 'La decisión que describiste, tratada como un compromiso que avanza con el tiempo.', curve: [1, 1, 1, 1, 1, 1] },
    { id: 'g1', h: 0, p: ['o'], type: 'opportunity', label: 'Beneficio inmediato', detail: 'La razón por la que la decisión parece buena hoy. Casi siempre es real.', curve: [1, 0.85, 0.65, 0.45, 0.3, 0.2] },
    { id: 'g2', h: 1, p: ['o'], type: 'dependency', label: 'Recursos asignados al compromiso', detail: 'Tiempo, dinero o atención que ya no están disponibles para otra cosa.', curve: [0, 0.5, 0.6, 0.7, 0.75, 0.75], valve: 'Reservar una parte de los recursos sin asignar conserva capacidad de reacción.' },
    { id: 'g3', h: 1, p: ['o'], type: 'consequence', label: 'Hábitos y procesos se adaptan', detail: 'La forma de trabajar se reorganiza alrededor de la decisión.', curve: [0, 0.4, 0.6, 0.7, 0.8, 0.85] },
    { id: 'g4', h: 2, p: ['g2'], type: 'risk', label: 'Supuestos sin verificar', detail: 'La decisión descansa en supuestos que nadie ha puesto a prueba.', curve: [0, 0, 0.5, 0.6, 0.6, 0.55] },
    { id: 'g5', h: 2, p: ['g3'], type: 'dependency', label: 'Otras decisiones se apoyan en esta', detail: 'Nuevas decisiones asumen que esta seguirá vigente. Revertirla ahora implica revertir también esas.', curve: [0, 0, 0.5, 0.7, 0.85, 0.9] },
    { id: 'g6', h: 3, p: ['g5', 'g4'], type: 'irreversible', label: 'Costo de reversión supera el beneficio', detail: 'Deshacer la decisión cuesta más de lo que te dio.', curve: [0, 0, 0, 0.7, 0.85, 0.9] },
    { id: 'g7', h: 3, p: ['g1'], type: 'opportunity', label: 'Experiencia acumulada', detail: 'Lo aprendido tiene valor propio, aunque sea específico del camino elegido.', curve: [0, 0, 0, 0.6, 0.6, 0.5] },
    { id: 'g8', h: 4, p: ['g6'], type: 'risk', label: 'El contexto cambia y no puedes seguirlo', detail: 'El entorno se mueve y la decisión te mantiene en el lugar anterior.', curve: [0, 0, 0, 0, 0.7, 0.8] },
    { id: 'g9', h: 5, p: ['g8', 'g7'], type: 'consequence', label: 'Trayectoria definida por la decisión', detail: 'Cinco años después, la decisión de hoy explica buena parte de dónde estás.', curve: [0, 0, 0, 0, 0, 0.8] }
  ],
  links: [['g4', 'g6', 'acelera']],
  reversal: [0.5, 2, 6, 18, 40, 60],
  options: [
    ['Dirección', 'Cambiar de rumbo sin pérdida', 2, 1, true],
    ['Dirección', 'Probar una alternativa en paralelo', 2, 1, true],
    ['Dirección', 'Reducir el compromiso a la mitad', 3, 2, true],
    ['Dirección', 'Pausar y reevaluar', 3, 2, false],
    ['Recursos', 'Reasignar presupuesto', 3, 2, true],
    ['Recursos', 'Responder a una oportunidad inesperada', 3, 2, true],
    ['Recursos', 'Absorber un imprevisto', null, 2, true],
    ['Recursos', 'Invertir en algo nuevo', 4, 3, false],
    ['Personas', 'Sumar a alguien con otra visión', 4, 3, true],
    ['Personas', 'Delegar sin dependencia', 3, 2, true],
    ['Personas', 'Mantener la motivación', null, 4, false],
    ['Personas', 'Negociar desde una posición fuerte', 4, 3, true]
  ],
  valves: [
    'Define hoy la señal concreta que te haría revertir la decisión.',
    'Reserva una parte de los recursos sin comprometer.',
    'Pon a prueba el supuesto más débil en los primeros 30 días.',
    'Agenda una revisión obligatoria a los 90 días.'
  ],
  assumptions: [
    { text: 'La información con la que decides hoy es suficiente.', fragility: 'media', ifFails: 'La decisión se apoya en una premisa falsa (escenario C).' },
    { text: 'El costo del compromiso no crecerá con el tiempo.', fragility: 'media', ifFails: 'El compromiso exige más recursos de los previstos (escenario B).' },
    { text: 'Tu contexto seguirá siendo parecido.', fragility: 'alta', ifFails: 'El entorno cambia y la decisión te deja en el lugar anterior (escenario D).' }
  ],
  scenarios: [
    { k: 'A', name: 'Los supuestos se cumplen', desc: 'Todo sale como esperabas.', shock: null, riskMul: 0.7, costAdd: [0, 0, 0, 0, 0, 0], lost: 0 },
    { k: 'B', name: 'Los costos crecen', desc: 'El compromiso exige más de lo previsto.', shock: 3, riskMul: 1.2, costAdd: [0, 0, 0, 8, 15, 20], lost: 2 },
    { k: 'C', name: 'Un supuesto falla', desc: 'La premisa central resulta falsa.', shock: 2, riskMul: 1.4, costAdd: [0, 0, 5, 12, 20, 25], lost: 3 },
    { k: 'D', name: 'El entorno cambia', desc: 'El mercado, la ley o tu vida se mueven en otra dirección.', shock: 4, riskMul: 1.5, costAdd: [0, 0, 0, 0, 25, 35], lost: 4 },
    { k: 'E', name: 'Revertir temprano', desc: 'Corriges el rumbo en el primer año.', shock: 3, riskMul: 0.6, costAdd: [0, 0, 0, 10, -5, -15], lost: -4 }
  ]
};

export const MODELS = { HORIZONS, TYPES, list: [vendor, debt, procedure], generic };
