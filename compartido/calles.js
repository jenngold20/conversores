// Datos compartidos por el conversor de SISEP y el corrector de Urbetrack.
// Un cambio acá vale para las dos herramientas. Lo que cada una descarga (JSON, chat, Excel) queda en su propio archivo.
(function (root) {
  'use strict';

  // Dirección que se carga cuando una fila no tiene ninguna (y también para "interior del parque"), por zona.
  // Las zonas con reglas propias en cada herramienta (Corrientes Cultural, Avellaneda, Mataderos) no están acá.
  const SIN_DIRECCION = {
    'Once': 'Pueyrredón y Bartolomé Mitre',
    'Liniers': 'Rivadavia y José León Suárez',
    'Constitución': 'Brasil 1100',
    'Corrientes Cultural': 'Corrientes y Cerrito',
    // Mismas direcciones por zona que usaba Urbetrack (antes en su propio archivo).
    'Mataderos': 'Lisandro de la Torre 2250',
    'Plaza Francia': 'Junín 1750',
    'Avellaneda': 'Avellaneda y Nazca',
    'Parque Chacabuco': 'Asamblea y Emilio Mitre',
    'San Telmo': 'Defensa 1080',
    'Caminito': 'Pedro de Mendoza 1899',
    'Retiro': 'Ramos Mejía 1430',
    'Florida': 'Av Corrientes y Florida',
    'Parque Centenario': 'Leopoldo Marechal y Franklin',
    'Parque Chacabuco': 'Asamblea y Emilio Mitre',
    'Parque Patricios': 'Monteagudo y Patagones',
    'Parque Saavedra': 'García del Río y Conde',
    'Parque Mugica': 'Alberto Gerchunoff 6000',
    'Parque Mujica': 'Alberto Gerchunoff 6000', // mismo parque, nombre de la lista de SISEP
    // Supuestos a revisar (no vienen de un dato confirmado):
    'Boulevard Cerviño': 'Av Sarmiento 2601',
    'Plaza Serrano': 'Honduras y Costa Rica',
    'Obelisco': 'Av Corrientes y 9 de Julio',
    'Teatros': 'Corrientes y Callao',
    'Plaza Arenales': 'Mercedes 4001', // la de Villa Devoto (Mercedes 4000, más uno)
    'Parque Rivadavia': 'Av Rivadavia 4900',
    'Parque Los Andes': 'Guzmán y Jorge Newbery',
    'Pellegrini': 'Pellegrini y Av Corrientes',
    'Barrio Chino': 'Arribeños y Juramento',
    'Parque 3 de Febrero': 'Infanta Isabel 400',
  };

  // "Interior del parque" se reemplaza por la dirección de la zona (si la zona está en la lista).
  const INTERIOR = Object.keys(SIN_DIRECCION).map((zona) => ({
    zona, re: /interior del parque/i, to: SIN_DIRECCION[zona], nota: 'interior del parque → ' + SIN_DIRECCION[zona],
  }));

  // SISEP busca calle y altura y puede no encontrar un cruce. Altura más cercana a cada esquina, según USIG.
  // Solo la usa SISEP (campo direccionAlt del JSON); Urbetrack sigue con el cruce.
  const ALTURA_DE_CRUCE = {
    'leopoldo marechal y franklin': 'Leopoldo Marechal 900',
    'asamblea y emilio mitre': 'Asamblea 999',
    'monteagudo y patagones': 'Monteagudo 101',
    'pueyrredon y bartolome mitre': 'Bartolomé Mitre 2770',
    'rivadavia y pueyrredon': 'Pueyrredón 8',
    'rivadavia y jose leon suarez': 'Rivadavia 11601',
    'corrientes y cerrito': 'Cerrito 408',
    'corrientes y florida': 'Corrientes 602',
    'corrientes y callao': 'Callao 374',
    'pellegrini y corrientes': 'Corrientes 985',
    'corrientes y 9 de julio': 'Corrientes 985',
    'avellaneda y nazca': 'Nazca 501',
    'garcia del rio y conde': 'Conde 3811',
    'arenales y ayacucho': 'Ayacucho 1202',
    'guzman y jorge newbery': 'Jorge Newbery 4218',
    'arribenos y juramento': 'Juramento 1695',
    'honduras y costa rica': 'Honduras 5001', // ese cruce no existe (son paralelas): la plaza, por Honduras
  };
  const claveCruce = (d) => String(d || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\b(av|avda|avenida)\b\.?\s*/g, '').replace(/\s+/g, ' ').trim();

  // Food truck, escrito como sea: "foodtruck", "food-truck", "foot truck", "fud trak", "truck", "camión de comida".
  const RE_FOOD_TRUCK = new RegExp('\\bf(?:o{1,3}|u{1,2}|ou)[dt]s?[\\s._/-]*t(?:r+[aeiou]{1,2}[ckqg]{0,3}|u[ck]{1,2})s?\\b'
    + '|\\btr(?:u|o)(?:ck|kc|k)s?\\b|\\bfoods?\\b|\\b(?:cami[oó]n(?:es|cito|citos)?|tr[aá]ilers?)\\s+(?:de|con)\\s+comidas?\\b', 'i');

  // Comisaría escrita junto a la zona o sola ("Avellaneda 10A", "7C", "Comisaría Vecinal 10 A"): no es una dirección ni sirve
  // para la carga. Son de la 1 a la 15, con letra de la A a la F. "de 9 a 13" y "casa 7A" no se tocan.
  const RE_COMISARIA = /(?:^|[\s,;.:(\/-]+)(?:comisar[ií]a|com[ií]s?\.|cr[ií]a\.?)\s*(?:vecinal|comunal)?\s*(?:n[°º]\s*)?(?:1[0-5]|[1-9])(?:\s?[°ºª])?(?:\s?-?\s?[a-f])?(?![\wáéíóúñ])\)?/gi;
  const RE_COMISARIA_SOLA = /(^|[\s,;.:(\/-]+)(?:1[0-5]|[1-9])(?:[°ºª]?-?[a-f](?![\wáéíóúñ])|\s-?\s?[a-f](?=\s*[.,;)]*\s*$))\)?/gi;
  const RE_NO_COMISARIA = /(?:manzana|mz[an]*|casa|piso|d(?:e?p?to|epartamento)|lote|local|puesto|torre|block|n[°º]|nro)\.?\s*$/i;
  function sinComisaria(linea) {
    const s = String(linea || '');
    const r = s.replace(RE_COMISARIA, ' ').replace(RE_COMISARIA_SOLA, (m, antes, pos, todo) => (RE_NO_COMISARIA.test(todo.slice(0, pos)) ? m : ' '));
    return r === s ? s : r.replace(/\s+/g, ' ').replace(/^[\s,;.:\/-]+|[\s,;:\/-]+$/g, '');
  }

  // Dirección escrita con "altura" o desde el interior de un parque: "Interior parque altura Mercedes 4000" → "Mercedes 4000",
  // "Av Rivadavia altura 4000" → "Av Rivadavia 4000". Devuelve las líneas: la dirección y, si hay, lo que sigue.
  const LETRA = "[a-záéíóúüñ.']";
  const RE_ALTURA_CALLE = new RegExp('\\baltura\\s+(?:del?\\s+)?(?:la\\s+)?(?:calle\\s+)?(?!del?\\s+\\d|m[aá]x|m[ií]n|aprox)(' + LETRA + '+(?:\\s+' + LETRA + '+){0,4}\\s+\\d{2,5})\\b\\s*[.,;:-]*\\s*(.*)$', 'i');
  const RE_CALLE_ALTURA = new RegExp('^(' + LETRA + '+(?:\\s+' + LETRA + '+){0,5}?)\\s+(?:a\\s+la\\s+)?altura\\s+(?:del?\\s+)?(\\d{2,5})\\b\\s*[.,;:-]*\\s*(.*)$', 'i');
  const RE_INTERIOR = new RegExp('^(?:en\\s+)?(?:el\\s+)?interior\\s+(?:del?\\s+)?(?:la\\s+)?(?:parque|plaza)\\s+(?=' + LETRA + '+(?:\\s+' + LETRA + '+){0,4}\\s+\\d{2,5}$)', 'i');
  // Dirección y relato en el mismo renglón: "Sara Beatriz Fernández 69 se disuade a vendedores con mantas" → dos líneas.
  const RE_DIR_Y_RELATO = new RegExp('^((?!(?:se|no|hay|sin|con|en|personal|m[oó]vil|comisar[ií]a|comuna|oficial|inspector|acta|as|ai)\\s)(?:\\d{1,2}\\s+de\\s+)?' + LETRA + '+(?:\\s+(?!(?:comisar[ií]a|comuna|m[oó]vil|acta|manzana|casa|local|puesto)\\s)' + LETRA + '+){0,5}\\s+(?:al\\s+)?\\d{1,5})\\s*[.,;:-]*\\s+((?:se|no\\s+se|no\\s+hay|hay|donde)\\s+[a-záéíóúñ].*)$', 'i');
  function lineaConAltura(linea) {
    const s = String(linea || '').trim();
    let m = RE_DIR_Y_RELATO.exec(s);
    if (m) return [...lineaConAltura(m[1]), m[2]];
    m = RE_ALTURA_CALLE.exec(s);
    if (m) return [m[1], m[2]].filter(Boolean);
    m = RE_CALLE_ALTURA.exec(s);
    if (m) return [m[1].replace(/^(?:en\s+)?(?:el\s+)?interior\s+(?:del?\s+)?(?:la\s+)?(?:parque|plaza)\s+/i, '') + ' ' + m[2], m[3]].filter(Boolean);
    return [s.replace(RE_INTERIOR, '')];
  }

  // Calles que se llaman igual que una zona (Florida, Avellaneda): con un número o un cruce es la calle, no la zona.
  // "Florida al 50", "Calle Florida N° 50", "Florida a la altura del 50", "Florida 50/100", "Florida del 50 al 100" → "Florida 50".
  // Con el número en la línea de abajo ("Florida" + "al 550") se unen. "Florida 25 de Mayo 300" no se toca.
  const RE_CALLE_ZONA = new RegExp('(?:\\b(?:la\\s+)?(?:calle|peatonal)\\s+)*\\b(florida|avellaneda)\\b(?:\\s*[.,:;]\\s*|\\s+)'
    + '(?:(?:a\\s+la\\s+)?altura\\s+(?:del?\\s+|al\\s+)?|al\\s+|del\\s+|(?:n[°º]|nro\\.?|n[uú]mero)\\s*)?'
    + '(\\d{1,5})(?![\\wáéíóúñ°º:])(?!\\s+de\\s+[a-z])(?:\\s*(?:\\/|\\by\\b|\\bal\\b)\\s*\\d{1,5}(?![\\w:]))?', 'i');
  const RE_SOLO_CALLE_ZONA = /^(?:(?:calle|peatonal)\s+)?(?:florida|avellaneda)$/i;
  function lineasCalleZona(lineas) {
    const out = [];
    for (let i = 0; i < lineas.length; i++) {
      let l = String(lineas[i] || '').trim();
      const sig = String(lineas[i + 1] || '').trim();
      if (RE_SOLO_CALLE_ZONA.test(l) && /^(?:(?:a\s+la\s+)?altura\s+(?:del?\s+)?|al\s+|n[°º]\s*)?\d{2,4}$/i.test(sig)) { l += ' ' + sig; i++; }
      // "Florida esq. Lavalle", "Florida entre Lavalle y Tucumán" → "Florida y Lavalle"
      const cruce = /^(?:(?:calle|peatonal)\s+)?(florida|avellaneda)\s+(?:esq\.?|esquina|entre|e\/)\s*([a-záéíóúüñ][a-záéíóúüñ.'\s]*?)(?:\s+(?:y|e)\s+[a-záéíóúüñ.'\s]+)?$/i.exec(l);
      out.push(cruce ? cruce[1] + ' y ' + cruce[2] : l.replace(RE_CALLE_ZONA, '$1 $2'));
    }
    return out;
  }
  // ¿Lo que sigue al nombre de la zona muestra que es la calle? ("Florida" + "716 sin incidencias", "Florida" + "y Lavalle").
  const esCalleZona = (zona, resto) => /^(?:florida|avellaneda)$/i.test(String(zona || '').trim())
    && /^(?:\d{1,5}(?!\w)(?!\s+de\s+[a-z])|y\s+[a-záéíóúñ]|esq)/i.test(String(resto || '').trim());

  // Parque 3 de Febrero escrito como sea ("3 de febrero", "Pque. 3 de Febrero", "Tres de Febrero"): queda con su nombre
  // completo y en su propia línea. Con altura o cruce ("3 de Febrero 2100", "3 de Febrero y Juramento") es la calle: no se toca.
  const RE_PARQUE_3F = /(^|[\s,;.:(-])(?:(?:parque|pque|pqe|pq)\.?\s+)?(?:3|tres)\s+de\s+febrero\b(?!\s*(?:al\s+|n[°º]\s*)?\d)(?!\s+(?:y|e|esq\S*|esquina|entre|de|del)\s)/gi;
  function textoParque3F(texto) {
    return String(texto || '').split('\n').map((l) => {
      const s = l.replace(RE_PARQUE_3F, (m, antes, pos) => (/\b(?:y|e|esq\.?|esquina|calle|av\.?|avenida)$/i.test(l.slice(0, pos).trim()) ? m : antes + 'Parque 3 de Febrero'));
      return s.replace(/^(\s*\*?(?:relevamiento|secuestro|disu[a-záéíóú]*n|hoja de ruta|punto cr[oó]nico|acta de intimaci[oó]n))\*?[\s,.;:-]+(?=Parque 3 de Febrero\b)/i, '$1\n')
        .replace(/^(Parque 3 de Febrero)\b[\s,.;:-]+(?!(?:y|e|esq\S*|esquina|entre)\s)(?=\S)/im, '$1\n');
    }).join('\n');
  }

  // Pedido de reclamo reenviado, sin la palabra "Reclamo" adelante: "S01234567/26 LLERENA 3150".
  // Devuelve { numero, direccion } o null.
  function pedidoDeReclamo(texto) {
    const lineas = String(texto || '').split(/\n|\s\/\s/).map((l) => l.trim()).filter(Boolean);
    const i = lineas.findIndex((l) => /\bS\d{5,}\/\d{2}\b/i.test(l));
    if (i < 0) return null;
    const numero = /\bS\d{5,}\/\d{2}\b/i.exec(lineas[i])[0];
    const esDir = (l) => /^[a-záéíóúüñ0-9][a-záéíóúüñ0-9.'\s]{2,40}\s\d{1,5}\.?$/i.test(l || '') && /[a-záéíóúüñ]{3}/i.test(l);
    const resto = lineas[i].split(numero)[1].replace(/^[\s:.,-]+/, '').trim();
    const direccion = esDir(resto) ? resto : !resto && esDir(lineas[i + 1]) ? lineas[i + 1] : '';
    return { numero: numero.toUpperCase(), direccion: direccion.replace(/\.$/, '') };
  }

  const CALLES_COMPARTIDAS = {
    lineaConAltura,
    sinComisaria,
    lineasCalleZona,
    esCalleZona,
    textoParque3F,
    pedidoDeReclamo,
    sinDireccion: SIN_DIRECCION,
    alturaDeCruce: (d) => ALTURA_DE_CRUCE[claveCruce(d)] || '',
    esFoodTruck: (t) => RE_FOOD_TRUCK.test(String(t || '')),
    reFoodTruck: RE_FOOD_TRUCK,
    // Alturas tope que terminan en 00 y existen tal cual en el callejero: no se les suma una.
    // Dirección por texto de la zona: si el texto de la fila dice esto, la dirección es esta (aunque venga otra).
    textoRegla: [
      { zona: 'Mataderos', re: /per[ií]metro/i, to: 'Lisandro de la Torre 2250', nota: 'recorrida de perímetro → Lisandro de la Torre 2250' },
      { zona: 'Retiro', re: /perette/i, to: 'Perette 1100', nota: 'Perette → Perette 1100' },
    ],
    // Disuasión sin dirección: no se carga, en cualquier zona (SISEP y Urbetrack).
    descartarSinDireccion: [
      { zona: '*', re: /disu/i },
    ],
    // Textos que no se cargan nunca (SISEP y Urbetrack), tenga o no dirección.
    descartarTexto: [
      { re: /locales?\s+est[aá]n?\s+cerrad/i },
    ],
    topes: [/^perette 1100$/i, /^ramos mej[ií]a 1700$/i, /^roque p[ée]rez 4000$/i, /^11 de septiembre 2000$/i, /^(av\.?\s+)?caseros 1100$/i, /^alberto gerchunoff 6000$/i, /^rogelio yrurtia 6100$/i, /^(?:av\.?\s+)?infanta isabel 400$/i,
      /^(?:av\.?\s+)?guzm[aá]n\s+(?:al\s+)?400$/i],
    // Un aviso con hora ("19:00 hs") o de más de 6 palabras no es una dirección: sin dirección, no se carga.
    esAviso: function (t) {
      const s = String(t || '').trim();
      return /\b\d{1,2}[:.]\d{2}\b|\bhs\b/i.test(s) || s.split(/\s+/).length > 6;
    },
    // Correcciones de dirección. zona: nombre de zona, o '*' para todas.
    // re: patrón sobre la dirección (ya limpia). to: texto que la reemplaza.
    correcciones: [
      // Altura 0 no existe: se carga como 20, en cualquier calle.
      { zona: '*', re: /^(.*[^\d\s])\s+(?:al\s+)?0+$/i, fn: (m) => m[1].replace(/\s+al$/i, '') + ' 20', nota: 'altura 0 → 20' },
      // Hay dos Sarmiento: "Av. Sarmiento" en Cerviño, Rural y Palermo; "Sarmiento" solo en Once y el resto.
      { zona: '*', re: /^(av\.?\s*)?sarmiento\s*2600$/i, to: 'Sarmiento 2601', toAv: 'Av Sarmiento 2601',
        zonasConAv: /cervi|rural|palermo/i, nota: 'Sarmiento 2600 → 2601 (confirmado)' },
      { zona: 'Liniers', re: /^(rivadavia\s+)?y\s+las\s+v[ií]as$/i, to: 'Rivadavia', nota: 'y las vías → Rivadavia (Liniers)' },
      { zona: 'Barrio Chino', re: /^arribe[ñn]os\s*2100$/i, to: 'Arribeños 2105', nota: 'Arribeños 2100 → 2105 (confirmado)' },
      { zona: 'Barrio Chino', re: /v[ií]a viva/i, to: 'Arribeños 2203', nota: 'vía viva → Arribeños 2203' },
      { zona: 'Constitución', re: /^lima oeste$/i, to: 'Lima 1750', nota: 'Lima Oeste → Lima 1750' },
      { zona: 'Constitución', re: /tra(n)?sbordo/i, to: 'Garay 1117', nota: 'transbordo → Garay 1117' },
      { zona: '*', re: /^(ram[oó]n freire|r\.?\s*freire)\s+4000$/i, to: 'Ramón Freire 4001', nota: 'Ramón Freire 4000 → 4001' },
      // Ramos Mejía (Retiro): 1300 → 1301, y cualquier altura mayor a 1700 → 1700. fn devuelve la dirección nueva (o la misma si no cambia).
      { zona: 'Retiro', re: /^(ramos mej[ií]a|r\.?\s*mej[ií]a)\s+1300$/i, to: 'Ramos Mejía 1301', nota: 'Ramos Mejía 1300 → 1301' },
      { zona: 'Retiro', re: /^(ramos mej[ií]a|r\.?\s*mej[ií]a)\s+(\d+)$/i,
        fn: (m) => (Number(m[2]) > 1700 ? 'Ramos Mejía 1700' : m[0]), nota: 'Ramos Mejía mayor a 1700 → 1700' },
      // San Telmo: Plaza Dorrego se carga como Defensa 1080 (las direcciones vacías se resuelven en cada herramienta).
      { zona: 'San Telmo', re: /plaza dorrego/i, to: 'Defensa 1080', nota: 'Plaza Dorrego → Defensa 1080' },
      // Figueroa Alcorta 2000 no existe en el callejero: se carga como 2001.
      { zona: '*', re: /^(av\.?\s*)?(pres\.?\s*)?fig(ueroa|\.)?\s*\.?\s*alcorta\s+2000$/i, to: 'Av Figueroa Alcorta 2001', nota: 'Figueroa Alcorta 2000 → 2001' },
      // Garibaldi 1000 (con o sin "al") se carga siempre como Brandsen 850.
      { zona: '*', re: /^garibaldi(\s+al)?\s+1000$/i, to: 'Brandsen 850', nota: 'Garibaldi 1000 → Brandsen 850' },
      // Alberto Gerchunoff llega hasta el 6000: alturas mayores se cargan como 6000.
      { zona: '*', re: /^(?:(?:alberto|a)\.?\s*)?gerchunof+\s+(?:al\s+)?(\d+)$/i,
        fn: (m) => (Number(m[1]) >= 6000 ? 'Alberto Gerchunoff 6000' : m[0]), nota: 'Alberto Gerchunoff mayor a 6000 → 6000' },
      // Rogelio Yrurtia llega hasta el 6100: alturas mayores se cargan como 6100, y al 6100 no se le suma uno.
      { zona: '*', re: /^(?:(?:rogelio|r)\.?\s*)?[yi]r+urtia\s+(?:al\s+)?(\d+)$/i,
        fn: (m) => (Number(m[1]) >= 6100 ? 'Rogelio Yrurtia 6100' : m[0]), nota: 'Rogelio Yrurtia mayor a 6100 → 6100' },
      // Roque Pérez llega hasta el 4000: alturas mayores se cargan como 4000.
      { zona: '*', re: /^roque p[ée]rez\s+(\d+)$/i,
        fn: (m) => (Number(m[1]) > 4000 ? 'Roque Pérez 4000' : m[0]), nota: 'Roque Pérez mayor a 4000 → 4000' },
      // Venancio Flores llega desde el 2901: alturas menores se cargan como 2901.
      { zona: '*', re: /^(av\.?\s*)?venancio\s+flores\s+(\d+)$/i,
        fn: (m) => (Number(m[2]) < 2901 ? 'Venancio Flores 2901' : m[0]), nota: 'Venancio Flores menor a 2901 → 2901' },
      // River: Guillermo Udaondo con altura > 1500 se normaliza a 1500
      { zona: 'River', re: /^(guillermo\s+)?udaondo\s+(\d{1,5}[a-z]?)$/i,
        fn: (m) => { const h = parseInt(m[2], 10); return 'Guillermo Udaondo ' + (h > 1500 ? '1500' : m[2]); },
        nota: 'Guillermo Udaondo mayor a 1500 → 1500' },
      // River: Libertador normalización
      { zona: 'River', re: /^(av\.?\s*)?libertador\s+(\d{1,5}[a-z]?)$/i,
        fn: (m) => 'Libertador ' + m[2], nota: 'Libertador normalizado' },
      // Parque 3 de Febrero: Iraola y Pedro Montt se cargan como Av. Iraola y Av. Infanta Isabel.
      { zona: 'Parque 3 de Febrero', re: /^(av\.?\s*)?iraola\s+y\s+(av\.?\s*)?(pres\.?\s*)?(pedro\s+)?montt$/i,
        to: 'Av Iraola y Av Infanta Isabel', nota: 'Iraola y Pedro Montt → Av Iraola y Av Infanta Isabel' },
      // Sara Beatriz Fernández → Sara Beatriz (el apellido no se carga).
      { zona: '*', re: /^sara beatriz fern[aá]ndez\s+(\d{1,5}[a-z]?)$/i, fn: (m) => 'Sara Beatriz ' + m[1], nota: 'Sara Beatriz Fernández → Sara Beatriz' },
      // Altura por defecto cuando la calle viene sin número.
      { zona: '*', re: /^flor de oto[ñn]o$/i, to: 'Flor de Otoño 80', nota: 'Flor de Otoño sin altura → 80' },
      { zona: '*', re: /^agua[ií]$/i, to: 'Aguaí 2050', nota: 'Aguaí sin altura → 2050' },
      // Como Urbetrack: reglas por zona que no estaban en SISEP.
      { zona: 'Corrientes Cultural', re: /^(av\.?\s*)?corrientes\s+cultural\s+(\d{1,5}[a-z]?)$/i, fn: (m) => 'Corrientes ' + m[2], nota: 'Corrientes Cultural 1400 → Corrientes 1400' },
      // Sin calle ("Plaza Norte", "Plazoleta…"): Corrientes y Cerrito. Las intersecciones (" y ") no se tocan.
      { zona: 'Corrientes Cultural', re: /^(?!.*\d)(?!.*\sy\s).*$/i, to: 'Corrientes y Cerrito', nota: 'sin calle → Corrientes y Cerrito' },
      { zona: 'Constitución', re: /^(av\.?\s*|gral\.?\s*|general\s+)?hornos\s+(\d{1,5}[a-z]?)$/i, fn: (m) => 'Hornos ' + m[2], nota: 'Hornos sin "Av." ni "Gral."' },
      { zona: 'Constitución', re: /metrob[uú]s\s+brasil/i, to: 'Brasil 1100', nota: 'Metrobús Brasil → Brasil 1100' },
      { zona: 'La Rural', re: /^calzada circular$/i, to: 'Las Heras 4103', nota: 'Calzada circular → Las Heras 4103' },
      { zona: 'Once', re: /azucenas?\b/i, to: 'Sarmiento y Pueyrredón', nota: 'azucenas → Sarmiento y Pueyrredón' },
      ...INTERIOR,
    ],
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CALLES_COMPARTIDAS;
  else root.CALLES_COMPARTIDAS = CALLES_COMPARTIDAS;
})(typeof window !== 'undefined' ? window : globalThis);
