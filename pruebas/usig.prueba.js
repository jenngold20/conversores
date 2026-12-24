// Pruebas del módulo de USIG (compartido/usig.js) con un fetch simulado: no usan la red.
(function () {
  'use strict';
  const { prueba } = Marco;
  const Usig = window.Usig;
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  prueba('USIG: nombre oficial a partir del formato de USIG', (t) => {
    t.igual(Usig.nombreOficial('DE LA TORRE, LISANDRO AV.'), 'Lisandro de la Torre');
    t.igual(Usig.nombreOficial('ALMIRANTE BROWN AV.'), 'Almirante Brown');
  });

  prueba('USIG: "parecida" rechaza una calle distinta que USIG adivinó', (t) => {
    t.cierto(Usig.parecida('Lisandro de la Torre', 'Lisandro de la Torre'));
    t.cierto(!Usig.parecida('Aguaí', 'Paraguay'));
  });

  prueba('USIG: en paralelo mantiene el orden y respeta el límite de simultáneas', async (t) => {
    let activas = 0, maximo = 0;
    const avance = [];
    const resultado = await Usig.enParalelo([5, 1, 4, 2, 3, 6, 7, 8, 9, 10], async (n) => {
      maximo = Math.max(maximo, ++activas);
      await esperar(n);
      activas--;
      return n * 2;
    }, (hechos, total) => avance.push(hechos + '/' + total));
    t.igual(resultado, [10, 2, 8, 4, 6, 12, 14, 16, 18, 20]);
    t.cierto(maximo > 1 && maximo <= 6, 'simultáneas: ' + maximo);
    t.igual(avance[avance.length - 1], '10/10');
  });

  prueba('USIG: no repite la misma consulta y no guarda los fallos', async (t) => {
    const original = window.fetch;
    let pedidos = 0, fallar = true;
    window.fetch = async () => {
      pedidos++;
      if (fallar) throw new Error('sin red');
      return { json: async () => ({ Normalizacion: { TipoResultado: 'DireccionNormalizada', DireccionesCalleAltura: { direcciones: [{ Calle: 'CASEROS AV.' }] } } }) };
    };
    try {
      let cayo = false;
      await Usig.normalizar('Av Prueba', '10').catch(() => { cayo = true; });
      t.cierto(cayo, 'tenía que fallar');
      fallar = false;
      const a = await Usig.normalizar('Av Prueba', '10');
      await Usig.normalizar('Av Prueba', '10');
      t.igual(a.tipo, 'DireccionNormalizada');
      t.igual(pedidos, 2, 'el fallo se reintenta y el acierto se guarda');
    } finally { window.fetch = original; }
  });
})();
