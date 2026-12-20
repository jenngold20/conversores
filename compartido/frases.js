// Frase motivacional y dibujitos de tiza de fondo. Cambian cada vez que se recarga la página.
// Para sumar una frase, agregala a la lista FRASES. La página tiene que tener <div id="frase"></div>.
(function () {
  const FRASES = [
    'Un paso a la vez también es avanzar.',
    'Hoy es un buen día para que las cosas salgan bien.',
    'Lo que hacés importa, aunque a veces no se note.',
    'Respirá hondo: ya resolviste cosas más difíciles.',
    'Hecho con ganas sale mejor.',
    'Cada fila cargada es una menos.',
    'No hace falta que sea perfecto para que esté muy bien.',
    'Vas mejor de lo que pensás.',
    'Las grandes cosas se hacen de a poquito.',
    'Tu esfuerzo de hoy es el alivio de mañana.',
    'Si te equivocás, se corrige. Y seguimos.',
    'Que nada te apague el brillo.',
    'Paciencia y constancia: la mejor combinación.',
    'Un mate, una sonrisa y a seguir.',
    'Confiá en vos: sabés lo que hacés.',
    'Lo difícil de ayer hoy ya te sale solo.',
    'Celebrá también los logros chiquitos.',
    'Descansar también es parte del trabajo.',
    'Con calma se llega igual, y se llega mejor.',
    'Hoy podés ser la buena noticia de alguien.',
    'Empezar es la mitad del camino.',
    'Sos capaz de mucho más de lo que imaginás.',
    'Los días nublados también terminan con estrellas.',
    'Poné el corazón y el resto se acomoda.',
    'Todo lo que aprendiste hasta acá te acompaña.',
    'Una cosa por vez, y todo va saliendo.',
    'Tratate con la misma paciencia que les tenés a los demás.',
    'Pedir ayuda también es una forma de avanzar.',
    'El orden de hoy es la tranquilidad de mañana.',
    'Que tu día tenga más risas que pendientes.',
    'Nadie lo hace como vos.',
    'Seguí: ya falta menos.',
    'La constancia le gana al apuro.',
    'Hacelo con cariño, se nota siempre.',
    'Cada día trae una oportunidad nueva.',
    'Mirá todo lo que ya lograste.',
    'Los errores son borradores de algo mejor.',
    'Hoy alcanza con dar lo mejor que tengas hoy.',
    'En equipo todo pesa menos.',
    'Guardá un ratito del día para vos.'
  ];
  const PALETAS = [
    ['#f1e9ff', '#fde6ef'], ['#e0f5ea', '#e4effd'], ['#fff0e2', '#fde6ef'],
    ['#e4effd', '#f1e9ff'], ['#fff6d9', '#e3f5ea'], ['#fde6ef', '#fff3dc']
  ];
  const TIZAS = ['#eb9db5', '#b29cec', '#84cba8', '#f2b184', '#8bbbe8', '#e8c45c'];
  // Trazos a mano alzada, en un cuadro de 60 x 60.
  const DIBUJOS = [
    'M30 51C20 42 8 33 9 21C10 10 24 8 30 20C35 8 50 9 51 21C52 33 40 42 29 52',
    'M30 51C20 42 8 33 9 21C10 10 24 8 30 20C35 8 50 9 51 21C52 33 40 42 29 52',
    'M30 7L37 23L54 24L41 35L46 52L30 42L15 52L20 35L7 24L24 23L31 6',
    'M30 7L37 23L54 24L41 35L46 52L30 42L15 52L20 35L7 24L24 23L31 6',
    'M30 10V50M10 30H50M17 17L43 43M43 17L17 43',
    'M30 8C32 24 36 28 52 30C36 32 32 36 30 52C28 36 24 32 8 30C24 28 28 24 30 8',
    'M39 9C22 11 15 25 21 38C26 49 40 52 49 45C36 44 28 35 29 24C30 17 34 12 39 9',
    'M30 24C22 8 40 8 31 24C46 14 52 30 36 30C52 38 40 50 31 36C26 52 10 42 25 31C8 28 16 12 29 24'
  ];
  const al = (n) => Math.floor(Math.random() * n);
  const entre = (a, b) => a + Math.random() * (b - a);

  function dibujo(x, y, tam, opacidad) {
    const d = DIBUJOS[al(DIBUJOS.length)];
    // Dos pasadas apenas corridas, como cuando se repasa con tiza.
    return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${entre(-22, 22).toFixed(0)}) scale(${(tam / 60).toFixed(2)})"
      stroke="${TIZAS[al(TIZAS.length)]}" opacity="${opacidad}"><path d="${d}"/><path d="${d}" transform="translate(1.6 1.2)" stroke-width="1.6" opacity=".7"/></g>`;
  }
  const svg = (id, w, h, dibujos) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" aria-hidden="true" focusable="false">
    <filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse">
      <feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" result="onda"/>
      <feDisplacementMap in="SourceGraphic" in2="onda" scale="5" result="trazo"/>
      <feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="4"/>
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 4.4" result="grano"/>
      <feComposite in="trazo" in2="grano" operator="in"/>
    </filter>
    <g filter="url(#${id})" fill="none" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">${dibujos}</g></svg>`;

  function fondo() {
    const capa = document.createElement('div');
    capa.className = 'tizas';
    document.body.prepend(capa);
    let ancho = 0, alto = 0;
    const pintar = () => {
      if (innerWidth <= ancho && innerHeight <= alto) return;
      ancho = Math.max(ancho, innerWidth); alto = Math.max(alto, innerHeight);
      const paso = 125; let s = '';
      // Los dibujos esquivan los textos del encabezado.
      const textos = [...document.querySelectorAll('header h1, header p, header .chip, header .lede')].flatMap((el) => {
        const rango = document.createRange(); rango.selectNodeContents(el); return [...rango.getClientRects()];
      });
      const tapa = (x, y, t) => textos.some((q) => x < q.right + 14 && x + t > q.left - 14 && y < q.bottom + 10 && y + t > q.top - 10);
      for (let y = 0; y < alto; y += paso) for (let x = 0; x < ancho; x += paso) {
        for (let intento = 0; intento < 6; intento++) {
          const dx = x + entre(0, 60), dy = y + entre(0, 60), tam = entre(26, 52);
          if (tapa(dx, dy, tam)) continue;
          s += dibujo(dx, dy, tam, .8); break;
        }
      }
      capa.innerHTML = svg('tiza-fondo', ancho, alto, s);
    };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(pintar);
    let espera;
    addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(pintar, 200); });
  }

  function frase() {
    const caja = document.getElementById('frase');
    if (!caja) return;
    let ultima = -1, i = al(FRASES.length);
    try { ultima = Number(localStorage.getItem('frase-ultima') ?? -1); } catch (e) { /* sin almacenamiento */ }
    if (i === ultima) i = (i + 1) % FRASES.length;
    try { localStorage.setItem('frase-ultima', i); } catch (e) { /* sin almacenamiento */ }
    const [a, b] = PALETAS[al(PALETAS.length)];
    caja.className = 'frase';
    caja.style.background = `linear-gradient(100deg, ${a}, ${b})`;
    const grupo = (id) => svg(id, 190, 84, dibujo(8, 24, 46, 1) + dibujo(74, 12, 34, 1) + dibujo(128, 30, 42, 1));
    caja.innerHTML = grupo('tiza-izq') + '<p></p>' + grupo('tiza-der');
    caja.querySelector('p').textContent = FRASES[i];
  }

  // Un perrito arriba a la izquierda y un gatito arriba a la derecha, distintos en cada carga. Las fotos salen de APIs gratis y sin
  // clave; si la primera no responde, se prueba con la otra. Solo se pide la foto: no se manda nada de la página.
  // Si ninguna responde, no aparece nada.
  const pedirFoto = (url, leer) => async () => leer(await (await fetch(url,
    { referrerPolicy: 'no-referrer', credentials: 'omit', signal: AbortSignal.timeout(6000) })).json());
  const MASCOTAS = {
    perrito: [pedirFoto('https://dog.ceo/api/breeds/image/random', (r) => r.message),
      pedirFoto('https://api.thedogapi.com/v1/images/search?mime_types=jpg,png&size=small', (r) => r[0].url)],
    gatito: [pedirFoto('https://api.thecatapi.com/v1/images/search?mime_types=jpg,png&size=small', (r) => r[0].url),
      async () => 'https://cataas.com/cat?type=square&width=240&height=240&t=' + Date.now()]
  };
  async function mascota(cual) {
    const cabecera = document.querySelector('header');
    if (!cabecera) return;
    // El lugar se reserva de entrada, para que los textos no salten cuando llega la foto.
    cabecera.classList.add('con-mascotas', 'con-' + cual);
    if (getComputedStyle(cabecera).display === 'grid') cabecera.classList.add('mascotas-columna');
    for (const pedir of MASCOTAS[cual]) {
      try {
        const foto = new Image();
        foto.alt = `Foto de un ${cual}`;
        foto.referrerPolicy = 'no-referrer';
        const lista = new Promise((ok, mal) => { foto.onload = ok; foto.onerror = mal; setTimeout(mal, 10000); });
        foto.src = await pedir();
        await lista;
        foto.className = 'mascota ' + cual;
        if (cual === 'perrito') cabecera.prepend(foto); else cabecera.append(foto);
        return;
      } catch (e) { /* se prueba con la otra */ }
    }
    cabecera.classList.remove('con-' + cual);
  }

  const estilo = document.createElement('style');
  estilo.textContent = `
    .tizas { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
    .tizas svg { display: block; }
    .frase { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 92px; padding: 4px 18px;
      margin-bottom: 20px; border-radius: 22px; border: 1px solid rgba(255, 255, 255, .9); overflow: hidden;
      box-shadow: 0 12px 32px -16px rgba(59, 42, 128, .18); }
    .frase svg { flex: none; }
    .frase p { margin: 0; flex: 1; text-align: center; text-wrap: balance; color: #4b3d84; font: 700 32px/1.15 'Caveat', 'Segoe Print', cursive; }
    @media (max-width: 900px) { .tizas { opacity: .45; } .frase svg { display: none; } .frase { padding: 16px 18px; } .frase p { font-size: 27px; } }
    header.con-mascotas { position: relative; }
    .mascota { width: 112px; height: 112px; object-fit: cover; border-radius: 24px; border: 4px solid #fff;
      box-shadow: 0 12px 28px -12px rgba(59, 42, 128, .35); animation: mascota .5s ease-out; }
    .gatito { transform: rotate(3deg); }
    .perrito { transform: rotate(-3deg); }
    @keyframes mascota { from { opacity: 0; } }
    @media (min-width: 901px) {
      header.mascotas-columna { column-gap: 32px; }
      header.mascotas-columna.con-gatito { grid-template-columns: 1fr minmax(0, 440px) 112px; }
      header.mascotas-columna.con-perrito { grid-template-columns: 112px 1fr minmax(0, 440px); }
      header.mascotas-columna.con-perrito.con-gatito { grid-template-columns: 112px 1fr minmax(0, 400px) 112px; }
      header.mascotas-columna.con-perrito .brand { grid-column: 2; }
      header.top.con-mascotas:not(.mascotas-columna) { min-height: 112px; }
      header.top.con-gatito:not(.mascotas-columna) { padding-right: 136px; }
      header.top.con-perrito:not(.mascotas-columna) { padding-left: 136px; }
      header:not(.mascotas-columna) > .mascota { position: absolute; top: 0; }
      header:not(.mascotas-columna) > .gatito { right: 0; }
      header:not(.mascotas-columna) > .perrito { left: 0; }
    }
    @media (max-width: 900px) {
      header.con-mascotas { position: static; }
      .mascota { position: absolute; top: 12px; width: 60px; height: 60px; border-radius: 16px; border-width: 3px; }
      .gatito { right: 16px; }
      .perrito { left: 16px; }
      header.top > .perrito { left: 172px; } /* al lado de "Volver al inicio" */
    }
    @media print { .tizas, .mascota { display: none; } }`;
  document.head.append(estilo);
  fondo();
  frase();
  mascota('perrito');
  mascota('gatito');
})();
