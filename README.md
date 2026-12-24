# Conversores de chats de WhatsApp para SISEP y Urbetrack

Convierten el chat de WhatsApp de un operativo (venta ilegal, evento masivo, partido de fútbol, fuera de operatoria) en lo que hay que cargar en cada sistema, con las mismas reglas de calles, turnos y clasificación para los dos:

| Sistema | Qué se genera | Cómo se carga |
| --- | --- | --- |
| **SISEP** | un JSON (`vna-filas-v2`) | lo lee el script de Tampermonkey de [`sisep/tampermonkey/`](sisep/tampermonkey/) y completa el formulario con las fotos |
| **Urbetrack** | un Excel (`records-…-manual-….xlsx`) | se sube a la carga rápida de Urbetrack |

Todo se procesa en el navegador: no hay servidor y el chat no sale de la computadora. La única consulta externa es la verificación de calles contra el geocodificador de USIG, y es opcional.

**Usarlo:** <https://jenngold20.github.io/conversores/>

## Herramientas

- **Conversor unificado** (`unificado/`): se elige la carpeta del chat una sola vez, se revisa la tabla y se descargan los dos archivos. Una fila nunca sale sin foto, y las que van a los dos sistemas salen con la misma cantidad.
- **Corrector para Urbetrack** (`urbetrack/`): corrige el texto del chat (calles, actas, infractores) y permite editar a mano lo dudoso antes de generar el Excel.

## Cómo está organizado

```
compartido/            Lo que usan todas las herramientas
  texto.js             Normalización de texto (sin tildes, solo palabras, dos dígitos)
  calles.js            Reglas de calles, zonas, feriados y turno SADOFE: UN solo lugar para los dos sistemas
  usig.js              Consultas a USIG: en paralelo, con caché, y reglas para aceptar el nombre oficial
  utilidades.js        Ayudas de pantalla: escapar HTML, descargar archivos, nombre del Excel
  base.css             Estilos comunes de las páginas
  frases.js            Frase del día
sisep/
  vna-logica.js        Motor de SISEP: chat → filas → JSON
  tampermonkey/        Script que carga el JSON en el formulario de SISEP
urbetrack/
  urbe-logica.js       Motor de Urbetrack: chat → registros → Excel (.xlsx escrito sin librerías)
  corrector-…html      Página del corrector (+ app.js y estilos.css)
unificado/             Página del conversor unificado (index.html + app.js + estilos.css)
inicio/                Portada
pruebas/               Pruebas automáticas (ver más abajo)
```

Criterios que sigue el código:

- **Motores separados de las páginas.** `vna-logica.js` y `urbe-logica.js` no tocan el DOM: reciben texto y devuelven datos. Funcionan en el navegador y en Node (`module.exports`).
- **Una regla, un lugar.** Si una calle, una zona o un feriado cambia, se corrige una vez en `compartido/` y vale para SISEP y Urbetrack.
- **Dependencias explícitas.** Cada archivo declara de qué depende y falla con un mensaje claro si falta, en vez de comportarse distinto sin avisar.
- **Sin dependencias externas ni paso de compilación.** HTML, CSS y JavaScript planos; se abre con doble clic o se publica tal cual en GitHub Pages.
- **Rápido.** USIG se consulta de a 6 direcciones a la vez, sin repetir las ya consultadas; verificar un chat entero tarda segundos.

## Reglas principales

- **Tipo de fila:** Secuestro (con acta `AS…`), Relevamiento, Disuasión, y los tipos que solo existen en Urbetrack (Reclamo, Hoja de ruta, Punto crónico, Patrulla, Derivado), que en SISEP van como relevamiento.
- **Turno:** mañana 07–13, tarde 13–19, noche 19–07. SADOFE: sábados, domingos y feriados, y la noche desde el viernes a las 19 hasta el lunes a las 7.
- **Dirección:** se normalizan nombres y alturas; una altura terminada en `00` se ajusta a la siguiente, y las zonas sin dirección usan la que corresponde a cada una. Los cruces se resuelven a una altura que SISEP encuentra.
- **Varios rubros** en un mismo relevamiento (SISEP): uno principal y el resto como extras.
- **Fuera de operatoria** y **precintos** del acta de secuestro: solo SISEP.
- **Por nombre de archivo:** `futbol` → partido de fútbol, `evento` → evento masivo, `maraton` → evento en zona "Otros".

## Pruebas

Abrir `pruebas/index.html` en el navegador, o desde la terminal:

```bash
bash pruebas/correr.sh
```

Usan un mini marco propio (`pruebas/marco.js`) y chats **inventados** (`pruebas/datos.js`); la consulta a USIG se simula, así que no necesitan red. GitHub Actions las corre en cada cambio (`.github/workflows/pruebas.yml`).

Los chats reales (con fotos, nombres o teléfonos) no se guardan en este repositorio.

## Script de Tampermonkey

[`sisep/tampermonkey/sisep_vna_carga_rapida.user.js`](sisep/tampermonkey/sisep_vna_carga_rapida.user.js) carga cada fila del JSON en el formulario *Venta no autorizada* de SISEP: operativo, zona, rubros, acta, precintos, qué se hizo y las fotos. La copia publicada no trae la dirección de la planilla compartida de errores; se puede pegar desde el panel del script ("Registro de errores").

## Cómo contribuir

1. Cambiar el código en una rama.
2. Correr `bash pruebas/correr.sh`; si se agrega una regla, agregar su prueba en `pruebas/`.
3. Un cambio de reglas de calles o turnos se hace en `compartido/`, nunca copiado en cada motor.
