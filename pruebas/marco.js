// Mini marco de pruebas, sin dependencias: prueba(nombre, fn), y aserciones que lanzan Error si fallan.
// Se corre abriendo pruebas/index.html (o en CI con un navegador sin pantalla).
(function (root) {
  'use strict';
  const pruebas = [];

  const prueba = (nombre, fn) => pruebas.push({ nombre, fn });
  const mostrar = (v) => JSON.stringify(v);

  const A = {
    igual(real, esperado, msg) {
      if (mostrar(real) !== mostrar(esperado)) throw new Error(`${msg || 'distinto'}: esperaba ${mostrar(esperado)} y salió ${mostrar(real)}`);
    },
    cierto(valor, msg) { if (!valor) throw new Error(msg || 'esperaba que fuera verdadero'); },
    incluye(lista, valor, msg) {
      if (!lista.includes(valor)) throw new Error(`${msg || 'falta'}: ${mostrar(valor)} no está en ${mostrar(lista)}`);
    },
  };

  async function correr() {
    const fallos = [];
    const filas = [];
    for (const { nombre, fn } of pruebas) {
      try { await fn(A); filas.push({ nombre, ok: true }); }
      catch (e) { fallos.push(nombre); filas.push({ nombre, ok: false, error: e.message }); }
    }
    return { filas, fallos };
  }

  root.Marco = { prueba, correr };
})(window);
