// Motor de corrección de chats de WhatsApp para Urbetrack.
// Sin dependencias. Funciona en Node y en el navegador (window.UrbeTransform).
(function (root) {
  'use strict';

  // Dependencias compartidas con el otro motor (carpeta compartido/): tienen que estar cargadas antes de este archivo.
  const TEXTO = root.Texto || (typeof require === 'function' ? require('../compartido/texto.js') : null);
  if (!TEXTO) throw new Error('Falta cargar compartido/texto.js antes de este archivo');
  const COMPARTIDO = root.CALLES_COMPARTIDAS || (typeof require === 'function' ? require('../compartido/calles.js') : null);
  if (!COMPARTIDO) throw new Error('Falta cargar compartido/calles.js antes de este archivo');

  // ---------- Listas y reglas (editables) ----------
  // Valores que acepta Urbetrack en Detalle de servicio (el resto da error).
  const INFRACTORES = ['ARTESANO', 'COMERCIO', 'COMIDA ARTESANAL', 'FOOD TRUCK', 'MANTERO', 'PARRILLA', 'PUESTO DE VENTA AMBULANTE'];

  const ZONAS = [
    { name: 'Avellaneda', re: /^avellaneda/i },
    { name: 'Florida', re: /florida/i },
    { name: 'Cerviño', re: /cervi/i },
    { name: 'Mataderos', re: /matadero/i },
    { name: 'Barrio Chino', re: /barrio chino/i },
    { name: 'Corrientes Cultural', re: /corrientes|c\.?\s*cultural/i },
    { name: 'Cafecito', re: /cafecito/i },
    { name: 'Retiro', re: /retiro/i },
    { name: 'Constitución', re: /constituci/i },
    { name: 'Parque 3 de Febrero', re: /3 de febrero|tres de febrero/i },
    { name: 'Plaza Francia', re: /plaza francia/i },
    { name: 'Once', re: /^once/i },
    { name: 'Liniers', re: /liniers/i }
  ];

  // Reglas de dirección por zona. Cada regla: re (sobre la dirección), to (reemplazo).
  // Las de "sin dirección" van en FALLBACK_SIN_DIRECCION.
  const REGLAS_DIRECCION = {
    'Cerviño': [
      { re: /av\.?\s*sarmiento\s*2600/i, to: 'Av Sarmiento 2601' },
      { re: /^(av\.?\s*)?s+armiento\b/i, fn: () => 'Av Sarmiento' }
    ],
    'Barrio Chino': [
      { re: /arribe[nñ]os\s*2100/i, to: 'Arribeños 2105' }
    ],
    'Constitución': [
      { re: /metrob[uú]s\s+brasil/i, to: 'Brasil 1100' },
      // En Constitución siempre "Hornos N", sin "Gral." ni "Av."
      { re: /^(av\.?\s*|gral\.?\s*|general\s+)?(?:los\s+)?hornos\s+(\d{1,5}[a-z]?)$/i, fn: (m) => 'Hornos ' + m[2] }
    ],
    'Once': [
      { re: /plaza/i, to: 'Rivadavia y Pueyrredón' },
      { re: /azucenas?\b/i, to: 'Sarmiento y Pueyrredón' },
      // "Mitre" solo, en Once, es Bartolomé Mitre (Emilio Mitre queda en Parque Chacabuco)
      { re: /^(bartolom[eé]\s+)?mitre\s+(\d{1,5}[a-z]?)$/i, fn: (m) => 'Bartolomé Mitre ' + m[2] }
    ],
    // Sin calle (vacía, "Plazoleta Norte", etc.): siempre Corrientes y Cerrito. Las intersecciones ("y") no se tocan.
    'Corrientes Cultural': [
      // "Av. Corrientes Cultural 1400" (error de tipeo frecuente) → "Corrientes 1400"
      { re: /^(av\.?\s*)?corrientes\s+cultural\s+(\d{1,5}[a-z]?)$/i, fn: (m) => 'Corrientes ' + m[2] },
      { re: /^(?!.*\d)(?!.*\sy\s).*$/i, to: 'Corrientes y Cerrito' }
    ],
    'La Rural': [
      { re: /^calzada circular$/i, to: 'Las Heras 4103' }
    ],
    'San Telmo': [
      // Sin calle (vacía, "Plaza Dorrego", etc.) → Defensa 1080
      { re: /^(?!.*\d)(?!.*\sy\s).*$/i, to: 'Defensa 1080' }
    ],
    'Cafecito': [
      { re: /interior del parque/i, to: 'Av Figueroa Alcorta 2302' }
    ]
    // River: las reglas están en compartido/calles.js
  };

  // Sin dirección (solo relevamientos, hojas de ruta, etc.). En secuestros se borra.
  // Las demás están en compartido/calles.js
  // Sin dirección por zona: ahora en compartido/calles.js (SIN_DIRECCION), igual para Urbetrack y SISEP.
  const FALLBACK_SIN_DIRECCION = {};

  // ---------- Normalización de calles ----------
  // Nombres oficiales (sin acento, en minúscula) → forma correcta. Ampliable.
  const CALLES = ['Avellaneda', 'Patrón', 'Pareja', 'Mercedes', 'Llerena', 'Nazca', 'Bacacay', 'Campana', 'Cuenca', 'Argerich', 'Aranguren', 'Bogotá',
    'Bahía Blanca', 'Concordia', 'Culpina', 'Emilio Lamarca', 'Emilio Mitre', 'Venancio Flores', 'Rivadavia', 'Florida',
    'Morón', 'Felipe Vallese', 'Helguera', 'Chilecito', 'Joaquín V González', 'Perette', 'Iraola', 'Infanta Isabel','San Nicolás', 'Fray Cayetano',
    'Yerbal', 'Cerrito', 'Corrientes', 'Junín', 'Lima', 'Garay', 'Arribeños', 'Bragado', 'Infanta Isabel',
    'Pueyrredón', 'Ramón Falcón', 'Ramos Mejía', 'Sarmiento', 'Cerviño', 'Callao', 'Lisandro de la Torre', 'Libertador', 'Flor de Otoño', 'Sara Beatriz', 'Colibrí', 'Aguaí', 'Brasil',
    'Gral Paz', 'José León Suárez', 'Cuzco', 'Paso', 'Entre Ríos', 'Antezana', 'Olaya', 'República Bolivariana de Venezuela', 'Hornos', 'Pasteur', 'Castelli', 'Valentín Gómez', 'Ortiz', 'Alvear', 'Virrey Vertiz', '11 de Septiembre', 'Las Heras', 'Pedro Montt', 'Kennedy', 'Juan Domingo Perón', 'Carlos Pellegrini', '9 de Julio', 'Lavalle', 'Figueroa Alcorta', 'Almafuerte',
    'Jorge Newbery', 'Guzmán', 'Dorrego', 'Roque Pérez', 'Ramón Freire', 'García del Río', 'Superí', 'Chivilcoy',
    'Alberto Gerchunoff', 'Rogelio Yrurtia', 'Lincoln', 'Arenales', 'Nueva York', 'Brandsen',
    'Medrano', 'Bartolomé Mitre', 'Varela', 'Crisóstomo Álvarez', "O'Higgins", 'Juramento', 'Castañares', 'Defensa', 'Leopoldo Marechal', 'Franklin', 'Monteagudo', 'Patagones', 'Conde', 'Pedro de Mendoza',
    'Chile', 'Belgrano', 'Independencia', 'Estados Unidos', 'Asamblea', 'Guillermo Udaondo', 'Libertador', 'Azcuenaga', 'Larrea',
    'Caseros', 'Díaz Vélez', 'Curapaligüe', 'Pepirí', 'Eva Perón',
    // Palermo, Colegiales y alrededores (nombres de USIG)
    'Córdoba', 'Santa Fe', 'Cabildo', 'Coronel Díaz', 'Jerónimo Salguero', 'Mario Bravo', 'Scalabrini Ortiz', 'Niceto Vega', 'Juan B Justo', 'Luis María Campos',
    'Federico Lacroze', 'Crámer', 'Casares', 'Adolfo Berro', 'República Árabe Siria', 'Tagle', 'Zabala', 'Honduras', 'Armenia', 'Costa Rica', 'Vilela', 'Irala', 'Rodríguez Peña'];
  // Calles que el operador confirmó en el callejero de CABA aunque USIG no las tenga.
  // Dentro del rango de alturas se aceptan sin consultar USIG. Fuera del rango, sigue la verificación normal.
  const CALLES_VERIFICADAS = [
    { nombre: 'Perette', desde: 1100, hasta: 1100 },
    { nombre: 'Flor de Otoño', desde: 1, hasta: 1100 },
    { nombre: 'Sara Beatriz', desde: 1, hasta: 1100 },
    { nombre: 'Colibrí', desde: 1, hasta: 1100 },
    { nombre: 'Aguaí', desde: 2001, hasta: 2050 },
  ];
  const esVerificada = (nombre, altura) => {
    const n = parseInt(altura, 10);
    return CALLES_VERIFICADAS.some((c) => sinAcentos(c.nombre) === sinAcentos(String(nombre)) && n >= c.desde && n <= c.hasta);
  };
  // Solo estas llevan "Av." delante. Las demás se escriben sin "Av".
  // "Sarmiento" lleva "Av." solo en Cerviño/rural (en Once es la calle Sarmiento sin "Av").
  const AVENIDAS = ['Entre Ríos', 'Pueyrredón', 'Iraola', 'Infanta Isabel', 'Corrientes','Castañares','Lincoln','Avellaneda', 'Rivadavia', 'Cerviño', 'Callao', 'Lisandro de la Torre', 'Libertador', 'Brasil', 'Alvear', '9 de Julio', 'Figueroa Alcorta', 'Caseros', 'Díaz Vélez', 'Curapaligüe', 'Eva Perón',
    'Córdoba', 'Santa Fe', 'Cabildo', 'Coronel Díaz', 'Scalabrini Ortiz', 'Niceto Vega', 'Juan B Justo', 'Luis María Campos', 'Federico Lacroze', 'Crámer', 'Casares', 'Adolfo Berro', 'Alte. Brown'];
  const esSarmientoAv = (zona) => /cervi|rural|palermo/i.test(zona || '');
  const CONECTORES = ['de', 'del', 'la', 'las', 'los', 'y', 'e', 'el'];

  function sinAcentos(s) {
    return TEXTO.sinAcentos(s).replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
  }
  const CALLE_CLAVE = new Map();
  for (const c of CALLES) CALLE_CLAVE.set(sinAcentos(c), c);
  CALLE_CLAVE.set('r mejia', 'Ramos Mejía'); // "R. Mejía" es Ramos Mejía
  CALLE_CLAVE.set('11 de septiembre de 1888', '11 de Septiembre'); // nombre completo de la calle
  CALLE_CLAVE.set('montt', 'Pedro Montt'); // "Montt" en una intersección
  // Abreviaturas de calles de Parque Saavedra y Parque Mugica
  CALLE_CLAVE.set('r freire', 'Ramón Freire');
  CALLE_CLAVE.set('r yrurtia', 'Rogelio Yrurtia');
  CALLE_CLAVE.set('a gerchunoff', 'Alberto Gerchunoff');
  CALLE_CLAVE.set('parque mugica yrurtia', 'Rogelio Yrurtia'); // el chat lo escribe así, es Yrurtia
  CALLE_CLAVE.set('r rogelio', 'Rogelio Yrurtia');
  CALLE_CLAVE.set('ac corrientes', 'Av Corrientes'); // tipeo de "av corrientes"
  CALLE_CLAVE.set('c arenales', 'Arenales'); // intersección en Plaza Arenales
  CALLE_CLAVE.set('varela', 'Av Varela'); // es avenida (USIG: VARELA AV.)
  CALLE_CLAVE.set('juramento', 'Av Juramento'); // es avenida (USIG: JURAMENTO AV.)
  CALLE_CLAVE.set('mitre', 'Bartolomé Mitre'); // "Mitre" solo
  ['bme', 'bme mitre', 'bartolome mitre', 'bme. mitre'].forEach((k) => CALLE_CLAVE.set(k, 'Bartolomé Mitre')); // "Bme." abreviado, en Once
  CALLE_CLAVE.set('poso', 'Paso'); // tipeo de "Paso" (Rivadavia y Paso)
  // "Pres.", "Gral." y "del" delante del nombre
  Object.entries({ 'pres jeronimo salguero': 'Jerónimo Salguero', 'salguero': 'Jerónimo Salguero', 'pres figueroa alcorta': 'Figueroa Alcorta', 'presidente figueroa alcorta': 'Figueroa Alcorta',
    'gral las heras': 'Las Heras', 'general las heras': 'Las Heras', 'del libertador': 'Libertador', 'raul scalabrini ortiz': 'Scalabrini Ortiz', 'gral sarmiento': 'Sarmiento', 'general sarmiento': 'Sarmiento',
  }).forEach(([k, v]) => CALLE_CLAVE.set(k, v));
  // Figueroa Alcorta abreviada (en cruces; con altura la regla compartida la deja como "Av Figueroa Alcorta")
  ['alcorta', 'fig alcorta', 'f alcorta', 'pte figueroa alcorta', 'pte fig alcorta'].forEach((k) => CALLE_CLAVE.set(k, 'Figueroa Alcorta'));
  ['almirante brown', 'almirante', 'alte brown', 'almte brown', 'brown'].forEach((k) => CALLE_CLAVE.set(k, 'Alte. Brown')); // así la busca SISEP
  CALLE_CLAVE.set('new york', 'Nueva York'); // Plaza Arenales
  CALLE_CLAVE.set('alma fuerte', 'Almafuerte'); // se escribe todo junto
  CALLE_CLAVE.set('joaquin b gonzalez', 'Joaquín V González'); // la B es un error de tipeo frecuente en los chats
  CALLE_CLAVE.set('peron', 'Juan Domingo Perón'); // "Perón" solo
  // Abreviaturas de José León Suárez que escriben en el chat
  ['j.l. suares', 'j.l suares', 'jl suares', 'j.l. suarez'].forEach((k) => CALLE_CLAVE.set(k, 'José León Suárez'));
  // Agrega una calle oficial (por ejemplo la que devuelve USIG) para que el motor la reconozca después.
  function registrarCalle(nombre) { if (nombre) CALLE_CLAVE.set(sinAcentos(nombre), nombre); }

  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  function titulo(s) {
    return s.split(' ').map((p, i) => (i > 0 && CONECTORES.includes(p.toLowerCase()) ? p.toLowerCase()
      : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(' ');
  }

  // Devuelve { nombre, aviso } para un nombre de calle (sin altura).
  function normalizarNombre(raw, zona) {
    let s = clean(raw).replace(/\.$/, '');
    let prefijo = false;
    if (/^(av|avda|avenida)\b\.?\s*/i.test(s)) { prefijo = true; s = s.replace(/^(av|avda|avenida)\b\.?\s*/i, ''); }
    const prefijoDe = (c) => (c === 'Sarmiento' ? (esSarmientoAv(zona) ? 'Av ' : '') : (AVENIDAS.includes(c) && prefijo ? 'Av ' : ''));
    const clave = sinAcentos(s);
    if (CALLE_CLAVE.has(clave)) {
      const c = CALLE_CLAVE.get(clave);
      return { nombre: prefijoDe(c) + c, aviso: null, cambio: true };
    }
    // Nombre incompleto: "Lamarca" → "Emilio Lamarca" (solo si es único)
    const completos = [...CALLE_CLAVE.keys()].filter((k) => k.endsWith(' ' + clave));
    if (completos.length === 1) {
      const c = CALLE_CLAVE.get(completos[0]);
      return { nombre: prefijoDe(c) + c, aviso: null, cambio: true };
    }
    // Tipeo: la forma más parecida, si es muy cercana
    let mejor = null, dist = 99;
    for (const k of CALLE_CLAVE.keys()) {
      const d = levenshtein(clave, k);
      if (d < dist) { dist = d; mejor = k; }
    }
    const umbral = clave.length <= 6 ? 1 : 2; // nombres cortos: dos letras distintas ya es otra calle (Pareja no es Varela)
    if (mejor && dist > 0 && dist <= umbral) {
      const c = CALLE_CLAVE.get(mejor);
      return { nombre: prefijoDe(c) + c, aviso: 'tipeo corregido: "' + s + '" → ' + c, cambio: true };
    }
    return { nombre: (prefijo ? 'Av ' : '') + titulo(s), aviso: 'calle no reconocida: "' + s + '" (verificar)', cambio: true };
  }

  // Dirección completa: "Calle 123" o "Calle y Otra". Devuelve { direccion, avisos }.
  function normalizarDireccion(dir, zona) {
    const avisos = [];
    let d = clean(dir).replace(/^colectora\s+/i, '').replace(/(\d+)\s*[-–]\s*\d+[a-z]?$/, (_, a) => String(Number(a) + 1)); // "Colectora Gral Paz 10952" → "Gral Paz 10952"; rango "200-300" → 200
    if (!d) return { direccion: d, avisos };
    // "Intersección Castelli y Paso", "Calle Castelli y calle Paso": las palabras de relleno sobran
    const RELLENO = /(^|\s+y\s+)(?:(?:a\s+la\s+)?altura\s+de|frente\s+a|cerca\s+de|inters[ec]+i[oó]n|cruce|esquina|calle|en|sobre)\s+(?:(?:de|con)\s+)?(?:la\s+)?(?:calle\s+)?/i;
    for (let i = 0; i < 4 && RELLENO.test(d); i++) d = d.replace(RELLENO, '$1');
    // "Bacacay y 3401": la "y" sobra, es una altura. Se saca.
    const sobra = /^(.*?)\s+y\s+(\d{1,5}[a-z]?)$/i.exec(d);
    if (sobra) d = sobra[1] + ' ' + sobra[2];
    // "Florida al 143": el "al" no es parte de la calle
    d = d.replace(/\s+al\s+(?=\d)/i, ' ');
    const partes = d.split(/\s+y\s+/i);
    if (partes.length === 2) {
      // Si una parte tiene número y la otra no, preferir la que tiene número
      const tieneNumero1 = /\d{1,5}[a-z]?$/i.test(partes[0]);
      const tieneNumero2 = /\d{1,5}[a-z]?$/i.test(partes[1]);
      if (tieneNumero1 && !tieneNumero2) {
        // Usar solo la primera parte con número (la altura va aparte para reconocer el nombre)
        const [, calle, altura] = /^(.*?)\s+(\d{1,5}[a-z]?)$/i.exec(partes[0]) || [null, partes[0], ''];
        const n = normalizarNombre(calle, zona);
        if (n.aviso) avisos.push(n.aviso);
        return { direccion: (n.nombre + ' ' + altura).trim(), avisos };
      }
      if (tieneNumero2 && !tieneNumero1) {
        // Usar solo la segunda parte con número
        const [, calle, altura] = /^(.*?)\s+(\d{1,5}[a-z]?)$/i.exec(partes[1]) || [null, partes[1], ''];
        const n = normalizarNombre(calle, zona);
        if (n.aviso) avisos.push(n.aviso);
        return { direccion: (n.nombre + ' ' + altura).trim(), avisos };
      }
      // Si ambas o ninguna tiene número, mantener intersección
      const a = normalizarNombre(partes[0], zona), b = normalizarNombre(partes[1], zona);
      [a, b].forEach((x) => x.aviso && avisos.push(x.aviso));
      // En Once ponen "Paso y Castelli", pero son paralelas y no se cruzan: la dirección que se carga es Perón 2659.
      if (!tieneNumero1 && !tieneNumero2 && [a.nombre, b.nombre].sort().join('|') === 'Castelli|Paso') {
        avisos.push('Paso y Castelli son paralelas: se carga Juan Domingo Perón 2659');
        return { direccion: 'Juan Domingo Perón 2659', avisos };
      }
      // En Palermo es la avenida Sarmiento: la calle Sarmiento no cruza ninguna de estas.
      for (const [x, otra] of [[a, b], [b, a]]) if (x.nombre === 'Sarmiento' && /libertador|adolfo berro|figueroa alcorta|infanta isabel|iraola|casares/i.test(otra.nombre)) x.nombre = 'Av Sarmiento';
      return { direccion: a.nombre + ' y ' + b.nombre, avisos };
    }
    const m = /^(.*?)\s+(\d{1,5}[a-z]?)$/i.exec(d);
    if (!m) { // sin altura: solo nombre
      const n = normalizarNombre(d, zona);
      if (n.aviso) avisos.push(n.aviso);
      return { direccion: n.nombre, avisos };
    }
    const n = normalizarNombre(m[1], zona);
    if (n.aviso) avisos.push(n.aviso);
    return { direccion: n.nombre + ' ' + m[2], avisos };
  }

  // ---------- Utilidades ----------
  const HEAD_RE = /^(\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d{2}(?::\d{2})?(?: ?[ap]\. ?m\.)?) - /i;

  function clean(s) {
    return String(s).replace(/[‎‏  ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function zonaOf(raw) {
    const z = ZONAS.find((x) => x.re.test(raw));
    return z ? z.name : clean(raw).replace(/\s+\d+[a-z]?$/i, '');
  }

  function tipoOf(raw) {
    const t = clean(raw);
    if (/secuestr|decomis/i.test(t)) return 'Secuestro';
    if (/re[lv]e[lv]amiento/i.test(t)) return 'Relevamiento'; // "Relevamiento" o el error "Revelamiento"
    if (/disu[a-záéíóú]*n\b/i.test(t)) return 'Disuasión'; // tolera tipeos: "Disuacion", "Disuasion"
    if (/^reclamo\b/i.test(t)) return 'Reclamo';
    if (/^evento\b/i.test(t)) return 'Evento';
    if (/hoja de ruta/i.test(t)) return 'Hoja de ruta';
    if (/punto cr[oó]nico/i.test(t)) return 'Punto crónico';
    if (/patrulla/i.test(t)) return 'Patrulla';
    if (/derivad/i.test(t)) return 'Derivado';
    return null;
  }

  function actaOf(t) {
    const m = /^a\s*\/?\s*s\s*\/?\s*(\d{3,})\b/i.exec(clean(t));
    return m ? 'AS' + m[1] : null;
  }

  // Food truck, escrito de cualquier manera (compartido/calles.js).
  const esFoodTruck = (t) => COMPARTIDO.esFoodTruck(t);

  function infractorOf(t) {
    const s = clean(t);
    if (esFoodTruck(s)) return 'FOOD TRUCK';
    if (/parrilla/i.test(s)) return 'PARRILLA';
    if (/mantero/i.test(s)) return 'MANTERO';
    if (/comida artesanal/i.test(s)) return 'COMIDA ARTESANAL';
    if (/artesan/i.test(s)) return 'ARTESANO';
    if (/comercio/i.test(s)) return 'COMERCIO';
    if (/puesto de venta/i.test(s)) return 'PUESTO DE VENTA AMBULANTE';
    if (/puesto sin permiso|puesto con permiso/i.test(s)) return 'PUESTO DE VENTA AMBULANTE';
    return 'PUESTO DE VENTA AMBULANTE'; // vendedor senegalés, vendedor ambulante, etc.
  }

  function fixTypos(t) {
    let s = clean(t);
    s = s.replace(/secuestr[oó]/i, 'Secuestro').replace(/decomis[oó]/i, 'Decomiso');
    if (/^sin\s+inc/i.test(s)) return 'Sin incidencias';
    return s;
  }

  // Grupos o agencias que se mencionan en el caption (SAME, Policía, etc.). Se conservan como detalle.
  const GRUPOS = /\b(same|polic[ií]a|pfa|gendarmer[ií]a|prefectura|bomberos|metropolitana|gcba|guardia urbana)\b/i;

  // Clasifica una línea de caption (no tipo, ni zona, ni la primera dirección).
  function clasificar(t) {
    const s = clean(t);
    if (!s) return 'vacio';
    if (actaOf(s)) return 'acta';
    if (/^sin\s+inc/i.test(s)) return 'sin';
    if (/secuestr|decomis|ocupaci/i.test(s)) return 'detalle';
    if (GRUPOS.test(s)) return 'grupo';
    const comentario = /\bno\b|visualiz|observ|se van|desplaz|eleven|paso|gente/i.test(s) || s.split(' ').length > 4;
    if (!comentario && (/vendedor|senegal|mantero|artesan|comercio|parrilla|puesto|ambulante/i.test(s) || esFoodTruck(s))) return 'infractor';
    if (/^\d{1,2}\s+de\s+[a-záéíóúñü]+(\s+de\s+\d{4})?\s+\d{1,5}[a-z]?$/i.test(s)) return 'direccion'; // "11 de septiembre 1900"
    if (/^(av\.?\s+)?\d{1,2}\s+de\s+[a-záéíóúñü]+\s+y\s+[a-záéíóúñü.\s]+$/i.test(s)) return 'direccion'; // "Av 9 de Julio y Lavalle"
    if (/^[a-záéíóúñü.\s]+?\s+\d{1,5}[a-z]?$/i.test(s)) return 'direccion';          // "Campana 200", "Av nazca 5"
    if (/^[a-záéíóúñü.'’\s]+?\s+y\s+[a-záéíóúñü.'’\s]+$/i.test(s)) return 'direccion';   // "Av Avellaneda y Nazca", "Juramento y O'Higgins"
    return 'comentario';
  }

  // "Relevamiento Avellaneda Av nazca 277 sin incidencia" → [tipo, zona, dirección, resultado]
  function partirLineaUnica(linea) {
    const s = clean(linea);
    const t = /^(re[lv]e[lv]amiento|secuestr[oó]|decomis[oó]|hoja de ruta|punto cr[oó]nico|patrulla|derivado)\b[\s,.;]*/i.exec(s);
    if (!t) return null;
    const tipo = tipoOf(t[1]);
    let resto = s.slice(t[0].length);
    // Zonas del corrector y las de la lista compartida (las más largas primero, para no cortar "Parque Patricios" en "Parque").
    const zonasCompartidas = Object.keys(COMPARTIDO.sinDireccion).map((n) => ({ name: n }));
    const z = [...ZONAS, ...zonasCompartidas].sort((a, b) => b.name.length - a.name.length)
      .find((x) => sinAcentos(resto).startsWith(sinAcentos(x.name)));
    // Sin zona en la misma línea: "Relevamiento Lisandro de la Torre 2233" → tipo + dirección (la zona queda vacía).
    if (!z) {
      const conSin = /^(.*?\d[^\s]*)\s+(sin\s+inc.*)$/i.exec(resto);
      if (conSin) return [tipo, clean(conSin[1]), 'Sin incidencias'];
      if (/\d/.test(resto) || /\s+y\s+/i.test(resto)) return [tipo, clean(resto)];
      return null;
    }
    resto = resto.slice(z.name.length).replace(/^[\s,.;]*/, '');
    // Si la zona y la calle se llaman igual (Florida 143), la dirección lleva el nombre de la zona
    const conNombre = (d) => (/^\d/.test(d) ? z.name + ' ' + d : d);
    const r = /^(.*?\d[^\s]*)\s+(sin\s+inc.*)$/i.exec(resto);
    if (r) return [tipo, z.name, conNombre(clean(r[1])), 'Sin incidencias'];
    if (/\d/.test(resto)) return [tipo, z.name, conNombre(clean(resto))];
    return null;
  }

  // ---------- Parser ----------
  function parse(text) {
    const entries = [];
    let cur = null;
    for (const raw of String(text).split(/\r?\n/)) {
      const c = clean(raw);
      const m = HEAD_RE.exec(c);
      if (m) {
        const after = c.slice(m[0].length);
        const colon = after.indexOf(': ');
        cur = {
          raw: [raw], rest: [], stamp: m[1],
          sender: colon >= 0 ? after.slice(0, colon) : null,
          body: colon >= 0 ? after.slice(colon + 2) : after,
          system: colon < 0
        };
        entries.push(cur);
      } else if (cur) {
        cur.rest.push(raw);
      } else {
        entries.push({ raw: [raw], rest: [], pre: true });
      }
    }
    return entries;
  }

  // ---------- Transformación de una incidencia ----------
  // Devuelve { status: 'ok', mensajes: [[lineas...], ...], cambios: [...] }
  //        | { status: 'borrar', motivo }
  //        | { status: 'revisar', motivo }
  // Dirección por defecto de una zona (compartido/calles.js), comparando sin tildes ni mayúsculas.
  function sinDireccionDe(zona) {
    const mapa = COMPARTIDO.sinDireccion;
    const k = Object.keys(mapa).find((z) => sinAcentos(z) === sinAcentos(zona));
    return k ? mapa[k] : null;
  }

  // Un acta ("As 17609", "AS/35380", "As: 00060658") puede venir en cualquier parte de una línea, en cualquier zona.
  // "As 17609", "AS/17609", "As: 00060658", "Acta 17609" (no "AC": eso es otra cosa).
  const RE_ACTA_EN_LINEA = /\b(?:a\s*\/?\s*s\s*[:\/]?\s*|acta(?:\s+de\s+secuestro)?:?\s*)(\d{4,})\b/i;
  const RE_PALABRA_ACTA = /^(?:a\s*\/?\s*s|acta(?:\s+de\s+secuestro)?:?)\s*[:\/]?\s*$/i;
  // Si el acta va junto a otro texto, se separa como línea propia (el resto queda como línea aparte).
  // Si "As" o "Acta" está en una línea y el número en la siguiente, se unen.
  function separarActas(lineas) {
    const out = [];
    for (let k = 0; k < lineas.length; k++) {
      const texto = clean(lineas[k]);
      const sig = lineas[k + 1] !== undefined ? clean(lineas[k + 1]) : '';
      if (RE_PALABRA_ACTA.test(texto) && /^\d{4,}$/.test(sig)) { out.push('AS' + sig); k++; continue; }
      const m = RE_ACTA_EN_LINEA.exec(texto);
      if (!m) { out.push(lineas[k]); continue; }
      const antes = texto.slice(0, m.index);
      const despues = texto.slice(m.index + m[0].length);
      const resto = clean(antes + ' ' + despues);
      if (resto) out.push(resto);
      out.push('AS' + m[1]);
    }
    return out;
  }

  // "Pasteur 393 (esq. Corrientes)" → "Pasteur 393": el cruce no forma parte de la dirección.
  // Si la calle no tiene altura ("Av. 9 de Julio esquina Lavalle"), el cruce pasa a ser una intersección: "Av. 9 de Julio y Lavalle".
  const quitarEsquina = (l) => {
    const s = clean(l).replace(/\s*\((?:esq\.?|esquina)[^)]*\)\s*$/i, '').replace(/(\d)\.$/, '$1'); // "2233." → "2233"
    const m = /^(.*?)\s+(?:esq\.?|esquina)\s+(.*)$/i.exec(s);
    if (!m) return s;
    if (/\d{1,5}[a-z]?$/i.test(m[1])) return m[1]; // tiene altura: se saca el cruce
    return m[1] + ' y ' + m[2].replace(/\.$/, '');
  };

  // "Av. Pres. Fig. Alcorta 2151 se visualiza manteros..." → dirección "Av. Figueroa Alcorta 2151" y el resto como comentario.
  const RE_FIG_ABREV = /^(?:av\.?\s*)?(?:pres\.?\s*)?fig(?:ueroa|\.)?\s*\.?\s*alcorta\s+(\d{1,5}[a-z]?)\b\s*(.*)$/i;
  function separarDireccionesAbreviadas(lineas) {
    const out = [];
    for (const l of lineas) {
      const m = RE_FIG_ABREV.exec(clean(l));
      if (!m) { out.push(l); continue; }
      out.push('Av Figueroa Alcorta ' + m[1]);
      if (clean(m[2])) out.push(m[2]);
    }
    return out;
  }

  // Detalles válidos en OFICIO (secuestros y disuasión) según el desplegable de Urbetrack. Lo demás → PUESTO DE VENTA AMBULANTE.
  const DETALLES_OFICIO = ['ARTESANO', 'COMERCIO', 'COMIDA ARTESANAL', 'FOOD TRUCK', 'MANTERO', 'PUESTO DE VENTA AMBULANTE'];

  // SECUESTRO acepta además PARRILLA. EVENTO – DISUASIÓN no tiene COMERCIO.
  const DETALLES_SECUESTRO = [...DETALLES_OFICIO, 'PARRILLA'];
  // DERIVADO: a quién se deriva, según el desplegable de Urbetrack. Lo demás → OTROS.
  const destinoDerivado = (t) => /\bferias?\b/i.test(t) ? 'FERIAS' : /higiene/i.test(t) ? 'HIGIENE' : /ordenamiento/i.test(t) ? 'ORDENAMIENTO' : 'OTROS';

  function corregirIncidencia(cap, tipoArchivo) {
    const textoOriginal = cap.join(' ');
    // Número de reclamo ("Reclamo: S01246129/26"): va en el número de orden SAP.
    let numeroReclamo = (/\b(S\d{5,}\/\d{2})\b/i.exec(cap[0] || '') || [])[1] || '';
    cap = separarActas(separarDireccionesAbreviadas(cap.map(quitarEsquina))).map((l) => clean(l).replace(/^[,;]\s*|\s*[,;]$/g, '').replace(/(\d+)\s*[-–]\s*\d+[a-z]?$/, (_, a) => String(Number(a) + 1)));
    // "Avellaneda 10A" → "Avellaneda" (la comisaría no se carga)
    cap = cap.map(COMPARTIDO.sinComisaria).filter(Boolean);
    if (!cap.length) return { status: 'revisar', motivo: 'formato incompleto' };
    // "Interior parque altura Mercedes 4000" → "Mercedes 4000"
    cap = cap.flatMap(COMPARTIDO.lineaConAltura).filter(Boolean);
    // "Florida al 50" → "Florida 50" (la calle se llama como la zona)
    cap = COMPARTIDO.lineasCalleZona(cap).flatMap((l) => {
      // "Florida 50, mantero": la dirección en una línea y lo demás en otra
      const m = /^((?:florida|avellaneda) \d{1,5})[\s,.;:-]+(?!y\s|de\s)([a-záéíóúñ\d].*)$/i.exec(l);
      return m ? [m[1], m[2]] : [l];
    });
    // Pedido de reclamo reenviado, sin la palabra "Reclamo": se lee el número y la dirección.
    const pedido = !cap.some((l) => tipoOf(l)) ? COMPARTIDO.pedidoDeReclamo(cap.join('\n')) : null;
    if (pedido) { numeroReclamo = pedido.numero; cap = ['Reclamo', pedido.direccion].filter(Boolean); }
    // Sin palabra de tipo pero con acta: es un secuestro.
    if (!tipoOf(cap[0]) && cap.some((l) => RE_ACTA_EN_LINEA.test(clean(l)))) cap = ['Secuestro', ...cap];
    // Todo en una sola línea: "Relevamiento Avellaneda Av nazca 277 sin incidencia"
    const separada = partirLineaUnica(cap[0]);
    if (separada) cap = [...separada, ...cap.slice(1)];
    let tipo = tipoOf(cap[0]);
    if (!tipo) return { status: 'revisar', motivo: 'tipo de incidencia no reconocido' };
    // Dice "Relevamiento" arriba y la disuasión en el relato: es una disuasión.
    if (tipo === 'Relevamiento' && COMPARTIDO.hayDisuasion(cap.join(' '))) tipo = 'Disuasión';
    if (cap.length < 2) return { status: 'revisar', motivo: 'formato incompleto' };

    // "Cuenca 430 sin incidencias" en una sola línea: separar la dirección del resultado
    cap = cap.flatMap((l) => {
      const m = /^(.*\d.*?)\s+(sin\s+inc.*)$/i.exec(l);
      return m ? [m[1], 'Sin incidencias'] : [l];
    });

    // Si la segunda línea es el acta ("As 17609") o una dirección, el mensaje no trae línea de zona.
    const hayZona = cap[1] !== undefined && !actaOf(cap[1]) && clasificar(cap[1]) !== 'direccion';
    let zona = hayZona ? zonaOf(cap[1]) : '';
    // Cafecito es un evento: un relevamiento ahí sale como Evento – Relevamiento – Sin incidencias.
    if (sinAcentos(zona) === 'cafecito' && tipo === 'Relevamiento') tipo = 'Evento';
    // Chat de eventos o de maratones: un relevamiento sale como Evento – Relevamiento – Sin incidencias.
    if ((tipoArchivo === 'maraton' || tipoArchivo === 'evento') && tipo === 'Relevamiento') tipo = 'Evento';
    const cambios = [];
    let i = hayZona ? 2 : 1;
    let direccion = '';
    if (cap[i] !== undefined && clasificar(cap[i]) === 'direccion') { direccion = clean(cap[i]); i++; }

    // Si no hay dirección clasificada, buscar la primera línea que se parezca a una dirección (con calle y número)
    if (!direccion && cap[i] !== undefined) {
      let lineaDir = cap[i];
      // Si hay múltiples direcciones separadas por "/" o "y", tomar solo la primera
      lineaDir = lineaDir.split(/\s*\/\s*/)[0].split(/\s+y\s+/)[0];
      if (/av\.?|avenida|calle\b/.test(lineaDir.toLowerCase()) && /\d{3,}/.test(lineaDir)) {
        direccion = clean(lineaDir);
        i++;
      }
    }

    // Revisar líneas siguientes buscando dirección si no estaba en el lugar esperado
    const resto = cap.slice(i);
    // "La Rural" tiene sus propias reglas; otras zonas "rurales" usan las de Cerviño.
    const claveRegla = /^la rural$/i.test(zona) ? 'La Rural' : (/rural/i.test(zona) ? 'Cerviño' : zona);
    // Correcciones compartidas con SISEP (compartido/calles.js) + las propias de cada zona.
    const corrComp = COMPARTIDO.correcciones;
    const reglas = [...corrComp.filter((c) => c.zona === '*' || sinAcentos(c.zona) === sinAcentos(claveRegla)), ...(REGLAS_DIRECCION[claveRegla] || [])];
    // Sin dirección, una línea de texto que coincide con una regla de la zona es la dirección
    // ("Lima oeste", "Centro de trasbordo", "Metrobús Brasil"). Se toma y no queda como comentario.
    const pista = !direccion ? resto.map(clean).find((l) => clasificar(l) === 'comentario' && reglas.some((r) => r.re.test(l))) : undefined;
    if (pista) direccion = pista;
    // "Recorrida por Av Rivadavia, Rivadavia y J.l. suares, Montiel." → se toma la primera intersección.
    const recorrida = resto.map(clean).find((l) => /^recorrida\b/i.test(l));
    if (recorrida && !direccion) {
      const seg = recorrida.replace(/^recorrida\s+por\s+/i, '').split(',').map(clean).find((s) => / y /i.test(s));
      if (seg) direccion = seg;
    }
    // "Plazoleta del Obelisco" sin calle: se carga como Corrientes y Cerrito, tomada como zona Corrientes Cultural.
    const plazaLinea = !direccion ? resto.map(clean).find((l) => /\bplazoleta\b/i.test(l)) : undefined;
    if (plazaLinea) {
      cambios.push({ tipo: 'plazoleta: zona y dirección', de: plazaLinea, a: 'Corrientes Cultural · Corrientes y Cerrito' });
      zona = 'Corrientes Cultural';
      direccion = 'Corrientes y Cerrito';
    }
    let acts = [], detalles = [], infra = null, tieneSin = false;
    for (let l of resto) {
      // A quién se disuadió, aunque venga en una frase larga ("Disuacion de vendedor de jugos, se pone agresivo").
      if (tipo === 'Disuasión' && clasificar(l) === 'comentario' && COMPARTIDO.hayDisuasion(l) && (/vendedor|senegal|mantero|artesan|comercio|parrilla|puesto|ambulante/i.test(l) || esFoodTruck(l))) infra = infra || infractorOf(l);
      if (pista && clean(l) === pista) continue;
      if (recorrida && clean(l) === recorrida) continue;
      if (plazaLinea && clean(l) === plazaLinea) continue;
      const k = clasificar(l);
      if (k === 'acta') acts.push(actaOf(l));
      else if (k === 'sin') tieneSin = true;
      else if (k === 'detalle') detalles.push(fixTypos(l));
      else if (k === 'grupo') detalles.push(GRUPOS.exec(l)[1].toUpperCase()); // SAME, POLICIA, etc.: se conserva
      else if (k === 'infractor') infra = infra || infractorOf(l);
      else if (k === 'direccion' && !direccion) direccion = clean(l);
      else if (k === 'comentario') cambios.push({ tipo: 'comentario borrado', de: clean(l) });
    }

    // Reglas de dirección por zona
    let reglaCambio = false; // una regla fijó la altura (ej. tope 1700): no se le suma uno
    for (const r of reglas) {
      const m = r.re.exec(direccion);
      if (!m) continue;
      const antes = direccion;
      direccion = r.to !== undefined ? r.to : direccion.replace(m[0], r.fn(m));
      if (direccion !== antes) {
        // Solo cuenta si la regla cambió la altura (no un nombre): "Mitre 2700" → "Bartolomé Mitre 2700" sigue sumando uno.
        const numAntes = (/(\d+)[a-z]?$/i.exec(antes) || [])[1], numDespues = (/(\d+)[a-z]?$/i.exec(direccion) || [])[1];
        if (numAntes !== numDespues) reglaCambio = true;
        cambios.push({ tipo: 'dirección', de: antes, a: direccion });
      }
    }

    // Si la dirección repite el tipo o la zona ("Relevamiento Florida 716"), se quita
    direccion = direccion.replace(/^(re[lv]e[lv]amiento|secuestr\w*|decomis\w*|hoja de ruta|punto cr\w*)\s+/i, '');

    // Disuasión sin dirección: no se carga, en cualquier zona.
    if (!direccion && COMPARTIDO.descartarSinDireccion.some((r) => (r.zona === '*' || sinAcentos(r.zona) === sinAcentos(zona || '')) && r.re.test(cap.join(' ')))) return { status: 'borrar', motivo: 'disuasión sin dirección' };
    // Un aviso ("19:00 hs ...") no es una dirección: no se carga y no se le pone la por defecto de la zona.
    if (direccion && COMPARTIDO.esAviso(direccion)) return { status: 'borrar', motivo: 'aviso sin dirección' };
    if (!direccion) {
      if (tipo === 'Secuestro') return { status: 'borrar', motivo: 'secuestro sin dirección' };
      const fb = FALLBACK_SIN_DIRECCION[zona] || sinDireccionDe(zona);
      if (fb) {
        direccion = fb;
        cambios.push({ tipo: 'dirección (sin dirección)', de: '', a: direccion });
      } else {
        return { status: 'revisar', motivo: 'sin dirección y la zona no tiene regla' };
      }
    }

    // Textos que no se cargan nunca.
    if (COMPARTIDO.descartarTexto.some((r) => r.re.test(cap.join(' ')))) return { status: 'borrar', motivo: 'texto que no se carga' };
    // Dirección por texto de la zona (ej. Mataderos: "se recorre perímetro").
    const reglaTexto = COMPARTIDO.textoRegla.find((r) => sinAcentos(r.zona) === sinAcentos(zona || '') && r.re.test(cap.join(' ')));
    if (reglaTexto && reglaTexto.to !== direccion) { cambios.push({ tipo: 'texto por zona', de: direccion, a: reglaTexto.to }); direccion = reglaTexto.to; }

    // Normalizar nombre de calle y altura, y detectar tipeos
    const nd = normalizarDireccion(direccion, zona);
    if (nd.direccion !== direccion) cambios.push({ tipo: 'calle normalizada', de: direccion, a: nd.direccion });
    direccion = nd.direccion;
    // 11 de Septiembre termina en 2000 en el callejero: alturas mayores se cargan como 2000.
    const alturaMax = /^(11 de Septiembre)\s+(\d+)$/i.exec(direccion);
    if (alturaMax && Number(alturaMax[2]) > 2000) {
      const antes = direccion;
      direccion = alturaMax[1] + ' 2000';
      cambios.push({ tipo: 'altura mayor a 2000 (11 de Septiembre)', de: antes, a: direccion });
      reglaCambio = true;
    }
    // Altura que termina en 00: se suma una (3200 → 3201), igual que en SISEP. Las alturas fijadas por una regla no cambian.
    const alturaCero = /^(.*?\s)(\d{1,5})$/.exec(direccion);
    const esTope = COMPARTIDO.topes.some((re) => re.test(direccion));
    if (alturaCero && !reglaCambio && !esTope && Number(alturaCero[2]) > 0 && Number(alturaCero[2]) % 100 === 0) {
      const antes = direccion;
      direccion = alturaCero[1] + (Number(alturaCero[2]) + 1);
      cambios.push({ tipo: 'altura 00 → una más', de: antes, a: direccion });
    }
    const avisos = nd.avisos;

    if (!/\d/.test(direccion) && !/ y /i.test(direccion)) {
      return { status: 'revisar', motivo: 'dirección sin numeración ni intersección: "' + direccion + '"' };
    }

    if (tipo === 'Secuestro') {
      const actasValidas = acts.filter(Boolean);
      if (!actasValidas.length) return { status: 'borrar', motivo: 'secuestro sin número de acta' };
      const ultimo = DETALLES_SECUESTRO.includes(String(infra || '').toUpperCase()) ? infra : 'PUESTO DE VENTA AMBULANTE';
      if (ultimo !== infra) cambios.push({ tipo: 'infractor por defecto', de: infra || '', a: ultimo });
      const mensajes = actasValidas.map((a) => [tipo, zona, direccion, a, ...detalles, ultimo].filter((x) => x !== ''));
      return { status: 'ok', mensajes, cambios, zona, tipo, avisos, direccion };
    }

    // Eventos: Disuasión → Evento – Disuasión – infractor (MANTERO si no se nombra otro). Evento sin disuasión → Evento – Relevamiento – Sin incidencias.
    // Reclamo: categoría Reclamo, "Sin incidencias" como detalle. El número de reclamo va aparte (orden SAP).
    if (tipo === 'Reclamo') {
      const mensajes = [['Reclamo', zona, direccion, 'Sin incidencias'].filter((x) => x !== '')];
      return { status: 'ok', mensajes, cambios, zona, tipo, avisos, direccion, reclamo: numeroReclamo };
    }
    if (tipo === 'Disuasión' || tipo === 'Evento') {
      const validosEv = tipoArchivo === 'evento' ? DETALLES_OFICIO.filter((d) => d !== 'COMERCIO') : DETALLES_OFICIO;
      const ultimoEv = tipo !== 'Disuasión' ? 'Sin incidencias' : !infra ? 'MANTERO' : validosEv.includes(infra) ? infra : 'PUESTO DE VENTA AMBULANTE';
      // Disuasión fuera de un chat de eventos (Avellaneda, otros polígonos) es OFICIO – Disuasión – infractor.
      if (tipo === 'Disuasión' && tipoArchivo !== 'evento' && tipoArchivo !== 'futbol') {
        // Detalles válidos con OFICIO – DISUASIÓN (desplegable de Urbetrack). Si el infractor no está en la lista, PUESTO DE VENTA AMBULANTE.
        const ultimoOficio = DETALLES_OFICIO.includes(String(infra || '').toUpperCase()) ? infra : 'PUESTO DE VENTA AMBULANTE';
        const mensajes = [['Disuasión', zona, direccion, ultimoOficio].filter((x) => x !== '')];
        return { status: 'ok', mensajes, cambios, zona, tipo, avisos, direccion };
      }
      const clasifEv = tipo === 'Disuasión' ? 'Disuasión' : 'Relevamiento';
      const mensajes = [['Evento', zona, direccion, clasifEv, ultimoEv].filter((x) => x !== '')];
      return { status: 'ok', mensajes, cambios, zona, tipo, avisos, direccion };
    }

    // Sin secuestro, la subclasificación es siempre "Sin incidencias" (el infractor se descarta).
    if (infra) cambios.push({ tipo: 'infractor quitado (sin secuestro)', de: infra, a: 'Sin incidencias' });
    const ultimo = tipo === 'Derivado' ? destinoDerivado(textoOriginal) : 'Sin incidencias';
    const mensajes = [[tipo, zona, direccion, ...detalles, ultimo].filter((x) => x !== '')];
    return { status: 'ok', mensajes, cambios, zona, tipo, avisos, direccion };
  }

  // ---------- Filas para Urbetrack (mismo formato que el Excel de la página) ----------
  const COLUMNAS_URBETRACK = ['categoria', 'date', 'time', 'datetime', 'weekday', 'files', 'caption', 'grupo',
    'tipoServicio', 'detalleServicio', 'codigo', 'precinto', 'numeroOrdenSap', 'direccion', 'solicitante',
    'turno', 'contexto', 'punto', 'comentario', 'usarComentario', 'estado', 'observaciones'];
  const DIAS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function fechaDeStamp(stamp) {
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{4}), (\d{1,2}):(\d{2})(?::\d{2})?(?:\s?([ap])\.?\s?m\b)?/i.exec(stamp);
    if (!m) return null;
    let h = parseInt(m[4], 10);
    if (/p/i.test(m[6] || '') && h < 12) h += 12;
    if (/a/i.test(m[6] || '') && h === 12) h = 0;
    const dd = m[1].padStart(2, '0'), mm = m[2].padStart(2, '0');
    const fecha = dd + '/' + mm + '/' + m[3];
    const hh = String(h).padStart(2, '0');
    const dia = DIAS[new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])).getUTCDay()];
    return { date: fecha, time: h + ':' + m[5], datetime: fecha + ' ' + hh + ':' + m[5], weekday: dia };
  }

  // Turno según la fecha y hora del mensaje. SADOFE: desde el viernes a las 19 hasta el lunes a las 7 (igual que en SISEP).
  function turnoDe(f) {
    if (!f.date || !f.time) return 'DIURNO SADOFE';
    const [d, mo, y] = f.date.split('/').map(Number);
    const h = Number(f.time.split(':')[0]);
    const sadofe = COMPARTIDO.franjaSadofe(new Date(y, mo - 1, d, h));
    if (sadofe) return sadofe === 'diurno' ? 'DIURNO SADOFE' : 'NOCTURNO SADOFE';
    return h >= 19 || h < 7 ? 'TN SEMANA' : h < 13 ? 'TM SEMANA' : 'TT SEMANA';
  }

  function filaUrbetrack(e, m, archivo, direccion, reclamo, tipoArchivo) {
    const f = fechaDeStamp(e.stamp) || { date: '', time: '', datetime: '', weekday: '' };
    const tipo = m[0];
    const sec = tipo === 'Secuestro';
    const acta = sec ? (m.find((x) => /^AS\d+$/.test(x)) || '') : '';
    const evento = tipo === 'Evento';
    // Futbol: grupo siempre PARTIDO DE FUTBOL, tipoServicio según tipo (SECUESTRO, DISUASIÓN o RELEVAMIENTO), detalleServicio es el infractor o SIN INCIDENCIAS
    const esFutbol = tipoArchivo === 'futbol';
    const esEvento = tipoArchivo === 'evento';
    // Hoja de ruta, punto crónico y reclamo: la categoría va en el grupo, y el tipo de servicio queda en RELEVAMIENTO.
    // "Patrulla" no existe como grupo en Urbetrack (es un solicitante): va como RELEVAMIENTO.
    const especial = ['Hoja de ruta', 'Punto crónico', 'Reclamo'].includes(tipo);
    const derivado = tipo === 'Derivado' && !esFutbol && !esEvento;
    // Disuasión en un chat que no es de eventos: grupo OFICIO, tipo de servicio DISUASIÓN.
    const oficioDisuasion = tipo === 'Disuasión' && !esFutbol && !esEvento;
    const grupo = esFutbol ? 'PARTIDO DE FUTBOL' : esEvento ? 'EVENTO' : (sec || oficioDisuasion) ? 'OFICIO' : evento ? 'EVENTO' : derivado ? 'DERIVADO' : especial ? tipo.toUpperCase() : 'RELEVAMIENTO';
    const fila = {
      categoria: sec ? 'SECUESTRO' : 'CHECKPOINT',
      date: f.date, time: f.time, datetime: f.datetime, weekday: f.weekday,
      files: archivo ? [archivo] : [],
      caption: m.join('\n'),
      grupo,
      tipoServicio: sec ? 'SECUESTRO' : oficioDisuasion ? 'DISUASIÓN' : evento ? String(m[3]).toUpperCase() : derivado ? 'DERIVADO' : especial ? 'RELEVAMIENTO' : 'SIN INCIDENCIAS',
      detalleServicio: m[m.length - 1].toUpperCase(),
      codigo: acta,
      precinto: '', numeroOrdenSap: reclamo || '',
      direccion,
      solicitante: tipo === 'Patrulla' ? 'PATRULLA' : 'OPERATIVO',
      turno: turnoDe(f),
      contexto: 'RELEVAMIENTO ' + f.date + ' (sin aviso previo)',
      punto: '', comentario: '', usarComentario: '',
      estado: 'OK', observaciones: ''
    };
    return fila;
  }

  // ---------- Escritor de .xlsx mínimo (sin librerías) ----------
  const CRC_TABLA = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) crc = CRC_TABLA[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function escXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function zip(archivos) {
    const enc = new TextEncoder();
    const partes = [], central = [];
    let offset = 0;
    const fecha = ((2026 - 1980) << 9) | (11 << 5) | 22;
    for (const a of archivos) {
      const nombre = enc.encode(a.nombre), datos = enc.encode(a.texto);
      const crc = crc32(datos);
      const cab = new DataView(new ArrayBuffer(30));
      cab.setUint32(0, 0x04034b50, true); cab.setUint16(4, 20, true); cab.setUint16(6, 0x0800, true);
      cab.setUint16(8, 0, true); cab.setUint16(10, 0, true); cab.setUint16(12, fecha, true);
      cab.setUint32(14, crc, true); cab.setUint32(18, datos.length, true); cab.setUint32(22, datos.length, true);
      cab.setUint16(26, nombre.length, true); cab.setUint16(28, 0, true);
      partes.push(new Uint8Array(cab.buffer), nombre, datos);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true); cd.setUint16(10, 0, true); cd.setUint16(12, 0, true); cd.setUint16(14, fecha, true);
      cd.setUint32(16, crc, true); cd.setUint32(20, datos.length, true); cd.setUint32(24, datos.length, true);
      cd.setUint16(28, nombre.length, true); cd.setUint16(30, 0, true); cd.setUint16(32, 0, true);
      cd.setUint16(34, 0, true); cd.setUint16(36, 0, true); cd.setUint32(38, 0, true); cd.setUint32(42, offset, true);
      central.push(new Uint8Array(cd.buffer), nombre);
      offset += 30 + nombre.length + datos.length;
    }
    const cdTam = central.reduce((s, p) => s + p.length, 0);
    const fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
    fin.setUint32(12, cdTam, true); fin.setUint32(16, offset, true);
    const todo = [...partes, ...central, new Uint8Array(fin.buffer)];
    const total = todo.reduce((s, p) => s + p.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    for (const p of todo) { out.set(p, pos); pos += p.length; }
    return out;
  }
  function crearXlsx(columnas, filas, nombreHoja) {
    const col = (i) => (i < 26 ? '' : col(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
    const celda = (v, r, c) => (v === '' || v === undefined || v === null) ? '' :
      '<c r="' + col(c) + r + '" t="inlineStr"><is><t xml:space="preserve">' + escXml(v) + '</t></is></c>';
    let xmlFilas = '<row r="1">' + columnas.map((h, c) => celda(h, 1, c)).join('') + '</row>';
    filas.forEach((f, i) => {
      const r = i + 2;
      xmlFilas += '<row r="' + r + '">' + columnas.map((h, c) => celda(f[h], r, c)).join('') + '</row>';
    });
    const hoja = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + xmlFilas + '</sheetData></worksheet>';
    const libro = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="' + escXml(nombreHoja || 'Incidencias') + '" sheetId="1" r:id="rId1"/></sheets></workbook>';
    return zip([
      { nombre: '[Content_Types].xml', texto: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
      { nombre: '_rels/.rels', texto: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { nombre: 'xl/workbook.xml', texto: libro },
      { nombre: 'xl/_rels/workbook.xml.rels', texto: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
      { nombre: 'xl/worksheets/sheet1.xml', texto: hoja }
    ]);
  }

  // ---------- Unión de texto y foto ----------
  // La foto puede llegar hasta 5 minutos antes o después del texto del mismo remitente.
  // Si el texto no tiene foto y hay una foto libre (sin texto) dentro de esa ventana, se unen en un solo mensaje.
  const VENTANA_TEXTO_FOTO_MS = 5 * 60 * 1000;
  const esMedio = (e) => /\(archivo adjunto\)\s*$/i.test(e.body) || /^<Multimedia omitido>/i.test(e.body) || /^IMG-/i.test(e.body);
  const esIncidenciaTexto = (e) => !e.pre && !e.system && !esMedio(e)
    && /^(re[lv]e[lv]amiento|secuestr|decomis|hoja|punto|patrulla|derivad|disu|evento|reclamo)/i.test(clean(e.body));
  function momento(e) {
    const f = fechaDeStamp(e.stamp);
    if (!f) return NaN;
    const [d, mo, y] = f.date.split('/').map(Number);
    const [h, mi] = f.time.split(':').map(Number);
    return new Date(y, mo - 1, d, h, mi).getTime();
  }
  function unirTextoConFoto(entries) {
    const fotosLibres = entries.filter((e) => !e.pre && !e.system && esMedio(e) && e.rest.map(clean).filter(Boolean).length === 0);
    const usadas = new Set(), quitar = new Set();
    for (const t of entries) {
      if (!esIncidenciaTexto(t)) continue;
      const tt = momento(t);
      let mejor = null, mejorDist = Infinity;
      for (const f of fotosLibres) {
        if (usadas.has(f) || f.sender !== t.sender) continue;
        const dist = Math.abs(momento(f) - tt);
        if (dist <= VENTANA_TEXTO_FOTO_MS && dist < mejorDist) { mejor = f; mejorDist = dist; }
      }
      if (!mejor) continue;
      usadas.add(mejor); quitar.add(t);
      mejor.rest = [t.body, ...t.rest]; // el texto pasa a ser el pie de la foto
    }
    return entries.filter((e) => !quitar.has(e));
  }

  // ---------- Transformación del chat completo ----------
  function transformar(text, tipoArchivo) {
    text = COMPARTIDO.textoSectores(text);
    const entries = unirTextoConFoto(parse(text));
    const out = [];
    const log = [];      // cambios y borrados
    const revisar = [];  // dudas
    const direcciones = []; // direcciones de las incidencias corregidas (para verificar con USIG)
    const registros = [];   // filas para el Excel de Urbetrack
    let stats = { mensajes: entries.length, incidencias: 0, corregidas: 0, borradas: 0, revisar: 0 };

    for (const e of entries) {
      if (e.pre || e.system) { out.push(...e.raw, ...e.rest); continue; }
      const medio = /\(archivo adjunto\)\s*$/i.test(e.body) || /^<Multimedia omitido>/i.test(e.body) || /^IMG-/i.test(e.body);

      if (medio) {
        const cap = e.rest.map(clean).filter(Boolean);
        if (!cap.length) { out.push(...e.raw, ...e.rest); continue; } // foto sin texto: se mantiene
        stats.incidencias++;
        const res = corregirIncidencia(cap, tipoArchivo);
        // Foto con texto que no es una incidencia (ej. comentarios de la brigada): se borra
        if (res.status === 'revisar' && /tipo de incidencia no reconocido/.test(res.motivo)) {
          stats.borradas++;
          log.push({ hora: e.stamp, accion: 'borrado', original: cap.join(' / '), motivo: 'foto con texto que no es incidencia' });
          continue;
        }
        if (res.status === 'revisar') {
          stats.revisar++;
          revisar.push({ hora: e.stamp, original: cap.join(' / '), motivo: res.motivo });
          out.push(...e.raw, ...e.rest);
          continue;
        }
        if (res.status === 'borrar') {
          stats.borradas++;
          log.push({ hora: e.stamp, accion: 'borrado', original: cap.join(' / '), motivo: res.motivo });
          continue;
        }
        stats.corregidas++;
        for (const m of res.mensajes) direcciones.push({ hora: e.stamp, direccion: res.direccion });
        const archivo = (/(IMG-[^\s]+?\.\w+)/i.exec(e.body) || [])[1] || '';
        for (const m of res.mensajes) {
          const fila = filaUrbetrack(e, m, archivo, res.direccion, res.reclamo, tipoArchivo);
          const ult = registros[registros.length - 1];
          // Igual que la página original: la foto y su copia "<Multimedia omitido>" son una sola fila
          if (ult && ult.caption === fila.caption) {
            if (archivo && !ult.files.includes(archivo)) ult.files.push(archivo);
          } else {
            registros.push(fila);
          }
        }
        for (const av of res.avisos || []) {
          // Un tipeo corregido se considera bien hecho: queda en "Cambios y borrados", no en "Para revisar".
          if (/^tipeo corregido/i.test(av)) continue;
          stats.revisar++;
          revisar.push({ hora: e.stamp, original: res.mensajes[0].join(' / '), motivo: av });
        }
        const cabecera = e.stamp + ' - ' + e.sender + ': ' + e.body;
        const cambiado = res.mensajes.length > 1 || res.mensajes[0].join('\n') !== cap.join('\n') || res.cambios.length > 0;
        for (const m of res.mensajes) {
          out.push(cabecera);
          out.push(...m);
        }
        if (cambiado) {
          log.push({
            hora: e.stamp, accion: res.mensajes.length > 1 ? 'separado en ' + res.mensajes.length + ' actas' : 'corregido',
            original: cap.join(' / '), nuevo: res.mensajes.map((m) => m.join(' / ')).join(' || '),
            cambios: res.cambios.map((c) => (c.tipo + ': ' + (c.de || '') + (c.a ? ' → ' + c.a : '')).trim())
          });
        }
        continue;
      }

      // Mensaje de texto sin foto
      const cuerpo = [e.body, ...e.rest].map(clean).filter(Boolean);
      if (/^Se eliminó este mensaje/i.test(e.body)) {
        log.push({ hora: e.stamp, accion: 'borrado', original: e.body, motivo: 'mensaje eliminado' });
        continue;
      }
      if (cuerpo.length && tipoOf(cuerpo[0]) && /^(re[lv]e[lv]amiento|secuestr|decomis|hoja|punto|patrulla|derivad|disuasi|evento|reclamo)/i.test(cuerpo[0])) {
        stats.revisar++;
        revisar.push({ hora: e.stamp, original: cuerpo.join(' / '), motivo: 'incidencia sin foto: se mantiene' });
        out.push(...e.raw, ...e.rest);
        continue;
      }
      log.push({ hora: e.stamp, accion: 'borrado', original: cuerpo.join(' / ').slice(0, 120), motivo: 'texto sin foto que no es incidencia' });
    }

    return { texto: out.join('\n'), log, revisar, stats, direcciones, registros };
  }

  // Convierte un texto editado a mano (líneas separadas por " / " o por salto de línea) en filas del Excel.
  function filaDesdeTexto(texto, stamp, tipoArchivo) {
    const cap = String(texto || '').split(/\s+\/\s+|\n/).map(clean).filter(Boolean);
    const res = corregirIncidencia(cap, tipoArchivo);
    if (res.status !== 'ok') return { error: res.motivo || 'no se pudo convertir' };
    const e = { stamp: stamp || '', sender: '', rest: [] };
    return { filas: res.mensajes.map((m) => filaUrbetrack(e, m, '', res.direccion, res.reclamo, tipoArchivo)) };
  }

  const api = { transformar, filaDesdeTexto, corregirIncidencia, parse, clasificar, normalizarDireccion, normalizarNombre, registrarCalle, esVerificada, crearXlsx, COLUMNAS_URBETRACK, INFRACTORES, ZONAS, CALLES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UrbeTransform = api;
})(typeof window !== 'undefined' ? window : globalThis);
