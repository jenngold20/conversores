// Pruebas del motor de SISEP (sisep/vna-logica.js).
(function () {
  'use strict';
  const { prueba } = Marco;
  const { chat } = Datos;
  const VNA = window.VNA;
  const PATRULLA = { operativo: 'Venta ilegal', subnivel: 'Patrulla' };

  prueba('SISEP: clasifica secuestro, relevamiento y disuasión', (t) => {
    const r = VNA.convertir(chat(
      ['3:01', 'Secuestro\nAv Caseros 1100\nAs 12345\nMantero'],
      ['3:11', 'Relevamiento\nPepirí 100\nSin incidencias'],
      ['3:31', 'Disuasión\nAv Caseros 1400\nMantero'],
    ), PATRULLA, null);
    t.igual(r.resumen.total, 3);
    t.igual(r.filas.map((f) => [f.tipo, f.subclasif, f.acta]),
      [['Secuestro', 'MANTERO', 'AS12345'], ['No secuestro', 'SIN INCIDENCIAS', ''], ['No secuestro', 'MANTERO', '']]);
  });

  prueba('SISEP: una altura terminada en 00 se ajusta a la siguiente', (t) => {
    const r = VNA.convertir(chat(['3:11', 'Relevamiento\nPepirí 100\nSin incidencias']), PATRULLA, null);
    t.igual(r.filas[0].direccion, 'Pepirí 101');
    t.igual(r.resumen.alturasAjustadas, 1);
  });

  prueba('SISEP: sin ajuste de altura la dirección queda como se escribió', (t) => {
    const r = VNA.convertir(chat(['3:11', 'Relevamiento\nPepirí 100\nSin incidencias']), { ...PATRULLA, alturaAjuste: false }, null);
    t.igual(r.filas[0].direccion, 'Pepirí 100');
  });

  prueba('SISEP: sábado y feriado son turno SADOFE; un día hábil no', (t) => {
    const sabado = VNA.convertir(chat(['3:11', 'Relevamiento\nPepirí 150\nSin incidencias']), PATRULLA, null);
    t.igual(sabado.filas[0].turno, 'Turno diurno SADOFE');
    const habil = '23/12/2026, 3:11 p. m. - Persona Uno: IMG-1.jpg (archivo adjunto)\nRelevamiento\nPepirí 150\nSin incidencias\n';
    t.igual(VNA.convertir(habil, PATRULLA, null).filas[0].turno, 'Turno tarde');
    const feriado = habil.replace('23/12', '25/12');
    t.igual(VNA.convertir(feriado, PATRULLA, null).filas[0].turno, 'Turno diurno SADOFE');
  });

  prueba('SISEP: dos rubros en un relevamiento van como principal y extra', (t) => {
    const r = VNA.convertir(chat(['3:11', 'Relevamiento\nPepirí 150\nUn mantero y una parrilla']), PATRULLA, null);
    const json = VNA.filasAJson(r.filas, 'chat').filas[0];
    t.igual(json.subclasif, 'PARRILLA');
    t.igual(json.subclasifExtra, ['MANTERO']);
  });

  prueba('SISEP: "Fuera de operatoria" no pide zona ni subnivel', (t) => {
    const r = VNA.convertir(chat(['3:11', 'Relevamiento\nPepirí 150\nSin incidencias']), { operativo: 'Fuera de operatoria', subnivel: '' }, null);
    t.igual(r.filas[0].errores, []);
    t.igual(r.filas[0].estado, 'lista');
  });

  prueba('SISEP: precintos del acta de secuestro', (t) => {
    t.igual(VNA.precintosDe('G123 | Bazar | vasos | 10; 456 | Bebidas | latas | 24'), [
      { numero: '123', categoria: 'No comestibles', rubro: 'Bazar', articulo: 'vasos', cantidad: '10' },
      { numero: '456', categoria: 'Alimentos y bebidas', rubro: 'Bebidas', articulo: 'latas', cantidad: '24' },
    ]);
    t.igual(VNA.precintosDe(''), []);
  });

  prueba('SISEP: la fila sin foto no es "lista"', (t) => {
    const r = VNA.convertir(chat(['3:11', 'Relevamiento\nPepirí 150\nSin incidencias', false]), PATRULLA, null);
    t.cierto(r.filas.length === 0 || r.filas[0].estado !== 'lista', 'una fila sin foto nunca debe quedar lista');
  });

  prueba('SISEP: el JSON lleva versión de formato y las filas', (t) => {
    const r = VNA.convertir(chat(['3:01', 'Secuestro\nAv Caseros 1100\nAs 12345\nMantero']), PATRULLA, null);
    const json = VNA.filasAJson(r.filas, 'chat');
    t.igual(json.schema, 'vna-filas-v2');
    t.igual(json.filas.length, 1);
    t.igual(json.filas[0].precintos, []);
  });

  prueba('SISEP: "Manzana 1" no es la dirección y "Joaquín B. González" es Joaquín V González', (t) => {
    const r = VNA.convertir(chat(['3:11', 'Relevamiento Avellaneda\nManzana 1\nJoaquín B. González 475']), PATRULLA, null);
    t.igual(r.filas[0].direccion, 'Joaquín V González 475');
  });

  prueba('SISEP: "Avellaneda/ bogota 3315" quita la zona pegada con barra', (t) => {
    const r = VNA.convertir(chat(['3:11', 'Relevamiento / Avellaneda/ bogota 3315 / Sin incidencias'.replace(/ \/ /g, '\n')]), PATRULLA, null);
    t.igual(r.filas[0].direccion, 'Bogotá 3315');
  });

  prueba('SISEP: una esquina sin altura seguida de un comentario es la dirección', (t) => {
    const r = VNA.convertir(chat(['3:11', 'Relevamiento\nAvellaneda\nNazca y Bacacay\nDespejado\nSin incidencias']), PATRULLA, null);
    t.igual(r.filas[0].direccion, 'Nazca y Bacacay');
  });

  prueba('SISEP: direcciones escritas con "sobre", con la zona repetida o dentro de una frase', (t) => {
    const dir = (txt) => VNA.convertir(chat(['3:11', txt]), PATRULLA, null).filas[0].direccion;
    t.igual(dir('Camión implantado\nSobre Avellaneda y Argerich'), 'Avellaneda y Argerich');
    t.igual(dir('Relevamiento, Avellaneda. Avellaneda 3178, sin incidencias.'), 'Avellaneda 3178');
    t.igual(dir('Relevamiento\nAvellaneda 7C\nLocal gastronómico en Bogota 3099 justo esquina Helguera. Se observan 3 mesas'), 'Bogotá 3099');
  });

  prueba('SISEP: comentario pegado a la altura y cruce con altura', (t) => {
    const dir = (txt) => VNA.convertir(chat(['3:11', txt]), PATRULLA, null).filas[0].direccion;
    t.igual(dir('Avellaneda al 2900 esta canal América'), 'Avellaneda 2901');
    t.igual(dir('Relevamiento\nAvellaneda\nAv. Avellaneda y san Nicolas 400\nSin incidencias'), 'San Nicolás 401');
  });

  prueba('SISEP: Castelli queda como máximo en 400, sin sumar una', (t) => {
    const dir = (d) => VNA.convertir(chat(['3:11', 'Relevamiento\nOnce\n' + d + '\nSin incidencias']), PATRULLA, null).filas[0].direccion;
    for (const d of ['Castelli 400', 'Castelli al 400', 'Castelli 401', 'Castelli 650', 'J. J. Castelli 500']) t.igual(dir(d), 'Castelli 400');
    t.igual(dir('Castelli 250'), 'Castelli 250');
  });

  prueba('SISEP: Paso y Castelli (paralelas) se carga como Perón 2659', (t) => {
    const dir = (txt) => VNA.convertir(chat(['3:11', txt]), PATRULLA, null).filas[0].direccion;
    t.igual(dir('Relevamiento\nOnce\nPaso y Castelli\nSin incidencias'), 'Juan Domingo Perón 2659');
    t.igual(dir('Relevamiento\nOnce\nCastelli y paso\nSin incidencias'), 'Juan Domingo Perón 2659');
    t.igual(dir('Relevamiento\nOnce\nInterseccion Castelli y Paso\nSin incidencias'), 'Juan Domingo Perón 2659');
    t.igual(dir('Relevamiento\nOnce\nCruce Castelli y Paso\nSin incidencias'), 'Juan Domingo Perón 2659');
    t.igual(dir('Relevamiento\nOnce\nIntersección Rivadavia y Callao\nSin incidencias'), 'Rivadavia y Callao');
    t.igual(dir('Relevamiento\nOnce\nBme. 2750\nSin incidencias'), 'Bartolomé Mitre 2750');
    t.igual(dir('Relevamiento\nOnce\nRivadavia y Poso\nSin incidencias'), 'Rivadavia y Paso');
  });
  prueba('SISEP: "Recorrido N" abre el aviso como un relevamiento', (t) => {
    const f = (txt) => VNA.convertir(chat(['3:11', txt]), PATRULLA, null).filas[0];
    t.igual(f('Recorrido 1\nRetiro\nRamos mejía 1500\nSin incidencias').direccion, 'Ramos Mejía 1501');
    t.igual(f('Recorrido 3\nCorrientes cultural\nAv. Corrientes y callao\nSin incidencias').direccion, 'Av Corrientes y Callao');
    t.igual(f('Recorrido 4\nSan nicolas\nFlorida 281\nSin incidencias').clasif, 'Relevamiento');
  });
  prueba('SISEP: Ramos Mejía mayor a 1700 se carga 1700 y Los Hornos es Hornos (en cualquier zona)', (t) => {
    const dir = (txt) => VNA.convertir(chat(['3:11', txt]), PATRULLA, null).filas[0].direccion;
    t.igual(dir('Relevamiento\nRetiro\nAv Ramos Mejía 2050\nSin incidencias'), 'Ramos Mejía 1700');
    t.igual(dir('Relevamiento\nRetiro\nAv Ramos Mejía 2100\nSin incidencias'), 'Ramos Mejía 1700');
    t.igual(dir('Relevamiento\nRetiro\nRamos Mejía 1700\nSin incidencias'), 'Ramos Mejía 1700');
    t.igual(dir('Relevamiento\nConstitución\nAv los hornos 17\nSin incidencias'), 'Hornos 17');
  });
  prueba('Pedido de reclamo reenviado con comentario pegado a la dirección', (t) => {
    const P = (x) => CALLES_COMPARTIDAS.pedidoDeReclamo(x);
    t.igual(P('S01375993/26 BELGRANO AV. 844 Todos los jueves a la mañana').direccion, 'Av BELGRANO 844');
    t.igual(P('S01376395/26 ENTRE RIOS AV. 693 Venta no autorizada en la via publica').direccion, 'Av ENTRE RIOS 693');
    t.igual(P('S01377158/26 REPUBLICA BOLIVARIANA DE VENEZUELA 4485 Se instalaron personas en la vereda').direccion, 'REPUBLICA BOLIVARIANA DE VENEZUELA 4485');
    t.igual(P('S01377614/26 ANTEZANA Y OLAYA Gente indigente en plaza, toman cerveza').direccion, 'ANTEZANA Y OLAYA');
    t.igual(P('S01377999/26 Llerena 3150 Todos los jueves').direccion, 'Llerena 3150');
    t.igual(P('S01377999/26 LLERENA 3150').direccion, 'LLERENA 3150');
  });

  prueba('SISEP: los reclamos escritos de otra forma quedan como reclamo, sin la palabra en la dirección', (t) => {
    const r = window.VNA.convertir(chat(
      ['3:01', 'Relevamiento\nReclamo. Córdoba 1710\nSin incidencias'],
      ['3:11', 'Reclamo. Córdoba 1710\nSin incidencias'],
      ['3:21', 'Relevamiento\nCórdoba 1710\nReclamo 1234567\nSin incidencias'],
    ), { subnivel: 'Patrulla', alturaAjuste: false });
    t.igual(r.filas.map((f) => [f.direccion, f.reclamo && f.reclamo.origen, f.reclamo && f.reclamo.expediente]), [
      ['Córdoba 1710', 'SI', ''], ['Córdoba 1710', 'SI', ''], ['Córdoba 1710', 'SI', '1234567'],
    ]);
  });

  prueba('SISEP: el Excel lleva las mismas filas que el JSON', (t) => {
    const filas = window.VNA.convertir(chat(['3:01', 'Relevamiento\nAv Caseros 1100\nSin incidencias']), { subnivel: 'Patrulla' }).filas;
    const hoja = window.VNA.filasAHoja(filas, 'Chat');
    const f = window.VNA.filasAJson(filas, 'Chat').filas[0];
    const x = hoja.filas[0];
    t.igual([x['Incluir'], x['Fecha'], x['Hora'], x['Dirección'], x['Reclamo'], x['Texto']], ['SI', '19/12/2026', '15:01', f.direccion, 'NO', f.texto]);
    t.igual(JSON.parse(x['Datos internos (no editar)']), { reclamo: f.reclamo, extras: f.extras, precintos: f.precintos });
  });

  prueba('SISEP: una disuasión que no nombra a quién no queda como "sin incidencias"', (t) => {
    const f = window.VNA.convertir(chat(['3:01', 'Relevamiento\nOnce\nPaso 398\nDisuacion de jugos']), { subnivel: 'Patrulla' }).filas[0];
    t.igual([f.subclasif, f.extras.acciones.disuasion], ['VENDEDOR AMBULANTE', true]);
  });
})();
