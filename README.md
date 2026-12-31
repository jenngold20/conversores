# Conversores de chats de WhatsApp para SISEP y Urbetrack

Convierten el chat de WhatsApp de un operativo (venta ilegal, evento masivo, partido de fútbol, fuera de operatoria) en lo que hay que cargar en cada sistema, con las mismas reglas de calles, turnos y clasificación para los dos:

| Sistema | Qué se genera | Cómo se carga |
| --- | --- | --- |
| **SISEP** | un Excel o un JSON (`vna-filas-v2`), con los mismos datos | lo lee el script de Tampermonkey de [`tampermonkey/`](tampermonkey/) y completa el formulario con las fotos |
| **Urbetrack** | un Excel (`records-…-manual-….xlsx`) | se sube a la carga rápida de Urbetrack |

Todo se procesa en el navegador: no hay servidor y el chat no sale de la computadora. La única consulta externa es la verificación de calles contra el geocodificador de USIG, y es opcional.

**Usarlo:** <https://jenngold20.github.io/conversores/>

## Qué hace la página

Se elige la carpeta del chat (el `.txt` y las fotos) una sola vez y se revisa una tabla donde cada fila ya viene clasificada. Se descargan:

- el **Excel** o el **JSON** para SISEP,
- el **Excel** para Urbetrack,
- el **chat corregido** (`.txt`, con las calles, actas e infractores arreglados) y un **reporte de cambios**.

Una fila nunca sale sin foto, y lo que va a los dos sistemas sale en la misma cantidad. La verificación de calles con USIG es opcional.

## Cómo está organizado

```
index.html             La página (única pantalla de la aplicación)
src/
  interfaz/            app.js (pantalla y descargas) y estilos.css
  motores/             Lógica pura, sin DOM: reciben texto y devuelven datos
    sisep.js           chat → filas → JSON para SISEP
    urbetrack.js       chat → registros → Excel (.xlsx armado sin librerías) y chat corregido
  compartido/          Lo que usan los dos motores y la interfaz
    calles.js          Reglas de calles, zonas, feriados y turno SADOFE: un solo lugar para los dos sistemas
    texto.js           Normalización de texto
    usig.js            Consultas a USIG: en paralelo, con caché
    utilidades.js      Escapar HTML, descargar archivos, nombre del Excel
tampermonkey/          Script que carga el JSON en el formulario de SISEP
pruebas/               Pruebas automáticas (ver más abajo)
```

Criterios que sigue el código:

- **Motores separados de la interfaz.** `motores/` no toca el DOM y funciona en el navegador y en Node (`module.exports`).
- **Una regla, un lugar.** Si una calle, una zona o un feriado cambia, se corrige una vez en `compartido/` y vale para SISEP y Urbetrack.
- **Dependencias explícitas.** Cada archivo declara de qué depende y falla con un mensaje claro si falta algo.
- **Sin dependencias externas ni paso de compilación.** HTML, CSS y JavaScript planos; se publica tal cual en GitHub Pages.
- **Rápido.** USIG se consulta de a 6 direcciones a la vez, sin repetir las ya consultadas.

## Reglas principales

- **Tipo de fila:** Secuestro (con acta `AS…`), Relevamiento, Disuasión, y los tipos que solo existen en Urbetrack (Reclamo, Hoja de ruta, Punto crónico, Patrulla, Derivado), que en SISEP van como relevamiento.
- **Turno:** mañana 07–13, tarde 13–19, noche 19–07. SADOFE: sábados, domingos y feriados, y la noche desde el viernes a las 19 hasta el lunes a las 7.
- **Dirección:** se normalizan nombres y alturas; una altura terminada en `00` se ajusta a la siguiente, y las zonas sin dirección usan la que corresponde a cada una. Los cruces se resuelven a una altura que SISEP encuentra.
- **Varios rubros** en un mismo relevamiento (SISEP): uno principal y el resto como extras.
- **Fuera de operatoria** y **precintos** del acta de secuestro: solo SISEP, no salen en el Excel de Urbetrack.
- **Por nombre de archivo:** `futbol` → partido de fútbol, `evento` → evento masivo, `maraton` → evento en zona "Otros".

## Pruebas

Abrir `pruebas/index.html` en el navegador, o desde la terminal:

```bash
bash pruebas/correr.sh
```

Usan un mini marco propio (`pruebas/marco.js`) y chats **inventados** (`pruebas/datos.js`); la consulta a USIG se simula, así que no necesitan red. GitHub Actions las corre en cada cambio (`.github/workflows/pruebas.yml`).

Los chats reales (con fotos, nombres o teléfonos) no se guardan en este repositorio.

## Script de Tampermonkey

[`tampermonkey/sisep_vna_carga_rapida.user.js`](tampermonkey/sisep_vna_carga_rapida.user.js) carga cada fila del Excel o del JSON en el formulario *Venta no autorizada* de SISEP: operativo, zona, rubros, acta, precintos, qué se hizo y las fotos. La copia publicada no trae la dirección de la planilla compartida de errores; se puede pegar desde el panel del script ("Registro de errores").

[`tampermonkey/urbetrack_carga_rapida.user.js`](tampermonkey/urbetrack_carga_rapida.user.js) carga en Urbetrack el Excel del conversor, con las fotos. Una fila sin foto no se guarda.

Para instalar cualquiera de los dos en otra computadora: abrir el archivo en GitHub, tocar **Raw** y aceptar la instalación en Tampermonkey.

## Cómo contribuir

1. Cambiar el código en una rama.
2. Correr `bash pruebas/correr.sh`; si se agrega una regla, agregar su prueba en `pruebas/`.
3. Un cambio de reglas de calles o turnos se hace en `compartido/`, nunca copiado en cada motor.
