(function () {
  // Fotos de BTS desde Wikimedia Commons (API pública, sin clave). Solo JPEG; cada una muestra su licencia y su página original.
  // Openverse: buscador de imágenes con licencia abierta (sin clave; máximo 20 por página para uso anónimo).
  // "Bangtan" (nombre oficial del grupo) trae fotos del grupo; "BTS band" traía mucho ruido.
  const API = 'https://api.openverse.org/v1/images/?q=' + encodeURIComponent('Bangtan') + '&page_size=20&page=';
  const PAGINAS = 6;
  const CADA_MS = 7000;

  const frame = document.getElementById('frame');
  const vacio = document.getElementById('vacio');
  const pie = document.getElementById('pie');
  const credito = document.getElementById('credito');
  const fuente = document.getElementById('fuente');

  const textoLimpio = (html) => {
    const d = new DOMParser().parseFromString(String(html || ''), 'text/html');
    return (d.body.textContent || '').replace(/\s+/g, ' ').trim();
  };

  function mostrar(fotos) {
    frame.innerHTML = '';
    fotos.forEach((f, i) => {
      const img = new Image();
      img.alt = f.titulo;
      img.src = f.url;
      if (i === 0) img.classList.add('on');
      frame.appendChild(img);
    });
    vacio.hidden = true;
    frame.hidden = false;
    pie.hidden = false;
    let actual = 0;
    const pintar = (i) => {
      const imgs = frame.querySelectorAll('img');
      imgs.forEach((im, k) => im.classList.toggle('on', k === i));
      const f = fotos[i];
      credito.textContent = (f.autor ? f.autor + ' · ' : '') + (f.licencia || 'Wikimedia Commons');
      fuente.href = f.pagina;
    };
    pintar(0);
    // Con el mouse encima la foto se queda quieta; al salir vuelve a cambiar.
    let pausa = false;
    frame.addEventListener('mouseenter', () => { pausa = true; });
    frame.addEventListener('mouseleave', () => { pausa = false; });
    if (fotos.length > 1) setInterval(() => {
      if (pausa) return;
      actual = (actual + 1) % fotos.length;
      pintar(actual);
    }, CADA_MS);
  }

  const pedir = (n) => fetch(API + n).then((r) => r.json()).catch(() => ({ results: [] }));
  Promise.all(Array.from({ length: PAGINAS }, (_, i) => pedir(i + 1)))
    .then((paginas) => {
      const vistos = new Set();
      const fotos = [];
      paginas.forEach((p) => (p.results || []).forEach((r) => {
        if (!r.url || !/^https:/.test(r.url) || vistos.has(r.url)) return;
        vistos.add(r.url);
        fotos.push({
          url: r.url,
          pagina: r.foreign_landing_url || r.url,
          titulo: textoLimpio(r.title || 'BTS'),
          autor: textoLimpio(r.creator || '').slice(0, 60),
          licencia: r.license ? 'CC ' + r.license.toUpperCase() : '',
        });
      }));
      if (!fotos.length) throw new Error('sin fotos');
      mostrar(fotos);
    })
    .catch(() => {
      vacio.textContent = 'No se pudieron cargar las imágenes. Revisá la conexión.';
    });
})();
