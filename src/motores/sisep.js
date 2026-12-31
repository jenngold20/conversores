(function (root) {
  'use strict';

  // Dependencias compartidas con el otro motor (carpeta compartido/): tienen que estar cargadas antes de este archivo.
  const TEXTO = root.Texto || (typeof require === 'function' ? require('../compartido/texto.js') : null);
  if (!TEXTO) throw new Error('Falta cargar compartido/texto.js antes de este archivo');
  const COMPARTIDO = root.CALLES_COMPARTIDAS || (typeof require === 'function' ? require('../compartido/calles.js') : null);
  if (!COMPARTIDO) throw new Error('Falta cargar compartido/calles.js antes de este archivo');

  // ---------- Listas oficiales de SISEP (verificadas con capturas del formulario) ----------
  const POLIGONOS = ['Avellaneda', 'Once', 'Retiro', 'Caminito', 'San Telmo', 'Corrientes Cultural', 'Constitución',
    'Liniers', 'Barrio Chino', 'Boulevard Cerviño', 'Parque Centenario', 'Parque Patricios', 'Parque Los Andes',
    'Mataderos', 'Florida', 'Plaza Francia', 'Plaza Serrano', 'Parque 3 de Febrero', 'Parque Saavedra', 'Obelisco',
    'Teatros', 'Parque Mujica', 'Plaza Arenales'];
  const EVENTO = ['Argentinos Juniors Estadio', 'Boca Juniors Estadio', 'River Plate Estadio', 'Campo Argentino de Polo',
    'Ferro Estadio', 'Huracán Estadio', 'Luna Park', 'Movistar Arena', 'All Boys Estadio', 'Parque de la Ciudad',
    'Riestra Estadio', 'San Lorenzo Estadio', 'Teatro de Flores', 'Vélez Sarsfield Estadio', 'Parque Roca', 'La Rural',
    'Parque Sarmiento', 'Microcentro', 'Otros'];
  // Partido de fútbol: lista del código (no verificada con captura todavía).
  const PARTIDO = ['Argentinos Juniors Estadio', 'Boca Juniors Estadio', 'River Plate Estadio', 'Ferro Estadio',
    'Huracán Estadio', 'All Boys Estadio', 'Riestra Estadio', 'San Lorenzo Estadio', 'Vélez Sarsfield Estadio', 'Otros'];
  // Fuera de operatoria: solo SISEP, sin zona ni subnivel (el formulario sigue directo en Policía).
  const ZONAS_POR_OPERATIVO = { 'Venta ilegal': POLIGONOS, 'Evento masivo': EVENTO, 'Partido de fútbol': PARTIDO, 'Fuera de operatoria': [] };
  const TIPOS = ['Secuestro', 'No secuestro', 'Acta de intimación', 'Reclamo'];
  const SUB_RELEVAMIENTO = ['MANTERO', 'PARRILLA', 'PUESTO SIN PERMISO', 'PUESTO CON PERMISO', 'VENDEDOR AMBULANTE',
    'FOOD TRUCK', 'ARTESANO', 'SIN INCIDENCIAS', 'DERIVADO', 'COMERCIO', 'COMIDA ARTESANAL', 'CARRO CARTONERO'];
  const SUB_EVENTO = ['Disuasión', 'Relevamiento sin incidencia'];
  const MAX_FOTOS = 30;

  // Precintos del acta de secuestro (solo SISEP). Se escriben en la tabla: "nº | rubro | artículo | cantidad; nº | ..."
  // El rubro define la categoría que pide el formulario.
  const PRECINTO_RUBROS = {
    'No comestibles': ['Bazar', 'Bijouterie', 'Blanquería', 'Carro cartonero', 'Electrónica', 'Estructuras', 'Indumentaria',
      'Materiales de construcción', 'Perfumería', 'Parrillas/Elementos'],
    'Alimentos y bebidas': ['Bebidas', 'Bebida alcohólica', 'Alimentos'],
  };
  function precintosDe(s) {
    const n = (x) => sinAcentos(x || '').trim();
    return String(s || '').split(/\s*;\s*/).filter(Boolean).map((x) => {
      const [numero = '', rubro = '', articulo = '', cantidad = ''] = x.split('|').map((y) => y.trim());
      const categoria = Object.keys(PRECINTO_RUBROS).find((c) => PRECINTO_RUBROS[c].some((r) => n(r) === n(rubro))) || '';
      const oficial = categoria ? PRECINTO_RUBROS[categoria].find((r) => n(r) === n(rubro)) : rubro;
      return { numero: numero.replace(/^G/i, ''), categoria, rubro: oficial, articulo, cantidad };
    });
  }

  // Palabras del texto → subclasificación de Relevamiento (la primera que coincide gana).
  const RE_FOOD = COMPARTIDO.reFoodTruck;
  const REGLAS_SUB = [
    [/sin incidencias?/i, 'SIN INCIDENCIAS'], [RE_FOOD, 'FOOD TRUCK'], [/parrilla/i, 'PARRILLA'], [/manter[oa]|\bmantas?\b/i, 'MANTERO'],
    [/vendedor(es|as?)?\b/i, 'VENDEDOR AMBULANTE'],
    [/comida artesanal/i, 'COMIDA ARTESANAL'], [/carros? cartoneros?/i, 'CARRO CARTONERO'], [/\bcomercios?\b/i, 'COMERCIO'],
    [/artesan/i, 'ARTESANO'], [/puesto con permiso/i, 'PUESTO CON PERMISO'], [/puesto/i, 'PUESTO SIN PERMISO'],
  ];

  // Estadio o lugar que aparece en el texto → zona de Evento/Partido.
  const ALIAS_ZONA = {
    'Argentinos Juniors Estadio': ['argentinos'], 'Boca Juniors Estadio': ['boca'], 'River Plate Estadio': ['river'],
    'Campo Argentino de Polo': ['campo argentino', 'polo'], 'Ferro Estadio': ['ferro'], 'Huracán Estadio': ['huracan'],
    'Luna Park': ['luna park'], 'Movistar Arena': ['movistar'], 'All Boys Estadio': ['all boys'],
    'Parque de la Ciudad': ['parque de la ciudad'], 'Riestra Estadio': ['riestra'], 'San Lorenzo Estadio': ['san lorenzo'],
    'Teatro de Flores': ['teatro de flores'], 'Vélez Sarsfield Estadio': ['velez'], 'Parque Roca': ['parque roca'],
    'La Rural': ['la rural'], 'Parque Sarmiento': ['parque sarmiento'], 'Microcentro': ['microcentro'],
  };

  // Reglas de corrección de calles (tomadas del prompt de Urbetrack y del manual).
  // zona: nombre exacto del desplegable de SISEP. re: patrón sobre la dirección. vacia: aplica si no hay dirección
  // (solo en relevamientos). activa:false = no se aplica hasta confirmar. por: texto nuevo o función(match) → texto|null.
  const REGLAS_CALLE = [
    { zona: 'Once', re: /\bplaza\b/i, por: 'Rivadavia y Pueyrredón', nota: 'plaza → Rivadavia y Pueyrredón (Urbetrack)' },
    { zona: 'San Telmo', vacia: true, por: 'Defensa 1080', nota: 'sin dirección → Defensa 1080 (San Telmo)' },
    { zona: 'Parque 3 de Febrero', vacia: true, por: 'Infanta Isabel 400', nota: 'sin dirección → Infanta Isabel 400 (Urbetrack)' },
    { zona: 'Mataderos', vacia: true, por: 'Lisandro de la Torre 2250', nota: 'sin dirección → Lisandro de la Torre 2250' },
    { zona: 'Avellaneda', vacia: true, por: 'Avellaneda y Nazca', nota: 'sin dirección → Avellaneda y Nazca (Urbetrack)' },
    { zona: 'Plaza Francia', vacia: true, por: 'Junín 1750', nota: 'sin dirección → Junín 1750 (Urbetrack)' },
  ];

  const HORA = '\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s?[ap]\\.?\\s?m\\.?)?';
  const RE_ANDROID = new RegExp('^(\\d{1,2}/\\d{1,2}/\\d{2,4}), (' + HORA + ') - (.*)$', 'i');
  const RE_IOS = new RegExp('^\\[(\\d{1,2}/\\d{1,2}/\\d{2,4}), (' + HORA + ')\\] (.*)$', 'i');
  const RE_INVIS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
  const RE_ADJUNTO = /archivo adjunto|file attached|<adjunto:|<attached:/i;
  const RE_ARCHIVO = /([^\s<>():]+\.[A-Za-z0-9]{2,5})/;
  const RE_RUIDO = /^<?(multimedia omitido|media omitted|mensaje eliminado|this message was deleted)/i;
  const RE_EDITADO = /\s*<Se editó este mensaje\.?>/i;
  const RE_ACTA = /\bAS\s?:?\s?(\d{5,})\b/i;
  const RE_ACTA_SUELTA = /\bacta\s+(?:de\s+)?secuestro:?\s*(\d{5,})\b/i;
  // Acta de intimación: "AI 12345", "ai: 12345", "A/I 12345", "acta de intimación 12345".
  const RE_INTIM = /\b(?:a\s?\/\s?i|ai|(?:acta\s+(?:de\s+)?)?intimaci[oó]n)\s*(?:n[º°]|nro\.?|n[uú]mero)?\s*[:\/#-]?\s*(\d{4,})\b/i;
  // Escrita sola, sin número: "Acta de intimación", "Intimación", "AI".
  const RE_INTIM_SOLA = /^\s*(?:(?:acta\s+(?:de\s+)?)?intimaci[oó]n|a\s?\/\s?i|ai)\b\s*[:.,-]?\s*/i;
  const RE_SIN_INC = /sin\s+inc\w*/i;
  const RE_EXPLICATIVO = /secuest|dep[oó]sito|descarg/i;
  const RE_DIR_NUM = /\d|^(av\.?|avenida|calle)\s/i;
  const RE_PARENTESIS = /^(.*?)\s*\(([^)]*)\)\s*(.*)$/;
  const RE_COMENTARIO_SIN = /(?:[.,;]\s*|\s+)sin\s+(?:inc\w*|novedades?|inconvenientes?|personas?|mercader[ií]as?|secuestros?|cambios?|movimientos?)\b.*$/i;
  const RE_COMENTARIO_FINAL = /(?:[.,;]\s*|\s+)(?:todo\s+(?:bien|ok|normal|tranquilo)|normal|tranquilo|ok|bien)\.?\s*$/i;
  const RE_CRUCE = /(?:[.,;]\s*|\s+)(?:esquina|esq)\b\.?.*$/i;
  const RE_CRUCE_SIN_ALTURA = /^([^\d,;()]{3,40}?)\s+(?:y|esquina|esq\.?)\s+([^\d,;()]{3,40}?)\.?$/i;
  const RE_NO_ES_CALLE = /\b(sin|secuest\w*|operativo|personal|todo|ok|polic[ií]a|gracias|buen)\b/i;
  const RE_COMENTARIO = /^\s*(sin|todo|ok|bien)\b/i;

  const { sinAcentos, palabras: norm, dosDigitos: pad } = TEXTO;

  function fechaHora(fecha, hora, dmy) {
    let [d, m, y] = fecha.split('/').map(Number);
    if (!dmy) { const t = d; d = m; m = t; }
    if (y < 100) y += 2000;
    const h = hora.trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, '');
    const mt = h.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(am|pm)?/);
    let hh = Number(mt[1]);
    if (mt[4] === 'pm' && hh < 12) hh += 12;
    if (mt[4] === 'am' && hh === 12) hh = 0;
    return new Date(y, m - 1, d, hh, Number(mt[2]), Number(mt[3] || 0));
  }

  function leerMensajes(texto, dmy) {
    const mensajes = [];
    let ultimo = null;
    for (const crudo of texto.replace(/^\ufeff/, '').split(/\r?\n/)) {
      const linea = crudo.replace(RE_INVIS, '').replace(/\s+$/, '');
      const m = linea.match(RE_ANDROID) || linea.match(RE_IOS);
      if (m) {
        const dt = fechaHora(m[1], m[2], dmy);
        const autor = m[3].match(/^([^:]+?): ([\s\S]*)$/);
        if (autor) { ultimo = { dt, remitente: autor[1].trim(), texto: autor[2] }; mensajes.push(ultimo); }
        else ultimo = null; // mensaje de sistema
      } else if (ultimo) {
        ultimo.texto += '\n' + linea;
      }
    }
    return mensajes;
  }

  function separarAdjunto(texto) {
    const lineas = texto.split('\n');
    if (!RE_ADJUNTO.test(lineas[0])) return [null, texto.trim()];
    const enlace = lineas[0].match(/<(?:adjunto|attached):\s*([^\s>]+)[^>]*>?/i);
    const archivo = enlace ? enlace[1] : (lineas[0].match(RE_ARCHIVO) || [])[1];
    if (!archivo) return [null, texto.trim()];
    const enLinea = lineas[0].replace(enlace ? enlace[0] : archivo, ' ').replace(/archivo adjunto|file attached/gi, ' ')
      .replace(/[<>()]/g, ' ').replace(/\s+/g, ' ').trim();
    return [archivo, [enLinea, ...lineas.slice(1)].filter(Boolean).join('\n').trim()];
  }

  // Nombre de polígono (ej. "Parque 3 de Febrero"): no es una dirección. Se reconoce por palabras, sin tildes.
  const ZONAS_MAS_LARGAS = [...POLIGONOS].sort((a, b) => b.length - a.length);
  // Nombre de polígono, también sin la palabra inicial ("3 de febrero" por "Parque 3 de Febrero").
  const esZona = (l) => {
    const k = sinAcentos(l.trim());
    return POLIGONOS.some((z) => sinAcentos(z) === k || (k.length >= 8 && sinAcentos(z).endsWith(' ' + k)));
  };
  function quitarZonaInicial(t) {
    const w = t.replace(/[,;/]/g, ' ').trim().split(/\s+/);
    for (const z of ZONAS_MAS_LARGAS) {
      const n = z.split(' ').length;
      if (w.length > n && sinAcentos(w.slice(0, n).map((x) => x.replace(/\.$/, '')).join(' ')) === sinAcentos(z)) {
        const resto = w.slice(n).join(' ');
        // "Florida 716 sin incidencias", "Florida y Lavalle": es la calle, no la zona.
        if (COMPARTIDO.esCalleZona(z, resto)) return t;
        // Si lo que sigue es solo un número, la calle se llama como la zona ("Avellaneda 3101"): no se quita.
        if (/[a-záéíóúñ]/i.test(resto)) return resto;
      }
    }
    return t;
  }

  // Quita la palabra de tipo y el nombre de zona del principio ("Relevamiento, Avellaneda, Avellaneda 3101" → "Avellaneda 3101").
  function limpiarDireccion(t) {
    const s = t.replace(/^(relevamiento|recorrido\s*\d*|secuestro|disu[a-záéíóú]*n|evento|hoja de ruta|punto cr[oó]nico|patrulla|derivado)\b[\s,.;:-]*/i, '').trim();
    const sinZona = quitarZonaInicial(s);
    // "Local gastronómico en Bogota 3099 justo": lo que va después de "en" / "sobre" es la calle con su altura.
    const enCalle = /\b(?:en|sobre)\s+((?:(?:av|avda|avenida)\.?\s+)?[a-záéíóúüñ.']+(?:\s+[a-záéíóúüñ.']+){0,4}\s+\d{1,5})\b/i.exec(sinZona);
    return enCalle ? enCalle[1] : sinZona;
  }

  // "Avellaneda 2900 esta canal América": después de la altura, un verbo suelto ya es comentario.
  const RE_COMENTARIO_VERBO = /(\d)\s+(?:est[aá]n?|hay|se)\s+[a-záéíóúñ].*$/i;
  const limpiarComentario = (s) => s.replace(RE_COMENTARIO_VERBO, '$1').replace(RE_COMENTARIO_SIN, '').replace(RE_COMENTARIO_FINAL, '')
    .replace(RE_CRUCE, '').replace(/[.,;]+$/, '').trim();

  function interseccion(linea) {
    const m = linea.trim().match(RE_CRUCE_SIN_ALTURA);
    if (!m) return '';
    const palabras = (s) => s.trim().split(/\s+/).length;
    if (palabras(m[1]) > 4 || palabras(m[2]) > 4) return '';
    if (RE_NO_ES_CALLE.test(linea)) return '';
    return `${m[1].trim()} y ${m[2].trim()}`;
  }

  // Dirección dentro de una línea con guiones, "Dirección:" o "Av/Calle".
  function direccionDeTexto(linea) {
    let candidato = '';
    const dir = linea.match(/direcci[oó]n:\s*(.+)$/i);
    if (dir) candidato = dir[1];
    else candidato = linea.split(/\s+[-–]\s+/).slice(1).find((p) => RE_DIR_NUM.test(p)) || '';
    if (!candidato) {
      const re = /\b(av\.?|avenida|calle)\s/gi;
      let ultimo = -1;
      for (let m = re.exec(linea); m; m = re.exec(linea)) ultimo = m.index;
      if (ultimo >= 0) candidato = linea.slice(ultimo);
    }
    if (!candidato) {
      const tramo = linea.split(/\s+[-–]\s+/).find((p) => /\d/.test(p)) || '';
      candidato = tramo.split(/\s+en\s+/i).pop().split(/\.\s+/).pop().trim();
    }
    candidato = candidato.split(/\s*[-–]\s*/)[0].replace(/[.;]+$/, '').trim();
    if (!/\d/.test(candidato)) return '';
    return candidato.replace(/\s+al\s+(\d+)/i, ' $1').replace(/^(av|avda|avenida)(\.|\s)\s*/i, 'Av ');
  }

  function clasificar(texto, conFotos) {
    const d = { tipo: '', clasif: '', direccion: '', observacion: '', acta: '', articulos: '', bultos: '' };
    let limpio = texto.replace(RE_EDITADO, '').trim();
    // Intimación: se saca el acta del texto para que no se confunda con la dirección.
    const intim = RE_INTIM.exec(limpio);
    const intimSola = !intim && RE_INTIM_SOLA.test(limpio);
    if (intim) limpio = limpio.replace(new RegExp(RE_INTIM.source, 'gi'), ' ');
    if (intim || intimSola) limpio = limpio.replace(RE_INTIM_SOLA, '').trim();
    const lineas = COMPARTIDO.lineasCalleZona(limpio.split('\n').map((s) => s.replace(/\*/g, '').trim().replace(/^[,;]\s*|\s*[,;]$/g, ''))
      .map(COMPARTIDO.sinComisaria).filter(Boolean)
      .flatMap(COMPARTIDO.lineaConAltura).filter(Boolean));
    const esActa = (l) => RE_ACTA.test(l) || RE_ACTA_SUELTA.test(l);

    if (lineas.length) {
      const primera = lineas[0];
      let resto = null;
      if (/^secuestro\b/i.test(primera)) { d.tipo = 'Secuestro'; resto = primera.replace(/^secuestro\b/i, '').trim(); }
      else if (/^disu[a-záéíóú]*n\b/i.test(primera)) {
        d.tipo = 'No secuestro'; d.clasif = 'Relevamiento';
        resto = primera.replace(/^disu[a-záéíóú]*n\b/i, '').trim();
      }
      else if (/^(?:relevamiento|recorrido\s*\d*)$|^relevamiento\b/i.test(primera) || /^recorrido\s*\d+\b/i.test(primera)) {
        d.tipo = 'No secuestro'; d.clasif = 'Relevamiento'; // "Recorrido 1" abre el aviso igual que "Relevamiento"
        resto = primera.replace(/^(?:relevamiento|recorrido\s*\d*)\b/i, '').trim();
      }
      if (resto !== null) {
        if (esZona(resto.replace(/^[\s,.;:-]+/, ''))) resto = ''; // "Relevamiento Florida": es la zona, la dirección viene abajo
        if (resto) { const x = limpiarComentario(limpiarDireccion(resto)); if (x) d.direccion = x; }
        else {
          // Dirección en la línea siguiente: la primera con letras y números que no sea acta, comentario ni nombre de zona.
          const conNumero = lineas.slice(1).find((l) => /[a-záéíóúñ]/i.test(l) && /\d/.test(l) && !esActa(l)
            && !RE_COMENTARIO.test(l) && !RE_SIN_INC.test(l) && !esZona(l));
          // "Av Díaz Vélez 4900 Se realizó retiro...": dirección y comentario en la misma línea (solo si empieza con "Av").
          const mixta = conNumero ? null : lineas.slice(1).map((l) => /^\s*((?:av|avda|avenida)\.?\s+[^\d]+?\s\d{1,5})\s+\S/i.exec(l)).find(Boolean);
          if (conNumero) d.direccion = limpiarDireccion(conNumero);
          else if (mixta) d.direccion = limpiarDireccion(mixta[1]);
          else if (lineas.slice(1).some((l) => interseccion(l) && !esZona(l))) {
            // Esquina sin altura ("Nazca y Bacacay") seguida de un comentario ("Despejado"): la esquina es la dirección.
            d.direccion = lineas.slice(1).filter((l) => !esZona(l)).map(interseccion).find(Boolean);
          } else {
            // Lugar sin altura seguido de comentario ("Centro de trasbordo" + "Sin incidencias"): el lugar es la dirección.
            const sinNumero = lineas.slice(1).find((l, i) => /[a-záéíóúñ]/i.test(l) && !esActa(l) && !RE_COMENTARIO.test(l)
              && !RE_SIN_INC.test(l) && !esZona(l) && !subRelevamiento(l) && !/^\d+$/.test(l) && (lineas[i + 2] === undefined || RE_COMENTARIO.test(lineas[i + 2])
                || RE_SIN_INC.test(lineas[i + 2] || '')));
            if (sinNumero) d.direccion = limpiarDireccion(sinNumero);
          }
        }
      }
    }
    if (!d.tipo && (lineas.some((l) => /^secuestro$/i.test(l)) || RE_ACTA.test(limpio) || RE_ACTA_SUELTA.test(limpio))) {
      d.tipo = 'Secuestro';
    }
    if (!d.tipo && conFotos && RE_SIN_INC.test(limpio)) { d.tipo = 'No secuestro'; d.clasif = 'Relevamiento'; }
    if (!d.direccion) {
      for (const linea of lineas) {
        if (esActa(linea)) continue;
        // "Av Díaz Vélez 4900 Se realizó retiro...": dirección y comentario en la misma línea.
        const mx = /^\s*((?:av|avda|avenida)\.?\s+[^\d]+?\s\d{1,5})\s+\S/i.exec(linea);
        if (mx && !esZona(linea)) { d.direccion = limpiarDireccion(mx[1]); break; }
        if (esZona(linea) || linea.split(/\s+/).length > 6) continue; // el nombre de la zona o una frase larga no son dirección
        const x = direccionDeTexto(linea);
        if (x) { d.direccion = x; break; }
      }
    }
    if (!d.direccion) {
      for (const linea of lineas) {
        if (esActa(linea)) continue;
        if (linea.length <= 80 && linea.split(/\s+/).length <= 6 && RE_DIR_NUM.test(linea) && !RE_EXPLICATIVO.test(linea) && !esZona(linea)) { d.direccion = linea; break; }
      }
    }
    if (!d.direccion) {
      for (const linea of lineas) { const x = interseccion(linea); if (x) { d.direccion = x; break; } }
    }
    // Lugar antes del guión ("Recova - Av. Pueyrredón 75"): la dirección es la parte con altura.
    if (/\s[-–]\s/.test(d.direccion)) {
      const parte = d.direccion.split(/\s+[-–]\s+/).find((x) => /\d/.test(x) || /\s+y\s+/i.test(x));
      if (parte) d.direccion = parte;
    }
    if ((intim || intimSola) && d.tipo !== 'Secuestro') { d.tipo = 'Acta de intimación'; d.clasif = ''; if (intim) d.acta = 'AI' + intim[1]; }
    d.direccion = limpiarComentario(d.direccion);
    // Rango de alturas ("Azcuénaga 200-300"): se toma el primer número y se le suma uno.
    d.direccion = d.direccion.replace(/(\d+)\s*[-–]\s*\d+[a-z]?$/, (_, a) => String(Number(a) + 1));
    const p = d.direccion.match(RE_PARENTESIS);
    if (p) { d.direccion = p[1].trim(); d.observacion = [p[2].trim(), p[3].trim()].filter(Boolean).join(' '); }
    const a = limpio.match(RE_ACTA) || limpio.match(RE_ACTA_SUELTA);
    if (a) d.acta = 'AS' + a[1];
    const ar = limpio.match(/Art[ií]culos?:\s*(\d+)/i); if (ar) d.articulos = ar[1];
    const b = limpio.match(/Bultos?:\s*(\d+)/i); if (b) d.bultos = b[1];
    return d;
  }

  // Agrupa mensajes en reportes. Una foto sin texto se une al reporte abierto del mismo remitente (dentro de la ventana).
  // Un texto que llega después de fotos sueltas se une a esas fotos. Una vez unido, el reporte queda cerrado.
  function agrupar(mensajes, ventanaMin) {
    const reportes = [];
    const abiertos = new Map(); // remitente -> { rep, dt, cerrado }
    const ventana = ventanaMin * 60 * 1000;
    const nuevo = (dt, remitente, texto) => {
      const rep = { id: 0, dt, remitente, texto, fotos: [], videos: [] };
      reportes.push(rep);
      return rep;
    };
    for (const msg of mensajes) {
      const [archivo, pie] = separarAdjunto(msg.texto);
      const rem = msg.remitente;
      const dt = msg.dt;
      const ab = abiertos.get(rem);
      const enVentana = !!ab && dt - ab.dt <= ventana;

      if (archivo === null) {
        if (RE_RUIDO.test(pie)) continue;
        const texto = pie.replace(RE_EDITADO, '').trim();
        if ((RE_ACTA.test(texto) || RE_ACTA_SUELTA.test(texto) || RE_INTIM.test(texto)) && enVentana) { ab.rep.texto += '\n' + texto; continue; }
        if (enVentana && !ab.cerrado && ab.rep.texto === '' && ab.rep.fotos.length > 0) {
          ab.rep.texto = texto; ab.cerrado = true; continue;
        }
        abiertos.set(rem, { rep: nuevo(dt, rem, texto), dt, cerrado: false });
        continue;
      }

      let rep;
      if (!pie && enVentana && !ab.cerrado) {
        rep = ab.rep;
      } else {
        rep = nuevo(dt, rem, pie.replace(RE_EDITADO, '').trim());
      }
      abiertos.set(rem, { rep, dt, cerrado: false });
      const ext = archivo.slice(archivo.lastIndexOf('.')).toLowerCase();
      if (['.jpg', '.jpeg', '.png', '.webp', '.heic', '.gif'].includes(ext)) rep.fotos.push(archivo);
      else rep.videos.push(archivo);
    }
    return expandirActas(reportes);
  }

  function actas(texto) {
    const encontradas = [];
    for (const m of texto.matchAll(new RegExp(RE_ACTA.source, 'gi'))) encontradas.push([m.index, 'AS' + m[1]]);
    for (const m of texto.matchAll(new RegExp(RE_ACTA_SUELTA.source, 'gi'))) encontradas.push([m.index, 'AS' + m[1]]);
    for (const m of texto.matchAll(new RegExp(RE_INTIM.source, 'gi'))) encontradas.push([m.index, 'AI' + m[1]]);
    return [...new Set(encontradas.sort((x, y) => x[0] - y[0]).map((x) => x[1]))];
  }

  // Un reporte con varias actas se separa: una fila por acta, con las mismas fotos.
  function expandirActas(reportes) {
    const salida = [];
    for (const rep of reportes) {
      const lista = actas(rep.texto);
      if (lista.length < 2) { salida.push(rep); continue; }
      for (const acta of lista) salida.push(Object.assign({}, rep, { acta }));
    }
    return salida;
  }

  // Turno según la hora. Mañana 07-13, tarde 13-19, noche 19-07. SADOFE: desde el viernes a las 19
  // hasta el lunes a las 7 (el viernes de día es mañana o tarde).
  function turnoPorHora(dt, subnivel) {
    if (subnivel === 'Patrulla 4 AM') return 'Patrulla 4 AM';
    const h = dt.getHours();
    const sadofe = COMPARTIDO.franjaSadofe(dt);
    if (sadofe) return `Turno ${sadofe} SADOFE`;
    if (h < 7 || h >= 19) return 'Turno noche';
    return h < 13 ? 'Turno mañana' : 'Turno tarde';
  }

  // Lo que el texto niega no se encontró: "no se visualizan manteros", "sin vendedores ni parrillas".
  // "Puesto sin permiso" no se toca.
  const QUE = '(?:manter[oa]s?|parrillas?|puestos?|vendedor(?:es|as?)?|ambulantes?|venta ambulante|artesan[oa]s?|comercios?|carros? cartoneros?|cartoneros?|food ?trucks?|mantas?)';
  const RE_NEGADO = new RegExp('\\b(?:no (?:se |hay |habia |hubo |encontramos |vemos |observamos |visualizamos )(?:(?:ha|han) )?(?:\\w+ )?|sin |ningun[ao]? |libre de )'
    + '(?:(?:la |ningun |ninguna |mas )?(?:presencia|tipo) de )?(?:mas |ningun |ninguna )?' + QUE + '(?: ambulantes?)?(?:(?:\\s*,\\s*|\\s+(?:ni|y|o|e|u)\\s+)(?:tampoco )?(?:de )?' + QUE + '(?: ambulantes?)?)*', 'g');
  function sinNegados(texto) {
    return sinAcentos(texto || '').replace(/\s+/g, ' ').replace(RE_NEGADO, ' ');
  }

  function subRelevamiento(texto) {
    const t = sinNegados(texto);
    for (const [re, sub] of REGLAS_SUB) if (re.test(t)) return sub;
    return '';
  }

  // Todo lo que el texto nombra ("un mantero y una parrilla" → MANTERO, PARRILLA), en el orden de REGLAS_SUB:
  // el primero es el principal (el mismo que devuelve subRelevamiento). SISEP deja tildar varias casillas; Urbetrack solo una.
  function subsRelevamiento(texto) {
    const t = sinNegados(texto);
    if (/sin incidencias?/.test(t) && REGLAS_SUB[0][0].test(t)) return ['SIN INCIDENCIAS'];
    const l = REGLAS_SUB.filter(([re]) => re.test(t)).map(([, sub]) => sub);
    const sin = (x) => (x === 'VENDEDOR AMBULANTE' && l.includes('MANTERO')) || // "vendedores con mantas": es uno solo
      (x === 'ARTESANO' && l.includes('COMIDA ARTESANAL')) ||
      (x === 'PUESTO SIN PERMISO' && (l.includes('PUESTO CON PERMISO') || l.includes('FOOD TRUCK')));
    return l.filter((x) => !sin(x));
  }

  // "¿Qué hice?", "¿Pasó algo más?", infractor y actas del formulario, según el texto. Las opciones son las de SISEP.
  // Lo que el texto no dice queda vacío: el script avisa y se completa a mano.
  function accionesDeTexto(texto) {
    const s = sinAcentos(texto || '').replace(/\s+/g, ' ');
    const si = (re) => re.test(s);
    const a = { disuasion: false, desalojo: false, derivado: null, sinAccion: null, noSePudo: null };
    a.desalojo = si(/\bdesaloj/) && !si(/\b(sin|no hubo|no se realiz\w*) desaloj/);
    // "No se pudo disuadir" no es una disuasión: es "No se pudo actuar".
    const disuasionNegada = si(/\b(?:sin|no hubo|no se realiz\w*|no se (?:pudo|puede|logr\w*)|no (?:pudimos|podemos|logramos)) disua/);
    a.disuasion = (si(/\bdisua[dsc]/) && !disuasionNegada) || si(/\b(?:acceden?|empiezan?|comienzan?|proceden?) a (?:levantar|retirar|guardar|irse)/)
      || (si(/\bse (?:retiran?|retiraron|retiro|van|fueron|dan a la fuga|dieron a la fuga)\b/) && !si(/\bno se (?:retira|van|quiere)/));
    if (si(/\bderiv(?:e|o|a|amos|an|ado|ada|aron)\b/)) {
      const destinos = [[/\bferias?\b/, 'Ferias'], [/\bhigiene\b/, 'Higiene'], [/\bordenamiento\b/, 'Ordenamiento'], [/\bgoiep\b/, 'GOIEP'],
        [/\btransito\b/, 'Tránsito'], [/\blogistica\b/, 'Logística'], [/fuera de operatoria/, 'Fuera de operatoria']];
      a.derivado = { a: (destinos.find(([re]) => si(re)) || [])[1] || '' };
    }
    if (si(/\bno (?:se pudo|se puede|se pudieron|se logr\w*|pudimos|podemos|logramos)\b(?! (?:identificar|constatar|ubicar|visualizar|ver|fotografiar|sacar|tomar|contactar|comunicar|establecer))|\bimposible (?:actuar|proceder|intervenir|realizar)|\bpor falta de (?:apoyo|personal|policia)/)) {
      a.noSePudo = { motivo: si(/falta de (?:apoyo|personal|policia)|sin (?:apoyo|personal|presencia) (?:de )?(?:la )?polici/) ? 'Falta apoyo policial'
        : si(/entorpec|terceros/) ? 'Terceros entorpecen el procedimiento' : '' };
    }
    if (!a.disuasion && !a.desalojo && !a.derivado && !a.noSePudo && si(/\b(?:puestos? con permiso|(?:presenta|exhibe|muestra|posee|tiene|cuenta con) (?:el |su )?permiso|permiso (?:vigente|al dia|en regla))/)
      && !si(/\bno (?:presenta|exhibe|muestra|posee|tiene|cuenta con) (?:el |su )?permiso/)) {
      a.sinAccion = { expediente: (/\bEX-?\s?\d{4}[-\w]*/i.exec(texto) || [''])[0].trim() };
    }
    const extra = { agresion: si(/\bagresion|\bagred(?:e|io|en|ieron|ido|ida)\b/) && !si(/\b(sin|no hubo) agresion/), terceros: si(/\bentorpec/),
      fiscalia: null, same: si(/\bsame\b|\bambulancia\b/) && !si(/\bsin (?:same|ambulancia)/) };
    if (si(/\bfiscalia\b|\bfiscal de turno\b/)) {
      const motivos = [[/arma blanca|cuchillo/, 'Arma blanca'], [/agred|agresion/, 'Agresión'], [/entorpec/, 'Entorpecer'], [/resist/, 'Resistencia']];
      extra.fiscalia = { motivo: (motivos.find(([re]) => si(re)) || [])[1] || '', curso: si(/\bno (?:dio|da|dan|dieron) curso/) ? 'No dio curso' : si(/\b(?:dio|da|dan|dieron) curso/) ? 'Dio curso' : '' };
    }
    // Infractor: identificado solo si el chat trae su nombre o su documento.
    const dni = (/\b(?:dni|cuit|cuil|documento)\b\D{0,6}(\d[\d.\- ]{5,14}\d)/i.exec(texto || '') || ['', ''])[1].replace(/\D/g, '');
    const nombre = (/^\s*\*?(?:nombre(?: y apellido)?|apellido y nombre|infractor|raz[oó]n social|titular)\*?\s*:\s*([^\n,;]+)/im.exec(texto || '') || ['', ''])[1]
      .replace(/\s*\b(?:dni|cuit|cuil|documento)\b.*$/i, '').replace(/\*/g, '').trim();
    const infractor = { nombre: /^(nn|no|sin|no se)\b/i.test(nombre) ? '' : nombre, documento: [7, 8, 11].includes(dni.length) ? dni : '' };
    const conexion = si(/clandestin|enganchad|colgad[oa] de la luz/) ? 'Clandestina' : si(/(?:toma|puesta|descarga) a tierra/) ? 'Toma a tierra'
      : si(/(?:no (?:posee|tiene)|sin) (?:la |ninguna )?conexion/) ? 'No posee' : '';
    return { acciones: a, extra, infractor, conexion };
  }

  // "¿Qué encontré?" de un acta. Si el chat no lo nombra, se deduce de lo secuestrado; si tampoco, vendedor ambulante.
  function encontradoDeActa(texto) {
    const dicho = subRelevamiento(String(texto || '').replace(/sin incidencias?/gi, ' '));
    if (dicho) return dicho;
    const s = sinAcentos(texto || '');
    if (/\b(ropa|indumentaria|remeras?|zapatillas|camisetas?|gorras?|medias|lentes|anteojos|juguetes?|bijouterie|carteras?|fundas?|perfumes?)\b/.test(s)) return 'MANTERO';
    if (/\b(gazebos?|mesas?|tablones?|caballetes?|sombrillas?)\b/.test(s)) return 'PUESTO SIN PERMISO';
    return 'VENDEDOR AMBULANTE';
  }

  // Acta de secuestro: si lo secuestrado es solo comida o bebida, y el texto legal ("Speech") según lo encontrado.
  function actaDeTexto(texto, tipo, sub) {
    if (tipo === 'Acta de intimación') return { intimacion: true };
    if (tipo !== 'Secuestro') return null;
    const s = sinAcentos(texto || '');
    const comida = /\b(alimentos?|comidas?|bebidas?|gaseosas?|cervezas?|aguas?|jugos?|helados?|panchos?|hamburguesas?|choripan(?:es)?|chori|empanadas?|sandwich(?:es|s)?|frutas?|verduras?|facturas|tortas?|golosinas|garrapinadas?|pochoclos?)\b/.test(s);
    const otros = /\b(ropa|indumentaria|remeras?|zapatillas|camisetas?|gorras?|medias|lentes|anteojos|juguetes?|bijouterie|accesorios|bolsos?|carteras?|celulares?|fundas?|cargadores?|electronic\w*|perfumes?|libros?|plantas|globos?|banderas?|mantas?|carros?|carrito|parrillas?|garrafas?|mesas?|gazebos?|conservadoras?|heladeras?|varios)\b/.test(s);
    const puesto = ['PARRILLA', 'PUESTO SIN PERMISO', 'PUESTO CON PERMISO', 'FOOD TRUCK', 'CARRO CARTONERO', 'COMERCIO'].includes(sub);
    return { alimentos: comida && !otros, dudoso: !comida && !otros, speech: !sub ? '' : puesto ? 'ocupacion' : 'venta' };
  }

  // Lo que el formulario pide y el chat puede traer: observaciones, policía e inspector.
  // Solo se toma lo que el texto dice; la fuerza policial, solo si la nombra (DIR, DOUC, Barrial, Comunal).
  function extrasDeTexto(texto, direcciones) {
    const limpio = String(texto || '').replace(/\s*<Se editó este mensaje\.?>/gi, '').replace(/@\u2068[^\u2069]*\u2069|@\d{6,}/g, '').replace(RE_INVIS, '');
    const plano = (s) => norm(s).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\b(av|avda|avenida|al|zona)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const dirs = (direcciones || []).map(plano).filter(Boolean);
    const zonas = new Set([...POLIGONOS, ...Object.keys(COMPARTIDO.sinDireccion)].map(plano));
    const lineas = [];
    for (const cruda of COMPARTIDO.lineasCalleZona(limpio.split(/\n/))) {
      const l = COMPARTIDO.sinComisaria(cruda.replace(/\*/g, '').trim());
      const p = plano(l);
      if (!p || zonas.has(p) || dirs.includes(p) || dirs.includes(p.replace(/^relevamiento /, ''))) continue;
      if (/^(relevamiento|recorrido( \d+)?|hoja de ruta|punto cronico|patrulla( \d+)?|no secuestro|secuestro|sin (incidencias?|novedades?))$/.test(p)) continue;
      if (/^reclamo\b/.test(p) && l.length < 40) continue;
      // Dirección y comentario en la misma línea: queda el comentario.
      const d = dirs.find((x) => /\d$/.test(x) && p.startsWith(x + ' '));
      const resto = d ? l.replace(/^.*?\d+\s*[,;.:()-]*\s*/, '') : l;
      if (resto && !/^sin (incidencias?|novedades?)\.?$/i.test(resto)) lineas.push(resto);
    }
    const s = sinAcentos(limpio).replace(/\s+/g, ' ');
    const policia = [];
    if (/\bD\.?I\.?R\b/.test(limpio)) policia.push('DIR');
    if (/\bdouc\b/.test(s)) policia.push('DOUC');
    if (/\b(policia|personal|oficial(es)?|agentes?)\s+(de\s+(la\s+)?)?barrial|\bpolicia de barrio\b/.test(s)) policia.push('BARRIAL');
    if (/\b(policia|personal|oficial(es)?|agentes?|comisaria)\s+(de\s+(la\s+)?)?(comunal|comuna|vecinal)\b/.test(s)) policia.push('COMUNAL');
    const sinPolicia = /\b(sin|no contamos con|no hay) (personal |apoyo |presencia )?(de )?(la )?(policia|policial)/.test(s);
    const insp = /^\s*\*?inspector(?:es|a|as)?\*?\s*:\s*(.+)$/im.exec(limpio);
    return {
      observaciones: lineas.join('. ').replace(/\.\s*\./g, '.').trim(),
      policia: sinPolicia ? [] : policia,
      policiaSinTipo: !sinPolicia && !policia.length && /\bpolici(a|al|as|ales)\b/.test(s),
      inspector: insp ? insp[1].trim() : '',
    };
  }

  function zonaDeTexto(texto, operativo) {
    const t = sinAcentos(texto);
    for (const z of ZONAS_POR_OPERATIVO[operativo] || []) {
      if (z === 'Otros') continue;
      const claves = ALIAS_ZONA[z] || [sinAcentos(z.replace(/ Estadio$/, ''))];
      if (claves.some((c) => t.includes(c))) return z;
    }
    return '';
  }

  // Zona "Otros": dónde se realiza el operativo. Es la línea corta sin números que sigue al tipo ("Relevamiento / Hoka run / ...").
  function lugarDeEvento(texto) {
    const lineas = String(texto || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const i = lineas.findIndex((l) => /^(?:relevamiento|recorrido\s*\d*|secuestro|disu[a-záéíóú]*n|evento)\b/i.test(l));
    const l = (lineas[i + 1] || '').replace(/[.,;:]+$/, '');
    if (i < 0 || !l || /\d/.test(l) || /\s+y\s+/i.test(l) || l.split(/\s+/).length > 4) return '';
    if (/^(?:sin|se|no|hay|con|en|av\.?|avenida|calle)\b/i.test(l)) return '';
    return l;
  }

  // Altura: "al 4200" → 4200. Si la altura termina en 00 se carga una más (3200 → 3201): en el callejero hay numeraciones que no existen.
  function alturaSISEP(direccion) {
    const m = direccion.match(/^(.*?)\s+(?:al\s+)?(\d+)\s*$/i);
    if (!m) return { dir: direccion, cambio: false };
    let altura = Number(m[2]);
    if (altura % 100 === 0 && altura > 0) altura += 1;
    const dir = `${m[1]} ${altura}`;
    return { dir, cambio: dir !== direccion };
  }

  function aplicarReglasCalle(zona, dir, tipo) {
    // Correcciones compartidas con Urbetrack (compartido/calles.js).
    // Sin dirección: dirección por defecto de la zona (compartido/calles.js), solo en relevamientos.
    if (!dir && tipo === 'No secuestro') {
      const mapa = COMPARTIDO.sinDireccion;
      const k = Object.keys(mapa).find((z) => z.toLowerCase() === String(zona).toLowerCase());
      if (k) return { dir: mapa[k], nota: 'sin dirección → ' + mapa[k] + ' (compartido)' };
    }
    for (const c of COMPARTIDO.correcciones) {
      if (c.zona !== '*' && c.zona.toLowerCase() !== String(zona).toLowerCase()) continue;
      if (dir && c.re.test(dir)) {
        const conAv = c.zonasConAv && c.zonasConAv.test(zona);
        const nuevo = c.fn ? c.fn(dir.match(c.re)) : (conAv && c.toAv ? c.toAv : c.to);
        if (nuevo && nuevo !== dir) return { dir: nuevo, nota: c.nota };
      }
    }
    for (const r of REGLAS_CALLE) {
      if (r.zona !== zona || r.activa === false) continue;
      if (r.vacia) {
        if (dir || tipo !== 'No secuestro') continue;
        return { dir: r.por, nota: r.nota };
      }
      const m = dir && dir.match(r.re);
      if (!m) continue;
      const nuevaDir = typeof r.por === 'function' ? r.por(m) : r.por;
      if (!nuevaDir) continue;
      return { dir: nuevaDir, nota: r.nota };
    }
    return null;
  }

  // "¿Qué encontré?" de SISEP para un reclamo, según el texto del chat. Sin coincidencia: SIN INCIDENCIAS.
  function encontradoDeReclamo(texto) {
    const s = sinNegados(texto);
    const reglas = [[/comida artesanal/, 'Comida artesanal'], [RE_FOOD, 'Food truck'], [/parrill/, 'Parrilla'],
      [/manter[oa]|\bmantas?\b/, 'Mantero'], [/puesto sin permiso/, 'Puesto sin permiso'], [/puesto con permiso/, 'Puesto con permiso'],
      [/vendedor|ambulante/, 'Vendedor ambulante'], [/artesan/, 'Artesano'], [/comercio/, 'Comercio'], [/cartonero|carro/, 'Carro cartonero']];
    const r = reglas.find(([re]) => re.test(s));
    return r ? r[1] : 'SIN INCIDENCIAS';
  }

  // "¿Se identifica al infractor?" según el chat: 'si' si se habló con el infractor o se tomaron sus datos;
  // 'no' si no había nadie o no se lo menciona.
  function infractorDeReclamo(texto) {
    const s = sinAcentos(texto || '');
    if (/no (se encuentra|hay|habia) (nadie|ningun|ninguna)|sin (responsable|infractor)|no se identifica/.test(s)) return 'no';
    if (/infractor|responsable|dni|se identifica|titular|dueno|duena|encargad|accede|se le (informa|indica|notifica)/.test(s)) return 'si';
    return 'no';
  }

  // "Reclamo.", "Reclamo Nº", "Por reclamo", "Atención de reclamo" al empezar un renglón: avisa que es un reclamo, no es parte de la dirección.
  const RE_RENGLON_RECLAMO = /^[\s*_•-]*(?:por\s+|atenci[oó]n\s+(?:de\s+)?)?reclamos?\b(?:\s+n(?:ro|[º°])?\.?(?=[\s:\d]))?[\s*_.:,;–-]*/i;
  const renglonesReclamo = (texto) => String(texto || '').split('\n').filter((l) => RE_RENGLON_RECLAMO.test(l));
  // Nº de reclamo: "S01234567/26" en cualquier parte, o 6 cifras o más pegadas a la palabra reclamo (no es una altura).
  function numeroDeReclamo(texto) {
    const conLetra = /\b[A-Z]\d{5,}\/\d{2}\b/.exec(texto || '');
    if (conLetra) return conLetra[0];
    return renglonesReclamo(texto).map((l) => (/^\d{6,}(?:\/\d{2,4})?\b/.exec(l.replace(RE_RENGLON_RECLAMO, '')) || [])[0]).find(Boolean) || '';
  }
  // La dirección escrita en el mismo renglón: "Reclamo. Córdoba 1710" → "Córdoba 1710".
  function direccionJuntoAReclamo(texto) {
    const resto = (renglonesReclamo(texto)[0] || '').replace(RE_RENGLON_RECLAMO, '').replace(/^(?:[A-Z]\d{5,}\/\d{2}|\d{6,}(?:\/\d{2,4})?)[\s.,:;–-]*/i, '').trim();
    return /^[^\d\n]*[a-záéíóúñ]{3}[^\d\n]*\s\d{1,5}\.?$/i.test(resto) ? resto.replace(/\.$/, '') : '';
  }

  // Arma la fila a partir de un reporte. cfg: { operativo, subnivel, zona, reglas, alturaAjuste }
  function prepararFila(rep, cfg) {
    rep = Object.assign({}, rep, { texto: COMPARTIDO.textoParque3F(rep.texto) });
    const tieneFotos = rep.fotos.length > 0;
    const d = clasificar(rep.texto, tieneFotos);
    if (rep.acta) {
      d.acta = rep.acta;
      if (/^AI/.test(rep.acta)) { d.tipo = 'Acta de intimación'; d.clasif = ''; } // mensaje con acta de secuestro y de intimación: una fila cada una
    }
    const notas = [];
    // "Punto crónico Monteagudo 100": el tipo escrito delante no es parte de la dirección.
    d.direccion = String(d.direccion || '').replace(/^(?:punto\s+cr[oó]nico|hoja\s+de\s+ruta|patrulla|derivad[oa])\b[\s:.,-]*(?=\S*[a-záéíóúñ])/i, '');
    // Lo encontrado escrito al lado de la altura ("Ramos Mejía 1398 mantero") no es parte de la dirección.
    const pegado = d.direccion && d.direccion.match(/^(.*?\d+)\s*[,;.:]?\s+(?:(?:\d+|un|una|dos|tres)\s+)?((?:manteros?|parrillas?|puestos?|vendedor(?:es)?|food ?trucks?|artesan[oa]s?|comida artesanal|carros? cartoneros?|comercios?)\b.*)$/i);
    // Lo mismo con un food truck escrito de cualquier manera.
    const pegadoFood = !pegado && d.direccion && d.direccion.match(/^(.*?\d+)\s*[,;.:]?\s+(.+)$/);
    if (pegadoFood && RE_FOOD.test(pegadoFood[2])) { d.direccion = pegadoFood[1].trim(); notas.push(`se quitó de la dirección: "${pegadoFood[2]}"`); }
    if (pegado) { d.direccion = pegado[1].trim(); notas.push(`se quitó de la dirección: "${pegado[2]}"`); }
    // "Reclamo. Córdoba 1710" debajo de "Relevamiento": la palabra no es parte de la dirección.
    d.direccion = d.direccion.replace(/^(?:por\s+|atenci[oó]n\s+(?:de\s+)?)?reclamos?\b[\s.:,;–-]*(?=\S*[a-záéíóúñ])/i, '');
    let observacion = d.observacion;
    if (!rep.texto && tieneFotos) observacion = 'Explicativa (foto sin texto)';
    if (!d.tipo && tieneFotos && d.direccion) { d.tipo = 'No secuestro'; d.clasif = 'Relevamiento'; }
    const soloDireccion = tieneFotos && !!d.direccion && norm(rep.texto) === norm(d.direccion);
    if (soloDireccion && (!d.tipo || d.tipo === 'No secuestro')) { d.tipo = 'No secuestro'; d.clasif = 'Relevamiento'; }
    // Reclamo: tipo Reclamo, con su Nº de expediente y lo encontrado. La primera línea ("PATRÓN 6289") no es dirección.
    let reclamo = null;
    // Pedido reenviado sin la palabra "Reclamo" ("Ingresó este reclamo. S01234567/26 LLERENA 3150").
    const conTipo = /^\s*(?:reclamo|relevamiento|recorrido\s*\d+|secuestro|disu[a-záéíóú]*n|punto cr[oó]nico|hoja de ruta|patrulla|derivad[oa]|evento)\b/i.test(rep.texto || '');
    const pedido = !conTipo && !d.acta ? COMPARTIDO.pedidoDeReclamo(rep.texto) : null;
    if (pedido) {
      d.tipo = 'Reclamo'; d.clasif = ''; d.direccion = pedido.direccion;
      reclamo = { origen: 'SI', expediente: pedido.numero, pedido: true, encontrado: encontradoDeReclamo(rep.texto), infractor: infractorDeReclamo(rep.texto) };
    }
    if (/^reclamo\b/i.test(String(rep.texto || '').trim())) {
      d.tipo = 'Reclamo'; d.clasif = ''; d.direccion = '';
      reclamo = { origen: 'SI', expediente: numeroDeReclamo(rep.texto),
        encontrado: encontradoDeReclamo(rep.texto), infractor: infractorDeReclamo(rep.texto) };
      // Sin dirección: la de la zona que nombra el texto (ej. "Liniers"), como en Urbetrack.
      const zonaReclamo = zonaDeTexto(rep.texto, 'Venta ilegal');
      const mapaReclamo = COMPARTIDO.sinDireccion;
      const kz = Object.keys(mapaReclamo).find((z) => z.toLowerCase() === String(zonaReclamo || '').toLowerCase());
      if (kz) d.direccion = mapaReclamo[kz];
      // Sin zona ni otra dirección: la del encabezado ("Reclamo S01234567/26 - PATRÓN 6289").
      else {
        const enc = /\/\d{2}[\s:.,-]+([a-záéíóúñ][^\d\n]*\s\d{1,5})\s*$/im.exec(String(rep.texto).trim().split('\n')[0]);
        if (enc) d.direccion = enc[1].trim();
        else d.direccion = direccionJuntoAReclamo(rep.texto);
      }
    }
    // El reclamo se nombra en otro renglón o con "Por reclamo": el tipo no cambia, pero en SISEP se origina en un reclamo.
    if (!reclamo && renglonesReclamo(rep.texto).length) reclamo = { origen: 'SI', expediente: numeroDeReclamo(rep.texto) };

    const op = cfg.operativo;
    const esEvento = op === 'Evento masivo' || op === 'Partido de fútbol';
    const subnivel = esEvento ? '' : (cfg.subnivel || '');
    let zona = '';
    if (esEvento) zona = cfg.zona || zonaDeTexto(rep.texto, op);
    else if (subnivel === 'Polígono') zona = cfg.zona || '';
    if (esEvento) d.clasif = d.tipo === 'No secuestro' ? 'Evento' : '';
    const zonaOtro = zona === 'Otros' ? (lugarDeEvento(rep.texto) || cfg.zonaOtro || '') : '';

    // Disuasión sin dirección: no se carga, en cualquier zona.
    const sacar = !d.direccion && COMPARTIDO.descartarSinDireccion.some((r) => (r.zona === '*' || sinAcentos(r.zona) === sinAcentos(zona || '')) && r.re.test(rep.texto || ''));
    // Un aviso ("19:00 hs ...") no es una dirección: queda sin dirección y no se le pone la por defecto de la zona.
    // Una frase larga con un horario ("realizamos un relevamiento de 12:00 a 13:00 hs...") es un relato, no un aviso.
    const relato = !!d.tipo && d.direccion.split(/\s+/).length > 12;
    if (relato) { notas.push('la frase con horario no es la dirección'); d.direccion = ''; }
    const avisoDir = !!d.direccion && COMPARTIDO.esAviso(d.direccion);
    if (avisoDir) notas.push(`no es una dirección (aviso): "${d.direccion}"`);
    let dir = avisoDir ? '' : d.direccion;
    let reglaCambio = false; // una regla fijó la altura (ej. tope 1700): no se le suma uno
    if (cfg.reglas && !avisoDir) { // sin zona (Patrulla) solo aplican las reglas generales ('*')
      const r = aplicarReglasCalle(zona, dir, d.tipo);
      if (r) {
        notas.push(`regla de calle: "${dir || '(vacío)'}" → "${r.dir}" (${r.nota})`);
        // Solo cuenta si la regla cambió la altura (no un nombre).
        if (dir && (/(\d+)[a-z]?$/i.exec(dir) || [])[1] !== (/(\d+)[a-z]?$/i.exec(r.dir) || [])[1]) reglaCambio = true;
        dir = r.dir;
      }
    }
    const dirOriginal = dir;
    let direccion = dir;
    const esTope = COMPARTIDO.topes.some((re) => re.test(dir || ''));
    if (cfg.alturaAjuste && dir && !reglaCambio && !esTope) {
      const a = alturaSISEP(dir);
      if (a.cambio) { direccion = a.dir; notas.push(`altura 00: "${dir}" → "${a.dir}" (si no existe, usar la original)`); }
    }

    // Una dirección tiene que tener altura o cruce (" y "). Si no, el texto no es dirección.
    if (direccion && (/^\d+$/.test(direccion) || (!/\d/.test(direccion) && !/\s+y\s+/i.test(direccion)))) { notas.push(`no es una dirección: "${direccion}"`); direccion = ''; }
    // Sin zona en el perfil (Patrulla) y sin dirección: si el texto nombra un parque, la dirección por defecto de ese parque.
    // Si no se sabe el parque, queda sin dirección y no se carga.
    // Parque 3 de Febrero: con foto se carga siempre, aunque el chat nombre un lugar del parque ("Rosedal", "Lago") o traiga una frase.
    const en3F = tieneFotos && (sinAcentos(zona || '') === 'parque 3 de febrero' ? !!d.tipo || /parque 3 de febrero/i.test(rep.texto || '')
      : !zona && /parque 3 de febrero/i.test(rep.texto || ''));
    if (!direccion && (en3F || (!zona && !avisoDir)) && !sacar && d.tipo !== 'Secuestro' && d.tipo !== 'Reclamo') {
      const mapa = COMPARTIDO.sinDireccion;
      const t = sinAcentos(en3F ? 'Parque 3 de Febrero' : rep.texto || '');
      const parque = Object.keys(mapa).filter((z) => /^(?:parque\s|plaza arenales$)/i.test(z) && t.includes(sinAcentos(z)))
        .sort((a, b) => b.length - a.length)[0];
      if (parque) {
        direccion = mapa[parque];
        notas.push(`sin dirección → ${direccion} (${parque})`);
        if (!d.tipo) { d.tipo = 'No secuestro'; d.clasif = 'Relevamiento'; }
      }
    }
    // Misma normalización que Urbetrack (nombres, Av, tipeos, intersecciones), cuando la página carga urbe-logica.js.
    const reglaTexto = COMPARTIDO.textoRegla.find((r) => sinAcentos(r.zona) === sinAcentos(zona || '') && r.re.test(rep.texto || ''));
    if (reglaTexto && reglaTexto.to !== direccion) { notas.push(reglaTexto.nota); direccion = reglaTexto.to; }
    const normalizar = root.UrbeTransform && root.UrbeTransform.normalizarDireccion;
    if (normalizar && direccion) {
      const n = normalizar(direccion, zona);
      if (n && n.direccion && n.direccion !== direccion) { notas.push(`normalizada: "${direccion}" → "${n.direccion}"`); direccion = n.direccion; }
      (n && n.avisos || []).forEach((a) => notas.push(a));
    }

    const sinCarga = COMPARTIDO.descartarTexto.some((r) => r.re.test(rep.texto || ''));
    const incluir = !!direccion && tieneFotos && !sinCarga && !sacar;
    if (!tieneFotos && (direccion || d.tipo)) observacion = observacion || 'Sin foto (obligatoria): no se carga';
    // Disuasión: vale lo que dice el relato ("vendedores con mantas" → MANTERO) aunque después ponga "Sin incidencias".
    const esDisuasion = COMPARTIDO.hayDisuasion(rep.texto);
    const textoSub = esDisuasion ? String(rep.texto).replace(/\bsin\s+inc\S*/gi, ' ') : rep.texto;
    const subclasif = soloDireccion && d.tipo === 'No secuestro'
      ? (esEvento ? 'Relevamiento sin incidencia' : 'SIN INCIDENCIAS')
      : d.clasif === 'Evento' ? (esDisuasion ? 'Disuasión' : 'Relevamiento sin incidencia')
      // Disuasión sin decir a quién ("Disuasión de jugos"): no puede ser SIN INCIDENCIAS, que en SISEP esconde la acción.
      : d.clasif === 'Relevamiento' ? (subRelevamiento(textoSub) || (esDisuasion ? 'VENDEDOR AMBULANTE' : 'SIN INCIDENCIAS'))
      // Secuestro: lo encontrado, para "¿Qué encontré?" (no puede ser SIN INCIDENCIAS).
      : d.tipo === 'Secuestro' || d.tipo === 'Acta de intimación' ? encontradoDeActa(rep.texto) : '';

    // Otras casillas de "¿Qué encontré?" que el texto nombra además de la principal (solo SISEP; Urbetrack lleva una).
    const subExtra = (d.clasif === 'Relevamiento' || d.tipo === 'Secuestro' || d.tipo === 'Acta de intimación') && subclasif !== 'SIN INCIDENCIAS' && !soloDireccion
      ? subsRelevamiento(d.clasif === 'Relevamiento' ? textoSub : String(rep.texto || '').replace(/sin incidencias?/gi, ' ')).filter((x) => x !== subclasif && x !== 'SIN INCIDENCIAS')
      : [];
    const extras = extrasDeTexto(rep.texto, [d.direccion, dirOriginal, direccion]);
    Object.assign(extras, accionesDeTexto(rep.texto), { acta: actaDeTexto(rep.texto, d.tipo, subclasif) });
    // "¿Qué hice?": si el texto no lo dice, Control sin acción (en secuestros y actas lo hecho es el acta).
    const ac = extras.acciones;
    if (d.tipo !== 'Secuestro' && d.tipo !== 'Acta de intimación' && !ac.disuasion && !ac.desalojo && !ac.derivado && !ac.noSePudo && !ac.sinAccion) {
      ac.sinAccion = { expediente: '' };
    }
    if ((d.tipo === 'Secuestro' || d.tipo === 'Acta de intimación') && !subRelevamiento(String(rep.texto || '').replace(/sin incidencias?/gi, ' '))) {
      notas.push(`el chat no dice qué se encontró: se puso ${subclasif}`);
    }
    if (d.tipo === 'Acta de intimación' && !d.acta) notas.push('intimación sin Nº de acta en el chat');
    // Inspector: si el texto no lo dice, quien mandó el mensaje. Un teléfono sin agendar no es un nombre.
    if (!extras.inspector) {
      const quien = String(rep.remitente || '').replace(RE_INVIS, '').replace(/^~\s*/, '').trim();
      if (/[a-záéíóúñ]/i.test(quien) && !/\d{6,}/.test(quien.replace(/[\s()+-]/g, ''))) extras.inspector = quien;
    }

    return {
      id: 0, incluir, fecha: rep.dt, direccion, dirOriginal, observacion, operativo: op, subnivel,
      turno: turnoPorHora(rep.dt, subnivel), zona, zonaOtro, tipo: d.tipo, clasif: d.clasif, subclasif, subExtra,
      acta: d.acta, articulos: d.articulos, bultos: d.bultos, fotos: rep.fotos, videos: rep.videos,
      remitente: rep.remitente, texto: rep.texto, notas, errores: [], estado: '', reclamo, extras,
    };
  }

  // Errores que impiden cargar la fila. nombresFotos: Set de nombres en minúsculas (opcional).
  function validar(f, nombresFotos) {
    const e = [];
    const lista = ZONAS_POR_OPERATIVO[f.operativo];
    if (!lista) e.push('Operativo inválido');
    if (f.operativo === 'Venta ilegal' && f.subnivel === 'Polígono' && !POLIGONOS.includes(f.zona)) {
      e.push(f.zona ? `Zona inválida: "${f.zona}"` : 'Falta la zona (Polígono)');
    }
    if (lista && f.operativo !== 'Venta ilegal' && f.operativo !== 'Fuera de operatoria') {
      if (!f.zona) e.push('Falta el lugar del evento');
      else if (f.zona === 'Otros' && !f.zonaOtro) e.push('"Otros": falta escribir dónde se realiza el operativo');
      else if (!lista.includes(f.zona)) e.push(`Lugar inválido: "${f.zona}"`);
    }
    if (!TIPOS.includes(f.tipo)) e.push('Tipo de procedimiento inválido');
    if (f.tipo === 'Secuestro') {
      if (!f.acta) e.push('Falta el acta de secuestro');
      else if (!/^AS\d+$/.test(f.acta)) e.push(`Acta con formato inválido: "${f.acta}"`);
    }
    if (f.tipo === 'No secuestro') {
      if (!f.clasif) e.push('Falta la clasificación');
      if (f.clasif === 'Relevamiento' && !SUB_RELEVAMIENTO.includes(f.subclasif)) e.push('Falta la subclasificación');
      if (f.clasif === 'Evento' && !SUB_EVENTO.includes(f.subclasif)) e.push('Falta la subclasificación del evento');
    }
    if (f.tipo === 'Secuestro') {
      for (const p of precintosDe(f.precintos)) {
        if (!/^\d+$/.test(p.numero)) e.push(`Precinto "${p.numero}": van solo números`);
        if (p.rubro && !p.categoria) e.push(`Precinto ${p.numero}: el rubro "${p.rubro}" no es una opción de SISEP`);
        if (p.cantidad && !/^\d+$/.test(p.cantidad)) e.push(`Precinto ${p.numero}: la cantidad va en números`);
      }
    }
    if (!f.direccion) e.push('Falta la dirección');
    else if (!/\d/.test(f.direccion) && !/ y /i.test(f.direccion)) e.push('Dirección sin altura: revisar');
    if (f.incluir && !f.fotos.length) e.push('Sin foto (obligatoria): no sale en ninguna descarga');
    if (f.fotos.length > MAX_FOTOS) e.push(`Más de ${MAX_FOTOS} fotos (${f.fotos.length})`);
    if (nombresFotos) {
      const faltan = f.fotos.filter((n) => !nombresFotos.has(n.toLowerCase()));
      if (faltan.length) e.push(`Fotos no encontradas en la carpeta: ${faltan.join(', ')}`);
    }
    return e;
  }

  function estadoDe(f) {
    if (!f.incluir) return 'no se carga';
    return f.errores.length ? 'revisar' : 'lista';
  }

  // Revisa la fila en su conjunto (errores y estado). Se usa al convertir y al editar en la interfaz.
  function completar(f, nombresFotos) {
    f.errores = validar(f, nombresFotos);
    f.estado = estadoDe(f);
    return f;
  }

  // cfg: { operativo, subnivel, zona, ventanaMin, dmy, reglas, alturaAjuste }
  // nombresFotos: Set en minúsculas (opcional)
  function convertir(texto, cfg, nombresFotos) {
    const textoChat = texto;
    texto = COMPARTIDO.textoSectores(texto);
    const c = Object.assign({ operativo: 'Venta ilegal', subnivel: 'Polígono', zona: '', ventanaMin: 5, dmy: true,
      reglas: true, alturaAjuste: true }, cfg || {});
    const reportes = agrupar(leerMensajes(texto, c.dmy), c.ventanaMin);
    const filas = reportes.map((rep, i) => {
      const f = prepararFila(rep, c);
      f.id = i + 1;
      return f;
    });
    // Chat con sectores: el JSON lleva el mensaje tal como se escribió. El script de SISEP reconoce por ese texto lo que ya cargó.
    if (texto !== textoChat) {
      const original = new Map();
      for (const m of leerMensajes(textoChat, c.dmy)) { const [archivo, pie] = separarAdjunto(m.texto); if (archivo && pie) original.set(archivo, pie.replace(RE_EDITADO, '').trim()); }
      const parque = COMPARTIDO.textoParque3F;
      for (const f of filas) { const o = original.get(f.fotos[0]); if (o && /sector/i.test(o)) f.textoOriginal = parque(o); }
    }
    // Reclamo sin dirección: la del pedido con el mismo número, si está en el chat.
    for (const f of filas.filter((x) => x.reclamo && !x.direccion && x.reclamo.expediente)) {
      const p = filas.find((x) => x !== f && x.reclamo && x.direccion && x.reclamo.expediente === f.reclamo.expediente);
      if (p) { f.direccion = p.direccion; f.incluir = f.fotos.length > 0; f.notas.push(`dirección tomada del pedido del reclamo: "${p.direccion}"`); }
    }
    // Pedido de reclamo sin foto: no se carga (la foto es obligatoria). Se carga la visita con foto del mismo número.
    for (const f of filas.filter((x) => x.reclamo && x.reclamo.pedido && !x.fotos.length)) {
      const visita = filas.some((x) => x.reclamo && x.reclamo.expediente === f.reclamo.expediente && x.incluir && x.fotos.length);
      f.observacion = visita ? 'Pedido de reclamo: se carga la visita con foto del mismo número' : 'Reclamo sin foto: no se carga hasta tener la foto de la visita';
    }
    const vistas = new Set();
    for (const f of filas) {
      completar(f, nombresFotos);
      if ((f.tipo === 'Secuestro' || f.tipo === 'Acta de intimación') && f.acta && f.incluir) {
        if (vistas.has(f.acta)) { f.incluir = false; f.errores.push('Acta repetida en el chat'); }
        else vistas.add(f.acta);
      }
      f.estado = estadoDe(f);
    }
    const resumen = {
      total: filas.length,
      lista: filas.filter((f) => f.estado === 'lista').length,
      revisar: filas.filter((f) => f.estado === 'revisar').length,
      noSeCarga: filas.filter((f) => f.estado === 'no se carga').length,
      alturasAjustadas: filas.filter((f) => f.notas.some((n) => n.startsWith('altura 00'))).length,
    };
    return { filas, resumen };
  }

  const pad2 = pad;
  function fechaLocalISO(dt) {
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}T${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:00`;
  }

  // Disuasión en evento o partido: en SISEP es una acción ("¿Qué hice?"), y "¿Qué encontré?" es el infractor.
  // Si el chat no lo nombra, MANTERO, igual que en Urbetrack.
  const esDisuasionEvento = (f) => f.tipo === 'No secuestro' && f.clasif === 'Evento' && f.subclasif === 'Disuasión';
  function encontradoParaJson(f) {
    if (!esDisuasionEvento(f)) return f.subclasif || '';
    const s = subRelevamiento(String(f.texto || '').replace(/sin incidencias?/gi, ' '));
    return s || 'MANTERO';
  }
  function extrasParaJson(f) {
    if (!f.extras || !esDisuasionEvento(f)) return f.extras || null;
    return Object.assign({}, f.extras, { acciones: Object.assign({}, f.extras.acciones, { disuasion: true, sinAccion: null }) });
  }

  // JSON que lee el script de Tampermonkey (schema vna-filas-v2). Solo filas incluir=true.
  function filasAJson(filas, chat) {
    return {
      schema: 'vna-filas-v2',
      generado: new Date().toISOString(),
      chat: chat || '',
      filas: filas.map((f) => ({
        id: f.id, incluir: !!f.incluir, fecha: fechaLocalISO(f.fecha), direccion: f.direccion,
        observacion: f.observacion, operativo: f.operativo, subnivel: f.subnivel, turno: f.turno || '',
        zona: f.zona, zonaOtro: f.zona === 'Otros' ? f.zonaOtro || '' : '', tipo: f.tipo, clasif: f.clasif, subclasif: encontradoParaJson(f), subclasifExtra: esDisuasionEvento(f) ? [] : (f.subExtra || []).filter((x) => x !== f.subclasif), acta: f.acta,
        articulos: f.articulos, bultos: f.bultos, fotos: f.fotos, videos: f.videos,
        remitente: f.remitente, texto: f.textoOriginal || f.texto, reclamo: f.reclamo || null,
        // Altura más cercana cuando la dirección es un cruce (SISEP puede no encontrarlo).
        direccionAlt: / y /i.test(f.direccion || '') ? (COMPARTIDO.alturaDeCruce(f.direccion) || f.direccionAlt || '') : '',
        extras: extrasParaJson(f), precintos: f.tipo === 'Secuestro' ? precintosDe(f.precintos) : [],
      })),
    };
  }

  // El mismo contenido del JSON como planilla, con las columnas que lee el script de Tampermonkey.
  const COLUMNAS_SISEP = ['ID', 'Incluir', 'Fecha', 'Hora', 'Dirección', 'Observación', 'Operativo', 'Subnivel', 'Turno', 'Zona',
    'Tipo de procedimiento', 'Clasificación de servicio', 'Subclasificación', 'Nº de acta de secuestro', 'Artículos', 'Bultos',
    'Fotos', 'Videos (no se cargan)', 'Remitente', 'Texto', 'Otros rubros', 'Lugar (Otros)', 'Dirección alternativa',
    'Reclamo', 'Nº de reclamo', 'Observaciones del formulario', 'Datos internos (no editar)'];
  function filasAHoja(filas, chat) {
    const dos = (s) => s.split('-').reverse().join('/');
    return {
      columnas: COLUMNAS_SISEP,
      filas: filasAJson(filas, chat).filas.filter((f) => f.incluir).map((f) => {
        const [fecha, hora] = f.fecha.split('T');
        const r = f.reclamo || (f.tipo === 'Reclamo' ? { origen: 'SI' } : null);
        const valores = [f.id, 'SI', dos(fecha), hora.slice(0, 5), f.direccion, f.observacion, f.operativo, f.subnivel, f.turno, f.zona,
          f.tipo, f.clasif, f.subclasif, f.acta, f.articulos, f.bultos,
          (f.fotos || []).join('; '), (f.videos || []).join('; '), f.remitente, f.texto, (f.subclasifExtra || []).join('; '), f.zonaOtro, f.direccionAlt,
          r ? 'SI' : 'NO', (r && r.expediente) || '', (f.extras && f.extras.observaciones) || '',
          JSON.stringify({ reclamo: f.reclamo, extras: f.extras, precintos: f.precintos })];
        return Object.fromEntries(COLUMNAS_SISEP.map((c, i) => [c, valores[i]]));
      }),
    };
  }

  const API = { POLIGONOS, EVENTO, PARTIDO, ZONAS_POR_OPERATIVO, TIPOS, SUB_RELEVAMIENTO, SUB_EVENTO, REGLAS_CALLE,
    convertir, validar, completar, filasAJson, filasAHoja, precintosDe, PRECINTO_RUBROS, encontradoDeActa, alturaSISEP, aplicarReglasCalle, zonaDeTexto };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.VNA = API;
})(typeof window !== 'undefined' ? window : globalThis);
