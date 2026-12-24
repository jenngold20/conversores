(function () {
  const engine = window.UrbeTransform;
  const $ = (id) => document.getElementById(id);
  let archivo = null, texto = '', resultado = null, tipoArchivo = null;

  function escapar(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function setArchivo(f) {
    archivo = f;
    $('fname').textContent = f ? f.name : 'Todavía no hay archivo';
    $('fname').classList.toggle('picked', !!f);
    $('procesar').disabled = !f;
    $('descargar').disabled = true; $('descargarReporte').disabled = true; $('descargarXlsx').disabled = true;
    $('editor').hidden = true;
    $('resultado').hidden = true; $('dudas').hidden = true; $('cambios').hidden = true;
  }

  $('file').addEventListener('change', (e) => setArchivo(e.target.files[0]));
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => setArchivo(e.dataTransfer.files[0]));

  // "DE LA TORRE, LISANDRO AV." → "Lisandro de la Torre"
  const CONECTORES_UI = ['de', 'del', 'la', 'las', 'los', 'y', 'e', 'el'];
  const sinAc = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function nombreOficial(calle) {
    let s = String(calle).replace(/\s+(AV|CALLE|PJE|PASAJE)\.?$/i, '').replace(/^del\s+/i, '').trim();
    if (s.includes(',')) { const [a, b] = s.split(',').map((x) => x.trim()); s = b + ' ' + a; }
    return s.split(/\s+/).map((p, i) => (i > 0 && CONECTORES_UI.includes(p.toLowerCase()) ? p.toLowerCase()
      : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(' ');
  }

  // Todas las palabras del nombre escrito (3+ letras) deben aparecer en el nombre oficial.
  function parecida(escrito, oficial) {
    const tokens = (s) => sinAc(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t.length >= 3);
    const a = tokens(escrito), b = tokens(oficial);
    return a.length > 0 && a.every((t) => b.includes(t));
  }

  // Calles que el motor no reconoce: se busca cada una en USIG con una altura de esa calle y se usa su nombre oficial.
  // Devuelve true si se aprendió alguna calle nueva (hay que volver a convertir el chat).
  async function resolverCalles(res, progreso) {
    const nombres = new Set();
    for (const r of res.revisar) {
      const m = /calle no reconocida: "([^"]+)"/.exec(r.motivo);
      if (m) nombres.add(m[1]);
    }
    let aprendidas = false, n = 0;
    for (const nombre of nombres) {
      n++; progreso(n, nombres.size);
      const base = sinAc(nombre);
      let altura = null;
      for (const d of res.direcciones) {
        const m = /^(.*?)\s+(\d{1,5}[a-z]?)$/i.exec(d.direccion.replace(/^Av\.\s+/, ''));
        if (m && sinAc(m[1]) === base) { altura = m[2]; break; }
      }
      if (!altura) continue;
      try {
        const qs = new URLSearchParams({ calle: nombre, altura, desambiguar: '1' });
        const r = await fetch('https://ws.usig.buenosaires.gob.ar/rest/normalizar_y_geocodificar_direcciones?' + qs);
        const datos = await r.json();
        const norm = datos.Normalizacion || {};
        const dirs = (norm.DireccionesCalleAltura && norm.DireccionesCalleAltura.direcciones) || [];
        if (norm.TipoResultado === 'DireccionNormalizada' && dirs.length) {
          const oficial = nombreOficial(dirs[0].Calle);
          // USIG a veces "adivina" otra calle (Aguaí 2050 → Paraguay). Solo se acepta si las palabras coinciden.
          if (parecida(nombre, oficial)) { engine.registrarCalle(oficial); aprendidas = true; }
        }
      } catch (e) {
        return aprendidas; // si falla, sigue la verificación normal, que avisa del problema
      }
    }
    return aprendidas;
  }

  // Verifica cada dirección con el geocodificador de USIG (el mismo que usa la página de comunas).
  async function verificarUsig(res, progreso) {
    const unicas = [...new Map(res.direcciones.map((d) => [d.direccion, d])).values()];
    let n = 0;
    for (const d of unicas) {
      n++; progreso(n, unicas.length);
      if (/ y /i.test(d.direccion)) continue; // intersecciones: se revisan a mano
      const m = /^(.*?)\s+(\d{1,5}[a-z]?)$/i.exec(d.direccion);
      if (!m) continue;
      if (engine.esVerificada(m[1].replace(/^Av\.\s+/, ''), m[2])) continue; // confirmada a mano en el callejero
      const qs = new URLSearchParams({ calle: m[1].replace(/^Av\.\s+/, 'Av '), altura: m[2], desambiguar: '1' });
      try {
        const r = await fetch('https://ws.usig.buenosaires.gob.ar/rest/normalizar_y_geocodificar_direcciones?' + qs);
        const datos = await r.json();
        const norm = datos.Normalizacion || {};
        const ok = norm.TipoResultado === 'DireccionNormalizada';
        // "Ambiguedad": USIG encontró la altura en varias calles con ese nombre. Vale si una coincide con el nombre escrito.
        const candidatas = (norm.DireccionesCalleAltura && norm.DireccionesCalleAltura.direcciones) || [];
        const ambiguo = norm.TipoResultado === 'Ambiguedad'
          && candidatas.some((c) => parecida(m[1].replace(/^Av\.?\s+/i, ''), nombreOficial(c.Calle)));
        if (!ok && !ambiguo) res.revisar.push({ hora: d.hora, original: d.direccion, motivo: 'USIG no encuentra esta dirección (revisar tipeo o altura)' });
      } catch (e) {
        return 'No se pudo consultar USIG. Revisá la conexión o desmarcá la opción.';
      }
    }
    return null;
  }

  // ---------- Edición a mano: "Para revisar" y Excel ----------
  const dudasConv = new Set(); // índices de "Para revisar" ya pasados al Excel
  const EDITABLES = ['categoria', 'date', 'time', 'weekday', 'files', 'grupo', 'tipoServicio', 'detalleServicio',
    'codigo', 'numeroOrdenSap', 'direccion', 'contexto', 'caption'];

  function renderDudas() {
    const lista = resultado.revisar;
    $('tablaDudas').innerHTML = lista.length
      ? '<table><tr><th>Hora</th><th>Texto (editable)</th><th>Motivo</th><th></th></tr>' +
        lista.map((x, i) => '<tr><td>' + escapar(x.hora) + '</td><td><textarea data-d="' + i + '" rows="2">' + escapar(x.original) +
          '</textarea></td><td><span class="tag t-warn">' + escapar(x.motivo) + '</span></td><td><button class="btn sec" data-conv="' + i + '"' +
          (dudasConv.has(i) ? ' disabled' : '') + ' style="padding:6px 10px;min-height:0;font-size:12px">' +
          (dudasConv.has(i) ? 'En el Excel' : 'Pasar al Excel') + '</button></td></tr>').join('') + '</table>'
      : '<div class="empty">Nada para revisar.</div>';
  }

  function renderEditor() {
    const regs = resultado.registros;
    $('filasN').textContent = regs.length;
    $('tablaFilas').innerHTML = regs.length
      ? '<table><tr><th>#</th>' + EDITABLES.map((k) => '<th>' + k + '</th>').join('') + '<th></th></tr>' +
        regs.map((f, i) => '<tr><td>' + (i + 1) + '</td>' + EDITABLES.map((k) => {
          const v = k === 'files' ? (f.files || []).join('|') : (f[k] == null ? '' : f[k]);
          return '<td><input data-r="' + i + '" data-k="' + k + '" value="' + escapar(v) + '"></td>';
        }).join('') + '<td><button class="btn sec" data-del="' + i + '" style="padding:6px 10px;min-height:0;font-size:12px">Quitar</button></td></tr>').join('') + '</table>'
      : '<div class="empty">No hay filas. Pasá un reporte desde "Para revisar" o agregá una fila.</div>';
  }

  $('tablaDudas').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-conv]');
    if (!b || !resultado) return;
    const i = Number(b.dataset.conv);
    const txt = $('tablaDudas').querySelector('textarea[data-d="' + i + '"]').value;
    const r = engine.filaDesdeTexto(txt, resultado.revisar[i].hora, tipoArchivo);
    if (r.error) { alert('No se pudo convertir: ' + r.error + '. Revisá el texto.'); return; }
    resultado.registros.push(...r.filas);
    dudasConv.add(i);
    renderDudas();
    renderEditor();
  });

  $('tablaFilas').addEventListener('change', (ev) => {
    const el = ev.target;
    if (!el.dataset.k || !resultado) return;
    const f = resultado.registros[Number(el.dataset.r)];
    const k = el.dataset.k;
    f[k] = k === 'files' ? el.value.split('|').map((s) => s.trim()).filter(Boolean) : el.value;
  });

  $('tablaFilas').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-del]');
    if (!b || !resultado) return;
    resultado.registros.splice(Number(b.dataset.del), 1);
    renderEditor();
  });

  $('agregarFila').addEventListener('click', () => {
    if (!resultado) return;
    const f = {};
    engine.COLUMNAS_URBETRACK.forEach((k) => { f[k] = ''; });
    f.files = []; f.categoria = 'CHECKPOINT';
    resultado.registros.push(f);
    renderEditor();
  });

  $('procesar').addEventListener('click', async () => {
    if (!archivo) return;
    texto = await archivo.text();
    // Detectar si es futbol, evento, maraton u otro tipo por el nombre del archivo
    const nombreArchivo = archivo.name.toLowerCase();
    tipoArchivo = null;
    if (/futbol/.test(nombreArchivo)) tipoArchivo = 'futbol';
    else if (/evento/.test(nombreArchivo)) tipoArchivo = 'evento';
    else if (/marat[oó]n/.test(nombreArchivo)) tipoArchivo = 'maraton';
    resultado = engine.transformar(texto, tipoArchivo);
    let aviso = null;
    if ($('usig').checked) {
      $('procesar').disabled = true; $('procesar').textContent = 'Buscando calles...';
      const aprendidas = await resolverCalles(resultado, (i, t) => { $('procesar').textContent = 'Calles ' + i + '/' + t; });
      if (aprendidas) resultado = engine.transformar(texto, tipoArchivo);
      $('procesar').textContent = 'Verificando calles...';
      aviso = await verificarUsig(resultado, (i, t) => { $('procesar').textContent = 'USIG ' + i + '/' + t; });
      $('procesar').disabled = false; $('procesar').textContent = 'Procesar chat';
    }
    const s = resultado.stats;
    s.revisar = resultado.revisar.length;
    if (aviso) resultado.revisar.push({ hora: '', original: '', motivo: aviso });
    $('stats').innerHTML = [
      ['Incidencias con foto', s.incidencias], ['Corregidas', s.corregidas],
      ['Borradas', s.borradas], ['Para revisar', s.revisar]
    ].map(([k, v]) => '<div class="stat"><b>' + v + '</b><span>' + k + '</span></div>').join('');
    $('resultado').hidden = false;

    $('dudasN').textContent = resultado.revisar.length;
    dudasConv.clear();
    renderDudas();
    $('dudas').hidden = false;
    renderEditor();
    $('chatEditado').value = resultado.texto;
    $('editor').hidden = false;

    $('cambiosN').textContent = resultado.log.length;
    $('tablaCambios').innerHTML = resultado.log.length
      ? '<table><tr><th>Hora</th><th>Acción</th><th>Antes</th><th>Después / motivo</th></tr>' +
        resultado.log.map((x) => {
          const tag = x.accion === 'borrado' ? 't-bad' : (x.accion.startsWith('separado') ? 't-info' : 't-ok');
          const despues = x.accion === 'borrado' ? escapar(x.motivo) : escapar(x.nuevo || '') + (x.cambios && x.cambios.length ? '<div class="muted">' + x.cambios.map(escapar).join('<br>') + '</div>' : '');
          return '<tr><td>' + escapar(x.hora) + '</td><td><span class="tag ' + tag + '">' + escapar(x.accion) + '</span></td><td>' + escapar(x.original) + '</td><td>' + despues + '</td></tr>';
        }).join('') + '</table>'
      : '<div class="empty">Sin cambios.</div>';
    $('cambios').hidden = false;

    $('descargar').disabled = false; $('descargarReporte').disabled = false; $('descargarXlsx').disabled = false;
  });

  // Nombre como los archivos de la página de tu jefe: records-<perfil>-manual-<fecha>.xlsx
  const PERFIL = 'distrito-govna';
  $('descargarXlsx').addEventListener('click', () => {
    if (!resultado) return;
    const filas = resultado.registros.map((f) => ({ ...f, files: f.files.join('|') }));
    const fechaIso = (filas[0] && filas[0].date) ? filas[0].date.split('/').reverse().join('-') : new Date().toISOString().slice(0, 10);
    const bytes = engine.crearXlsx(engine.COLUMNAS_URBETRACK, filas, 'Incidencias');
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'records-' + PERFIL + '-manual-' + fechaIso + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  function bajar(nombre, contenido) {
    const url = URL.createObjectURL(new Blob([contenido], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Mismo nombre que el original
  $('descargar').addEventListener('click', () => { if (resultado) bajar(archivo.name, $('chatEditado').value); });

  $('descargarReporte').addEventListener('click', () => {
    if (!resultado) return;
    const lineas = ['REPORTE - ' + archivo.name, ''];
    lineas.push('Para revisar a mano (' + resultado.revisar.length + '):');
    resultado.revisar.forEach((x) => lineas.push('  ' + x.hora + ' | ' + x.original + ' | ' + x.motivo));
    lineas.push('', 'Cambios y borrados (' + resultado.log.length + '):');
    resultado.log.forEach((x) => {
      lineas.push('  ' + x.hora + ' [' + x.accion + '] ' + x.original);
      if (x.nuevo) lineas.push('      → ' + x.nuevo);
      if (x.motivo) lineas.push('      motivo: ' + x.motivo);
      (x.cambios || []).forEach((c) => lineas.push('      ' + c));
    });
    bajar('reporte - ' + archivo.name.replace(/\.txt$/i, '') + '.txt', lineas.join('\n'));
  });
})();
