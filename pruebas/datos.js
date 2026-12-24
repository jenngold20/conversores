// Chats de ejemplo INVENTADOS para las pruebas. No poner acá chats, fotos, nombres ni teléfonos reales.
(function (root) {
  'use strict';

  // Un mensaje de WhatsApp (formato Android) de "Persona Uno", con foto adjunta por defecto.
  // hora: '3:01' (de la tarde). Sábado 19/12/2026 → turno SADOFE.
  const mensaje = (hora, texto, conFoto = true) =>
    `19/12/2026, ${hora} p. m. - Persona Uno: ` +
    (conFoto ? `IMG-20261219-WA00${hora.replace(':', '')}.jpg (archivo adjunto)\n` : '') + texto + '\n';

  const chat = (...mensajes) => mensajes.map((m) => mensaje(...m)).join('');

  root.Datos = { mensaje, chat };
})(window);
