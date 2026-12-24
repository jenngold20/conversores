// Utilidades de interfaz compartidas por las páginas (window.Utilidades).
// Sin dependencias; no tocan el motor de conversión.
(function (root) {
  'use strict';

  const porId = (id) => document.getElementById(id);

  const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  // Escapa texto para meterlo en HTML o en un atributo.
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ENTIDADES[c]);

  const sinAcentos = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  const dos = (n) => String(n).padStart(2, '0');
  // 24/12/2026 09:05
  const fechaHora = (d) => `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${dos(d.getHours())}:${dos(d.getMinutes())}`;

  // "24/12/2026" → "2026-12-24" (para nombres de archivo); sin fecha usa hoy.
  const fechaParaArchivo = (dmy) => (dmy ? dmy.split('/').reverse().join('-') : new Date().toISOString().slice(0, 10));

  // Dispara la descarga de un archivo generado en el navegador.
  function bajar(contenido, nombre, tipo) {
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo || 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const PERFIL_URBETRACK = 'distrito-govna';

  // Excel para subir a Urbetrack, con el nombre que usa su carga rápida: records-<perfil>-manual-<fecha>.xlsx
  const bajarXlsx = (bytes, fechaDmy) => bajar(bytes, `records-${PERFIL_URBETRACK}-manual-${fechaParaArchivo(fechaDmy)}.xlsx`, MIME_XLSX);

  root.Utilidades = { $: porId, esc, sinAcentos, fechaHora, fechaParaArchivo, bajar, bajarXlsx };
})(typeof window !== 'undefined' ? window : globalThis);
