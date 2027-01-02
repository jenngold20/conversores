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

  prueba('Urbetrack: Hoja de ruta en Patrulla: grupo HOJA DE RUTA, tipo RELEVAMIENTO', (t) => {
    const r = Urbe.filaDesdeTexto('Hoja de ruta\nRamos Mejía 1501\nSin incidencias', '24/12/2026, 3:01 a. m.', null).filas[0];
    t.igual([r.grupo, r.tipoServicio, r.direccion, r.detalleServicio], ['HOJA DE RUTA', 'RELEVAMIENTO', 'Ramos Mejía 1501', 'SIN INCIDENCIAS']);
  });

  prueba('Urbetrack: el Excel es un .xlsx válido (ZIP)', (t) => {
    const bytes = Urbe.crearXlsx(Urbe.COLUMNAS_URBETRACK, [], 'Incidencias');
    t.igual([bytes[0], bytes[1]], [0x50, 0x4b]); // "PK"
  });

  prueba('Urbetrack: Castelli queda como máximo en 400, sin sumar una', (t) => {
    const dirs = ['Castelli 400', 'Castelli al 400', 'Castelli 401', 'Castelli 650', 'J. J. Castelli 500', 'Castelli 250'];
    // Una por una: en un mismo chat, las direcciones repetidas se juntan.
    const dir = (d) => Urbe.transformar(chat(['3:11', 'Relevamiento\nOnce\n' + d + '\nSin incidencias']), null).registros[0].direccion;
    t.igual(dirs.map(dir), ['Castelli 400', 'Castelli 400', 'Castelli 400', 'Castelli 400', 'Castelli 400', 'Castelli 250']);
  });

  prueba('Calles: feriados y fines de semana', (t) => {
    t.cierto(CALLES.esFinDeSemanaOFeriado(2026, 12, 25), 'Navidad es feriado');
    t.cierto(CALLES.esFinDeSemanaOFeriado(2026, 12, 19), 'sábado');
    t.cierto(!CALLES.esFinDeSemanaOFeriado(2026, 12, 23), 'miércoles hábil');
  });

  prueba('Urbetrack: "Relevamiento" con la disuasión en el relato es una disuasión; "sin disuasión" no', (t) => {
    const r = Urbe.transformar(chat(
      ['3:01', 'Relevamiento\nOnce\nPaso 398\nDisuacion de vendedor de jugos congelados se pone agresivo con las inspectoras'],
      ['3:11', 'Relevamiento\nOnce\nAv. Pueyrredón 100\nSe disuade vendedores de marcianos en simultáneo'],
      ['3:21', 'Relevamiento\nOnce\nPaso 600\nSin disuasión, sin incidencias'],
    ), null);
    t.igual(r.registros.map((x) => [x.tipoServicio, x.detalleServicio]), [
      ['DISUASIÓN', 'PUESTO DE VENTA AMBULANTE'], ['DISUASIÓN', 'PUESTO DE VENTA AMBULANTE'], ['SIN INCIDENCIAS', 'SIN INCIDENCIAS'],
    ]);
  });
})();
