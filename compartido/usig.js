// Consultas al geocodificador de USIG (Ciudad de Buenos Aires) compartidas por las páginas (window.Usig).
// Las consultas se hacen en paralelo y las repetidas se guardan en memoria: verificar un chat entero tarda segundos.
(function (root) {
  'use strict';

  const NORMALIZAR = 'https://ws.usig.buenosaires.gob.ar/rest/normalizar_y_geocodificar_direcciones?';
  const REVERSA = 'https://ws.usig.buenosaires.gob.ar/geocoder/2.2/reversegeocoding?';
  const CONCURRENCIA = 6;
  const CONECTORES = ['de', 'del', 'la', 'las', 'los', 'y', 'e', 'el'];

  const sinAcentos = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // "ALMIRANTE BROWN AV." / "BROWN, ALMIRANTE" → "Almirante Brown"
  function nombreOficial(calle) {
    let s = String(calle).replace(/\s+(AV|CALLE|PJE|PASAJE)\.?$/i, '').replace(/^del\s+/i, '').trim();
    if (s.includes(',')) { const [a, b] = s.split(',').map((x) => x.trim()); s = b + ' ' + a; }
    return s.split(/\s+/).map((p, i) => (i > 0 && CONECTORES.includes(p.toLowerCase()) ? p.toLowerCase()
      : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(' ');
  }

  // Todas las palabras del nombre escrito (3+ letras) deben aparecer en el nombre oficial.
  // Evita que USIG "adivine" otra calle (Aguaí 2050 → Paraguay).
  function parecida(escrito, oficial) {
    const palabras = (s) => sinAcentos(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t.length >= 3);
    const a = palabras(escrito), b = palabras(oficial);
    return a.length > 0 && a.every((t) => b.includes(t));
  }

  // Resultado de normalizar una calle con altura: { tipo, direcciones, datos }.
  const cache = new Map();
  function normalizar(calle, altura) {
    const clave = calle + '|' + altura;
    if (!cache.has(clave)) {
      const pedido = fetch(NORMALIZAR + new URLSearchParams({ calle, altura, desambiguar: '1' }))
        .then((r) => r.json())
        .then((datos) => {
          const norm = datos.Normalizacion || {};
          const direcciones = (norm.DireccionesCalleAltura && norm.DireccionesCalleAltura.direcciones) || [];
          return { tipo: norm.TipoResultado, direcciones, datos };
        });
      pedido.catch(() => cache.delete(clave)); // un fallo de red no queda guardado
      cache.set(clave, pedido);
    }
    return cache.get(clave);
  }

  // "Asamblea y Emilio Mitre" → "Asamblea 999": la puerta más cercana a la esquina, sobre una de las dos calles.
  async function alturaDeCruce(dir) {
    const { datos } = await normalizar(dir.replace(/\bAv\.\s*/gi, 'Av '), '');
    const g = datos.GeoCodificacion;
    const cruces = ((datos.Normalizacion || {}).DireccionesCalleCalle || {}).direcciones || [];
    if (!g || !cruces.length) return '';
    const q = await fetch(REVERSA + new URLSearchParams({ x: g.x, y: g.y }));
    const p = JSON.parse((await q.text()).trim().replace(/^\(|\);?$/g, ''));
    const propias = [cruces[0].Calle1, cruces[0].Calle2];
    const elegida = [p.puerta, p.altura_impar, p.altura_par].map((t) => /^(.*?)\s+(\d+)$/.exec(t || ''))
      .find((m) => m && propias.includes(m[1]));
    return elegida ? `${nombreOficial(elegida[1])} ${elegida[2]}` : '';
  }

  // Corre trabajo(item, i) sobre todos los items, de a CONCURRENCIA a la vez. Devuelve los resultados en orden.
  // progreso(hechos, total) se llama cada vez que termina uno.
  async function enParalelo(items, trabajo, progreso) {
    const resultados = new Array(items.length);
    let siguiente = 0, hechos = 0;
    async function obrero() {
      while (siguiente < items.length) {
        const i = siguiente++;
        resultados[i] = await trabajo(items[i], i);
        if (progreso) progreso(++hechos, items.length);
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCIA, items.length) }, obrero));
    return resultados;
  }

  root.Usig = { nombreOficial, parecida, normalizar, alturaDeCruce, enParalelo };
})(typeof window !== 'undefined' ? window : globalThis);
