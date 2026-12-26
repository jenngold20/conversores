// Pruebas del motor de Urbetrack (urbetrack/urbe-logica.js) y de lo que comparte con SISEP.
(function () {
  'use strict';
  const { prueba } = Marco;
  const { chat } = Datos;
  const Urbe = window.UrbeTransform;
  const CALLES = window.CALLES_COMPARTIDAS;

  prueba('Urbetrack: tipo de servicio y detalle', (t) => {
    const r = Urbe.transformar(chat(
      ['3:01', 'Secuestro\nAv Caseros 1100\nAs 12345\nMantero'],
      ['3:11', 'Relevamiento\nPepirí 100\nSin incidencias'],
      ['3:31', 'Disuasión\nAv Caseros 1400\nMantero'],
    ), null);
    t.igual(r.registros.map((x) => [x.tipoServicio, x.detalleServicio, x.direccion, x.codigo]), [
      ['SECUESTRO', 'MANTERO', 'Av Caseros 1100', 'AS12345'],
      ['SIN INCIDENCIAS', 'SIN INCIDENCIAS', 'Pepirí 101', ''],
      ['DISUASIÓN', 'MANTERO', 'Av Caseros 1401', ''],
    ]);
  });

  prueba('Urbetrack: Ramos Mejía mayor a 1700 → 1700 y una dirección normal no queda en "Null"', (t) => {
    const r = Urbe.transformar(chat(
      ['3:01', 'Relevamiento\nRetiro\nAv Ramos Mejía 2050\nSin incidencias'],
      ['3:11', 'Relevamiento\nRetiro\nRamos Mejía 1500\nSin incidencias'],
      ['3:21', 'Relevamiento\nRetiro\nFlor de Otoño 100\nSin incidencias'],
    ), null);
    const d = r.registros.map((x) => x.direccion);
    t.igual(d[0], 'Ramos Mejía 1700');
    t.igual(d.some((x) => /null/i.test(x)), false);
  });

  prueba('Urbetrack: el Excel es un .xlsx válido (ZIP)', (t) => {
    const bytes = Urbe.crearXlsx(Urbe.COLUMNAS_URBETRACK, [], 'Incidencias');
    t.igual([bytes[0], bytes[1]], [0x50, 0x4b]); // "PK"
  });

  prueba('Calles: feriados y fines de semana', (t) => {
    t.cierto(CALLES.esFinDeSemanaOFeriado(2026, 12, 25), 'Navidad es feriado');
    t.cierto(CALLES.esFinDeSemanaOFeriado(2026, 12, 19), 'sábado');
    t.cierto(!CALLES.esFinDeSemanaOFeriado(2026, 12, 23), 'miércoles hábil');
  });
})();
