// Funciones de texto que usan los motores y las páginas (window.Texto, o require en Node).
(function (root) {
  'use strict';

  // Minúsculas y sin tildes: "Pepirí" → "pepiri".
  const sinAcentos = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // Solo letras y números separados por un espacio: "Av. Pepirí, 100" → "av pepiri 100".
  const palabras = (s) => sinAcentos(s).replace(/[^a-z0-9]+/g, ' ').trim();

  // 5 → "05"
  const dosDigitos = (n) => String(n).padStart(2, '0');

  const Texto = { sinAcentos, palabras, dosDigitos };
  if (typeof module !== 'undefined' && module.exports) module.exports = Texto;
  else root.Texto = Texto;
})(typeof window !== 'undefined' ? window : globalThis);
