(function () {
  const VNA = window.VNA, UB = window.UrbeTransform;
  const PERFIL = 'distrito-govna';
  const IMG_RE = /\.(jpe?g|png|webp|gif|heic|mp4|opus|ogg|m4a|pdf)$/i;
  const USIG = 'https://ws.usig.buenosaires.gob.ar/rest/normalizar_y_geocodificar_direcciones?';
  const USIG_REV = 'https://ws.usig.buenosaires.gob.ar/geocoder/2.2/reversegeocoding?';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let filas = [], chatNombre = '', chatTexto = '', nombresFotos = null;
  let subnivelDeTitulo = false, zonaDeTitulo = false, corriendoUsig = false;

  // Tipo de archivo que espera Urbetrack para cada operativo.
  const tipoUrbe = () => ({ 'Evento masivo': 'evento', 'Partido de fútbol': 'futbol' })[$('operativo').value] || null;
  // Fuera de operatoria: como Venta ilegal pero sin subnivel ni zona, y solo para SISEP (Urbetrack no lo lleva).
  const esFuera = () => $('operativo').value === 'Fuera de operatoria';
  const esVenta = () => $('operativo').value === 'Venta ilegal' || esFuera();

  // Fecha como la lee Urbetrack (ej. "7/12/2026, 11:28 a. m.")
  function stampDe(d) {
    const h = d.getHours(), mm = String(d.getMinutes()).padStart(2, '0');
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}, ${h % 12 || 12}:${mm} ${h < 12 ? 'a' : 'p'}. m.`;
  }
  const fechaIso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  // Texto de la fila tal como lo lee Urbetrack.
  // Infractor que nombra el texto, con las opciones de Urbetrack.
  function infractorUrbe(texto) {
    const t = String(texto || '');
    if (((window.CALLES_COMPARTIDAS || {}).esFoodTruck || (() => false))(t)) return 'FOOD TRUCK';
    const r = [[/parrilla/i, 'PARRILLA'], [/manter[oa]|\bmantas?\b/i, 'MANTERO'], [/comida artesanal/i, 'COMIDA ARTESANAL'], [/artesan/i, 'ARTESANO'],
      [/\bcomercios?\b/i, 'COMERCIO'], [/vendedor|ambulante|puesto/i, 'PUESTO DE VENTA AMBULANTE']].find(([re]) => re.test(t));
    return r ? r[1] : '';
  }
  // Tipo que solo existe en Urbetrack, escrito al principio del mensaje ("Punto crónico", "Hoja de ruta"...).
  function tipoSoloUrb(f) {
    if (f.tipo === 'Reclamo') return 'Reclamo';
    const m = TIPOS_SOLO_URB.exec(String(f.texto || '').trim());
    if (!m) return '';
    return /^rec/i.test(m[1]) ? 'Reclamo' : /^hoja/i.test(m[1]) ? 'Hoja de ruta' : /^punto/i.test(m[1]) ? 'Punto crónico' : /^patr/i.test(m[1]) ? 'Patrulla' : 'Derivado';
  }
  // El mismo mensaje leído por los dos motores: misma foto y casi la misma hora (una foto puede reenviarse más tarde).
  const compartenFoto = (a, b) => Math.abs(a.fecha - b.fecha) <= 10 * 60000 && (a.fotos || []).some((x) => (b.fotos || []).includes(x));

  function captionUrbetrack(f, zona) {
    const especial = tipoSoloUrb(f);
    if (especial) {
      const destino = especial === 'Derivado' ? (/\bferias?\b|higiene|ordenamiento/i.exec(f.texto || '') || [''])[0] : '';
      return [especial, zona, f.direccion, destino, 'Sin incidencias'].filter(Boolean).join('\n');
    }
    // La intimación se arma como un secuestro y después se le pone su tipo (ponerActa).
    if (f.tipo === 'Acta de intimación') return ['Secuestro', zona, f.direccion, 'AS00000'].join('\n');
    if (esVenta()) {
      const disuasion = /disu[a-záéíóú]*n\b/i.test(f.texto || '');
      const tipoW = f.tipo === 'Secuestro' ? 'Secuestro' : (disuasion ? 'Disuasión' : 'Relevamiento');
      const lineas = [tipoW, zona, f.direccion];
      // En el secuestro, el detalle es el infractor que dice el chat; si no lo dice, queda PUESTO DE VENTA AMBULANTE.
      if (f.tipo === 'Secuestro') {
        if (f.acta) lineas.push(f.acta);
        if (f.subclasif && f.subclasif !== 'SIN INCIDENCIAS') lineas.push(f.subclasif);
      }
      else lineas.push(f.subclasif || 'Sin incidencias');
      return lineas.join('\n');
    }
    // Evento masivo y partido de fútbol: Evento (o Disuasión con su infractor si lo dice el texto).
    if (f.tipo === 'Secuestro') return ['Secuestro', zona, f.direccion, f.acta, infractorUrbe(f.texto)].filter(Boolean).join('\n');
    if (f.subclasif === 'Disuasión') {
      const lineas = ['Disuasión', zona, f.direccion];
      const infra = infractorUrbe(f.texto);
      if (infra) lineas.push(infra);
      return lineas.join('\n');
    }
    return ['Evento', zona, f.direccion].join('\n');
  }

  // Solicitante de Urbetrack: patrulla, polígono, u operativo si es un evento o partido.
  const solicitanteUrbe = () => !esVenta() ? 'OPERATIVO' : $('subnivel').value === 'Patrulla' ? 'PATRULLA' : 'POLIGONO';

  // Evento o partido con zona "Otros": SISEP pide escribir el lugar. Si no se escribe, va el nombre del chat.
  const nombreChatLimpio = () => chatNombre.replace(/^chat de whatsapp con\s*/i, '').replace(/\s*\(\d+\)$/, '').trim();
  const lugarOtro = () => $('zonaOtro').value.trim() || nombreChatLimpio();
  function mostrarOtro() {
    $('lblZonaOtro').style.display = !esVenta() && ($('zona').value === 'Otros' || filas.some((f) => f.zona === 'Otros')) ? '' : 'none';
    $('zonaOtro').placeholder = nombreChatLimpio() || 'Ej.: Parque Avellaneda';
  }

  // Acta de secuestro o de intimación: tipo de servicio, detalle y código de Urbetrack.
  const DETALLES_INTIMACION = ['COMERCIO', 'COMIDA ARTESANAL', 'FOOD TRUCK'];
  function ponerActa(fila, f) {
    const intim = f.tipo === 'Acta de intimación';
    if (!intim && !(f.tipo === 'Secuestro' && f.acta)) return;
    if (!/^(OFICIO|EVENTO|PARTIDO DE FUTBOL|HOJA DE RUTA|PUNTO CRÓNICO|RECLAMO)$/.test(fila.grupo)) return;
    const infra = infractorUrbe(f.subclasif) || 'PUESTO DE VENTA AMBULANTE';
    const antes = fila.caption.split('\n');
    fila.tipoServicio = intim ? 'INTIMACIÓN' : 'SECUESTRO';
    fila.categoria = fila.tipoServicio;
    fila.detalleServicio = intim && !DETALLES_INTIMACION.includes(infra) ? 'PUESTO DE VENTA AMBULANTE' : infra;
    fila.codigo = f.acta || '';
    fila.caption = [...(/^secuestro$/i.test(antes[0]) ? [] : [antes[0]]), intim ? 'Acta de intimación' : 'Secuestro',
      ...antes.slice(1).filter((l) => !/^AS\d+$|^sin incidencias$/i.test(l) && !INFRACTORES_URBE.test(l)), f.acta, fila.detalleServicio].filter(Boolean).join('\n');
  }
  const INFRACTORES_URBE = /^(artesano|comercio|comida artesanal|food truck|mantero|parrilla|puesto de venta ambulante)$/i;

  // Punto crónico con disuasión: Punto crónico – Disuasión – infractor que nombra el texto.
  function ponerDisuasion(fila, texto) {
    if (fila.grupo !== 'PUNTO CRÓNICO' || fila.tipoServicio !== 'RELEVAMIENTO') return;
    const t = String(texto || '');
    if (!/\bdisua[dsc]|\bdisu[a-záéíóú]*n\b/i.test(t) || /\b(?:sin|no se|no hubo|no se realiz[a-záéíóú]*) disua/i.test(t)) return;
    const infra = infractorUrbe(t);
    fila.tipoServicio = 'DISUASIÓN';
    fila.detalleServicio = infra && infra !== 'PARRILLA' ? infra : 'PUESTO DE VENTA AMBULANTE';
    const lineas = fila.caption.split('\n').filter((l) => !/^sin incidencias$/i.test(l));
    fila.caption = [lineas[0], 'Disuasión', ...lineas.slice(1), fila.detalleServicio].join('\n');
  }

  const SIN_ZONA = 'Patrulla'; // ocupa el lugar de la zona al armar la fila; después se saca

  // La foto es obligatoria en los dos sistemas. Si se eligió la carpeta, tiene que estar ahí.
  const tieneFoto = (f) => (f.fotos || []).some((n) => !nombresFotos || nombresFotos.has(n.toLowerCase()));

  // Una fila de la tabla → su fila de Urbetrack: { fila } o { error }.
  function filaUrbetrackDe(f) {
    const especial = tipoSoloUrb(f);
    // Patrullas no llevan zona en el perfil: si el texto nombra un parque, se toma de ahí. El formulario de
    // Urbetrack no pide zona: sin parque, la fila sale igual.
    const patrulla = esVenta() && $('subnivel').value === 'Patrulla';
    const zona = f.zona || (esVenta() ? VNA.zonaDeTexto(f.texto || '', 'Venta ilegal') : '') || '';
    if (!zona && !patrulla) return { error: 'falta la zona' };
    const origen = f.dirUrbe && f.direccion === f.dirSisep ? Object.assign({}, f, { direccion: f.dirUrbe }) : f;
    const r = UB.filaDesdeTexto(captionUrbetrack(origen, zona === 'Otros' ? lugarOtro() : zona || SIN_ZONA), stampDe(f.fecha), tipoUrbe());
    if (r.error) return { error: r.error };
    const fila = r.filas[0];
    if (!zona) fila.caption = fila.caption.split('\n').filter((l) => l !== SIN_ZONA).join('\n');
    if (especial || f.tipo === 'Acta de intimación') ponerActa(fila, f);
    if (especial) ponerDisuasion(fila, f.texto);
    if (especial === 'Reclamo' && f.reclamo && f.reclamo.expediente) fila.numeroOrdenSap = f.reclamo.expediente;
    fila.files = (f.fotos || []).slice();
    fila.solicitante = solicitanteUrbe();
    return { fila };
  }

  // Las dos descargas llevan exactamente las mismas filas: si una no puede ir a un sistema, no va a ninguno y se avisa.
  function filasParaCargar() {
    const sisep = [], urbe = [], fuera = [];
    for (const f of filas.filter((x) => x.incluir)) {
      const r = !(f.fotos || []).length ? { error: 'sin foto' } : !tieneFoto(f) ? { error: 'la foto no está en la carpeta' }
        : !VNA.TIPOS.includes(f.tipo) ? { error: 'falta elegir el tipo' } : !f.direccion ? { error: 'falta la dirección' } : esFuera() ? { fila: null } : filaUrbetrackDe(f);
      if (r.error) fuera.push(`fila ${f.id}: ${r.error}`);
      else { sisep.push(f); if (r.fila) urbe.push(r.fila); }
    }
    return { sisep, urbe, fuera };
  }

  // Normalización de Urbetrack (nombres, Av., tipeos, intersecciones) aplicada al procesar y al editar.
  function normalizarFila(f) {
    if (!f.direccion) return;
    const r = UB.normalizarDireccion(f.direccion, f.zona);
    if (r.direccion && r.direccion !== f.direccion) {
      f.notas.push(`normalizada: "${f.direccion}" → "${r.direccion}"`);
      f.direccion = r.direccion;
    }
    (r.avisos || []).forEach((a) => f.notas.push(a));
  }

  function recalcular(f) {
    f.zonaOtro = f.zona === 'Otros' ? lugarOtro() : '';
    f.errores = VNA.validar(f, nombresFotos);
    if (f.usig === 'no') f.errores.push('USIG no encuentra esta dirección (revisar tipeo o altura)');
    f.estado = f.incluir ? (f.errores.length ? 'revisar' : 'lista') : 'no se carga';
  }

  function visible(f) {
    const iso = fechaIso(f.fecha);
    const desde = $('desde').value, hasta = $('hasta').value;
    return (!desde || iso >= desde) && (!hasta || iso <= hasta);
  }

  const claseDe = (f) => (f.estado === 'lista' ? 'lista' : f.estado === 'revisar' ? 'revisar' : 'nocarga');

  function renderTabla() {
    if (!filas.length) return;
    const zonas = VNA.ZONAS_POR_OPERATIVO[$('operativo').value] || [];
    const sinZona = esVenta() && (esFuera() || $('subnivel').value !== 'Polígono');
    const filasHtml = filas.map((f, i) => {
      const subs = f.tipo === 'Secuestro' || f.tipo === 'Acta de intimación' ? VNA.SUB_RELEVAMIENTO.filter((t) => t !== 'SIN INCIDENCIAS') : f.tipo === 'No secuestro' ? (f.clasif === 'Evento' ? VNA.SUB_EVENTO : VNA.SUB_RELEVAMIENTO) : [];
      const notas = [...(!f.incluir && f.observacion ? [`<div class="err">${esc(f.observacion)}</div>`] : []), ...f.errores.map((e) => `<div class="err">${esc(e)}</div>`), ...f.notas.map((n) => `<div class="nota">${esc(n)}</div>`)].join('');
      return `<tr class="r-${claseDe(f)}${visible(f) ? '' : ' oculta'}" data-i="${i}">
        <td class="num">${f.id}</td>
        <td><input type="checkbox" data-k="incluir" ${f.incluir ? 'checked' : ''}></td>
        <td class="fecha">${stampDe(f.fecha)}</td>
        <td class="c-notas"><div class="mensaje">${esc(String(f.texto || '').replace(/\s*\n\s*/g, ' / ') || '(sin texto)')}</div>${notas}</td>
        <td class="c-dir"><input type="text" data-k="direccion" value="${esc(f.direccion)}"></td>
        <td class="c-sel"><select data-k="tipo">${['', ...VNA.TIPOS].map((t) => `<option ${t === f.tipo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></td>
        <td class="c-sel"><select data-k="subclasif"><option></option>${subs.map((t) => `<option ${t === f.subclasif ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></td>
        <td class="c-sel"><select data-k="zona">${sinZona ? '<option value="">—</option>' : '<option value=""></option>' + zonas.map((z) => `<option ${z === f.zona ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></td>
        <td class="c-acta"><input type="text" data-k="acta" value="${esc(f.acta)}">${f.tipo === 'Secuestro' ? `<input type="text" data-k="precintos" value="${esc(f.precintos || '')}" placeholder="Precintos (solo SISEP): nº | rubro | artículo | cantidad; …" title="Un precinto: nº | rubro | artículo | cantidad. Varios: separados con punto y coma. Rubros: ${esc(Object.values(VNA.PRECINTO_RUBROS).flat().join(', '))}" style="margin-top:4px">` : ''}</td>
        <td><span class="fotos${(f.fotos || []).length ? '' : ' cero'}">${(f.fotos || []).length}</span></td>
      </tr>`;
    });
    // Un bloque por estado: para revisar, no se cargan y listas.
    for (const k of ['revisar', 'nocarga', 'lista']) {
      const idx = filas.map((f, i) => i).filter((i) => claseDe(filas[i]) === k);
      const n = idx.filter((i) => visible(filas[i])).length;
      $('cuerpo-' + k).innerHTML = idx.map((i) => filasHtml[i]).join('');
      $('n-' + k).textContent = n;
      $('tabla-' + k).hidden = !n;
      $('vacio-' + k).hidden = !!n;
      $('bloque-' + k).hidden = false;
    }
    $('vacio').hidden = true;
    $('filtro').hidden = false;
    mostrarOtro();
    actualizarResumen();
  }

  function actualizarResumen() {
    const { sisep, urbe, fuera } = filasParaCargar();
    const cuantas = (e) => filas.filter((f) => f.estado === e && visible(f)).length;
    const stat = (cls, n, l, ir) => `<${ir ? `a href="#bloque-${ir}"` : 'div'} class="stat ${cls}"><span class="stat-n">${n}</span><span class="stat-l">${l}</span></${ir ? 'a' : 'div'}>`;
    $('resumen').innerHTML = !filas.length ? '' :
      stat('s-revisar', cuantas('revisar'), 'Para revisar', 'revisar') + stat('s-nocarga', cuantas('no se carga'), 'No se cargan', 'nocarga') +
      stat('s-lista', cuantas('lista'), 'Listas para cargar', 'lista') +
      stat('s-total', sisep.length, 'Salen para SISEP') + stat('s-altura', urbe.length, 'Salen para Urbetrack');
    $('avisos').innerHTML = fuera.length ? 'No salen en ninguna de las dos descargas hasta corregirlas: ' + fuera.map(esc).join(' · ') : '';
    $('avisos').classList.toggle('alerta', fuera.length > 0);
    $('descargarSisep').disabled = !filas.length || corriendoUsig;
    $('descargarUrbe').disabled = !filas.length || corriendoUsig;
  }

  // ---------- USIG: nombres que el motor no conoce y altura que no existe ----------
  const sinAc = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const CONECTORES_UI = ['de', 'del', 'la', 'las', 'los', 'y', 'e', 'el'];
  function nombreOficial(calle) {
    let s = String(calle).replace(/\s+(AV|CALLE|PJE|PASAJE)\.?$/i, '').replace(/^del\s+/i, '').trim();
    if (s.includes(',')) { const [a, b] = s.split(',').map((x) => x.trim()); s = b + ' ' + a; }
    return s.split(/\s+/).map((p, i) => (i > 0 && CONECTORES_UI.includes(p.toLowerCase()) ? p.toLowerCase()
      : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(' ');
  }
  function parecida(escrito, oficial) {
    const tokens = (s) => sinAc(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t.length >= 3);
    const a = tokens(escrito), b = tokens(oficial);
    return a.length > 0 && a.every((t) => b.includes(t));
  }

  // "Asamblea y Emilio Mitre" → "Asamblea 999": la puerta más cercana a la esquina, sobre una de las dos calles.
  async function alturaDeCruceUsig(dir) {
    const r = await fetch(USIG + new URLSearchParams({ calle: dir.replace(/\bAv\.\s*/gi, 'Av '), altura: '', desambiguar: '1' }));
    const datos = await r.json();
    const g = datos.GeoCodificacion;
    const cruces = ((datos.Normalizacion || {}).DireccionesCalleCalle || {}).direcciones || [];
    if (!g || !cruces.length) return '';
    const q = await fetch(USIG_REV + new URLSearchParams({ x: g.x, y: g.y }));
    const p = JSON.parse((await q.text()).trim().replace(/^\(|\);?$/g, ''));
    const propias = [cruces[0].Calle1, cruces[0].Calle2];
    const elegida = [p.puerta, p.altura_impar, p.altura_par].map((t) => /^(.*?)\s+(\d+)$/.exec(t || ''))
      .find((m) => m && propias.includes(m[1]));
    return elegida ? `${nombreOficial(elegida[1])} ${elegida[2]}` : '';
  }

  async function usigVerificar(progreso) {
    const unicas = [...new Set(filas.filter((f) => f.incluir && f.direccion).map((f) => f.direccion))];
    let n = 0;
    for (const dir of unicas) {
      n++; progreso(n, unicas.length);
      if (/ y /i.test(dir)) { // cruce: se busca la altura más cercana, para SISEP
        if (((window.CALLES_COMPARTIDAS || {}).alturaDeCruce || (() => ''))(dir)) continue;
        try {
          const alt = await alturaDeCruceUsig(dir);
          for (const f of filas) if (f.direccion === dir) {
            f.direccionAlt = alt;
            f.notas.push(alt ? `cruce: en SISEP se busca "${alt}"` : 'cruce que USIG no encuentra (revisar)');
          }
        } catch (e) { /* sin conexión: queda el cruce tal cual */ }
        continue;
      }
      const m = /^(.*?)\s+(\d{1,5}[a-z]?)$/i.exec(dir);
      if (!m) continue;
      const nombre = m[1].replace(/^Av\.\s+/, '');
      // Calles que el operador confirmó en el callejero (Urbetrack): no se consultan en USIG dentro de su rango.
      if (UB.esVerificada(nombre, m[2])) { for (const f of filas) if (f.direccion === dir) f.usig = 'ok'; continue; }
      const aprender = UB.normalizarNombre(nombre, '').aviso;
      // USIG a veces necesita "Av." (Avellaneda, Corrientes...): se prueba con y sin el prefijo.
      const candidatos = [...new Set([m[1].replace(/^Av\.\s+/, 'Av '), 'Av ' + nombre, nombre])];
      try {
        let norm = {}, dirs = [], ok = false;
        for (const calle of candidatos) {
          const r = await fetch(USIG + new URLSearchParams({ calle, altura: m[2], desambiguar: '1' }));
          const datos = await r.json();
          norm = datos.Normalizacion || {};
          dirs = (norm.DireccionesCalleAltura && norm.DireccionesCalleAltura.direcciones) || [];
          if (norm.TipoResultado === 'DireccionNormalizada') { ok = true; break; }
        }
        // Nombre que el motor no conoce: se aprende el nombre oficial si coincide con el escrito.
        if (aprender && ok && dirs.length) {
          const oficial = nombreOficial(dirs[0].Calle);
          if (parecida(nombre, oficial)) UB.registrarCalle(oficial);
        }
        // "Ambiguedad": USIG encontró la altura en varias calles con ese nombre. Vale si una coincide con el nombre escrito.
        const ambiguo = norm.TipoResultado === 'Ambiguedad' && dirs.some((c) => parecida(nombre, nombreOficial(c.Calle)));
        for (const f of filas) if (f.direccion === dir) f.usig = (ok || ambiguo) ? 'ok' : 'no';
      } catch (e) {
        return 'No se pudo consultar USIG. Revisá la conexión o desmarcá la opción.';
      }
    }
    return null;
  }

  // Tipos que solo existen en Urbetrack (Reclamo, Hoja de ruta, Punto crónico, Patrulla, Derivado).
  // En SISEP van como relevamiento. Acá se leen con el motor de Urbetrack, para completar lo que falte.
  const TIPOS_SOLO_URB = /^(reclamo|hoja de ruta|punto cr[oó]nico|patrulla|derivad[oa])/i;
  function fechaDeStampTexto(stamp) {
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s*(\d{1,2}):(\d{2})\s*(?:([ap])\.?\s*m\.?)?/i.exec(stamp || '');
    if (!m) return new Date();
    let h = Number(m[4]);
    if (m[6] && /p/i.test(m[6]) && h < 12) h += 12;
    if (m[6] && /a/i.test(m[6]) && h === 12) h = 0;
    return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), h, Number(m[5]));
  }
  function extraerSoloUrbetrack() {
    const res = [];
    let n = 0;
    for (const e of UB.parse(chatTexto)) {
      if (e.pre || e.system) continue;
      const cuerpo = String(e.body || '').replace(/[\u200e\u200f]/g, '').trim();
      const medio = /\(archivo adjunto\)\s*$/i.test(cuerpo) || /^<Multimedia omitido>/i.test(cuerpo) || /^IMG-/i.test(cuerpo);
      if (!medio) continue;
      const cap = (e.rest || []).map((l) => String(l).trim()).filter(Boolean);
      if (!cap.length || !TIPOS_SOLO_URB.test(cap[0])) continue;
      n++;
      const r = UB.filaDesdeTexto(cap.join('\n'), e.stamp, tipoUrbe());
      const foto = (/(IMG-[^\s]+?\.\w+)/i.exec(cuerpo) || [])[1];
      res.push({ id: 'U' + n, urbe: true, fecha: fechaDeStampTexto(e.stamp), texto: cap.join(' / '),
        fotos: foto ? [foto] : [], tipo: 'Solo Urbetrack', clasif: '', subclasif: '', zona: '', direccion: '', acta: '',
        incluir: !r.error, estado: '', errores: r.error ? [r.error] : [], notas: [], filasUrb: r.filas || [] });
    }
    return res;
  }

  async function convertir() {
    if (!chatTexto) return;
    const cfg = { operativo: $('operativo').value, subnivel: esFuera() ? '' : $('subnivel').value, zona: $('zona').value, ventanaMin: 5,
      reglas: $('reglas').checked, alturaAjuste: $('altura').checked };
    filas = VNA.convertir(chatTexto, cfg, nombresFotos).filas;
    // Dirección que SISEP no pudo leer: se toma la del motor de Urbetrack, que leyó el mismo mensaje.
    const leidas = extraerSoloUrbetrack().filter((x) => !x.errores.length);
    for (const u of leidas) {
      const dirU = ((u.filasUrb || [])[0] || {}).direccion || '';
      for (const f of filas.filter((x) => !x.direccion && compartenFoto(x, u))) {
        if (!dirU) continue;
        f.direccion = dirU; f.incluir = true; f.notas.push(`dirección tomada de Urbetrack: "${dirU}"`);
        if (!f.tipo) { f.tipo = 'No secuestro'; f.clasif = esVenta() ? 'Relevamiento' : 'Evento'; f.subclasif = esVenta() ? 'SIN INCIDENCIAS' : 'Relevamiento sin incidencia'; }
      }
    }
    filas.forEach((f) => { f.usig = null; normalizarFila(f); recalcular(f); });
    // Reclamo con la dirección de la zona (Liniers): en Urbetrack va la que dice el mensaje, mientras no se edite la fila.
    for (const u of leidas) {
      const dirU = ((u.filasUrb || [])[0] || {}).direccion || '';
      for (const f of filas.filter((x) => x.tipo === 'Reclamo' && dirU && x.direccion !== dirU && compartenFoto(x, u))) {
        f.dirUrbe = dirU; f.dirSisep = f.direccion; f.notas.push(`en Urbetrack va "${dirU}", la dirección que dice el mensaje`);
      }
    }
    renderTabla();
    if ($('usig').checked && filas.length) {
      corriendoUsig = true; actualizarResumen();
      $('avisos').textContent = 'Verificando calles en USIG…';
      const error = await usigVerificar((i, t) => { $('avisos').textContent = `USIG ${i}/${t}`; });
      corriendoUsig = false;
      filas.forEach((f) => recalcular(f));
      renderTabla();
      if (error) { $('avisos').textContent = error; $('avisos').classList.add('alerta'); }
    }
  }

  function llenarZonas() {
    const op = $('operativo').value;
    const lista = VNA.ZONAS_POR_OPERATIVO[op] || [];
    const actual = $('zona').value;
    $('zona').innerHTML = '<option value="">— elegir —</option>' + lista.map((z) => `<option>${esc(z)}</option>`).join('');
    if (lista.includes(actual)) $('zona').value = actual;
    mostrarOtro();
    $('lblSubnivel').style.display = esVenta() && !esFuera() ? '' : 'none';
    $('lblZona').style.display = esFuera() ? 'none' : (esVenta() && $('subnivel').value === 'Polígono' && !zonaDeTitulo) || !esVenta() ? '' : 'none';
  }

  $('zona').addEventListener('change', mostrarOtro);
  $('zonaOtro').addEventListener('change', () => { if (filas.length) { filas.forEach(recalcular); renderTabla(); } });

  // Carpeta del chat: el .txt es el chat y el resto de los archivos son las fotos.
  $('carpeta').addEventListener('change', async (ev) => {
    const archivos = Array.from(ev.target.files);
    const txt = archivos.find((f) => /\.txt$/i.test(f.name));
    if (!txt) { $('chatInfo').textContent = 'No encontré el .txt del chat en la carpeta.'; return; }
    chatNombre = txt.name.replace(/\.txt$/i, '');
    chatTexto = await txt.text();
    nombresFotos = new Set(archivos.filter((f) => IMG_RE.test(f.name)).map((f) => f.name.toLowerCase()));
    $('chatInfo').textContent = `${chatNombre} · ${nombresFotos.size} archivos en la carpeta`;
    $('dropCarpeta').classList.add('has-file');

    // Título del chat (Venta ilegal): "patrulla" → subnivel Patrulla; una zona del polígono → zona del chat.
    if (esVenta() && !esFuera()) {
      if (subnivelDeTitulo) $('subnivel').value = 'Polígono';
      subnivelDeTitulo = false;
      if (/patrulla/i.test(chatNombre)) { $('subnivel').value = 'Patrulla'; subnivelDeTitulo = true; }
      if (zonaDeTitulo) $('zona').value = '';
      zonaDeTitulo = false;
      if ($('subnivel').value === 'Polígono') {
        const zt = VNA.zonaDeTexto(chatNombre, 'Venta ilegal');
        if (zt) { $('zona').value = zt; zonaDeTitulo = true; }
      }
    }
    llenarZonas();
    $('descargarSisep').disabled = false;
    $('descargarUrbe').disabled = false;
    await convertir();
  });

  $('operativo').addEventListener('change', () => { subnivelDeTitulo = false; zonaDeTitulo = false; llenarZonas(); convertir(); });
  $('subnivel').addEventListener('change', () => { subnivelDeTitulo = false; zonaDeTitulo = false; llenarZonas(); convertir(); });
  ['zona', 'reglas', 'altura', 'usig'].forEach((id) => $(id).addEventListener('change', () => { if (id === 'zona') zonaDeTitulo = false; convertir(); }));

  // Tabla: cada cambio actualiza la fila y se usa en las dos descargas.
  $('bloques').addEventListener('change', (ev) => {
    const tr = ev.target.closest('tr[data-i]');
    if (!tr) return;
    const f = filas[Number(tr.dataset.i)];
    const k = ev.target.dataset.k;
    if (k === 'incluir') f.incluir = ev.target.checked;
    else if (k === 'direccion' || k === 'acta' || k === 'tipo' || k === 'subclasif' || k === 'zona' || k === 'precintos') f[k] = ev.target.value.trim();
    if (k === 'tipo') f.subExtra = []; // el segundo rubro era del tipo anterior
    if (k === 'tipo' && ev.target.value !== 'No secuestro') f.subclasif = /^(Secuestro|Acta)/.test(f.tipo) ? VNA.encontradoDeActa(f.texto) : '';
    if (k === 'direccion') { f.usig = null; f.direccionAlt = ''; f.notas = f.notas.filter((n) => !n.startsWith('normalizada') && !n.includes('(verificar)')); normalizarFila(f); }
    recalcular(f);
    renderTabla();
  });

  ['desde', 'hasta'].forEach((id) => $(id).addEventListener('change', renderTabla));
  $('limpiarFechas').addEventListener('click', () => { $('desde').value = ''; $('hasta').value = ''; renderTabla(); });

  function bajar(contenido, nombre, tipo) {
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    const a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $('descargarSisep').addEventListener('click', () => {
    const json = VNA.filasAJson(filasParaCargar().sisep, chatNombre);
    bajar(JSON.stringify(json, null, 2), `vna_filas_${chatNombre || 'chat'}.json`, 'application/json');
  });

  $('descargarUrbe').addEventListener('click', () => {
    const salida = filasParaCargar().urbe;
    if (!salida.length) { alert('No hay filas para Urbetrack.'); return; }
    const filasXlsx = salida.map((f) => ({ ...f, files: (f.files || []).join('|') }));
    const fecha = salida[0].date ? salida[0].date.split('/').reverse().join('-') : new Date().toISOString().slice(0, 10);
    const bytes = UB.crearXlsx(UB.COLUMNAS_URBETRACK, filasXlsx, 'Incidencias');
    bajar(bytes, `records-${PERFIL}-manual-${fecha}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });

  llenarZonas();
})();
