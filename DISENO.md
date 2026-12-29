# Atril: app de partituras

**Para quién:** el abuelo. Letra grande, botones con texto, todo en español, funciona sin conexión.
**Origen:** app original. De MobileSheets solo se ha estudiado la descripción pública de funciones; no se ha usado su código, sus textos ni su aspecto.

## Enfoque
App web instalable (PWA). Sirve para Android, iPhone y tablet, y se puede empaquetar como APK.
Descartado: Android nativo (deja fuera iPhone/iPad) y descompilar MobileSheets (es una app de pago de otro autor).

## Incluye
- Importar PDF, imágenes, HEIC, MusicXML/MXL, ABC, ChordPro, texto, Word (.docx), ZIP y fotos de la cámara
- Biblioteca con búsqueda, compositor, género, tonalidad y favoritas
- Setlists: ordenar, repetir partituras y tocarlas seguidas
- Atril: tocar o deslizar, pedal Bluetooth, media página, dos páginas, desplazamiento automático, zoom, noche
- Editar: lápiz, rotulador, texto, símbolos, goma; girar, recortar, ordenar, duplicar y quitar páginas; letra, acordes y transporte
- Metrónomo, exportar a PDF con anotaciones, copia de seguridad

## No incluye (por ahora)
Audio con bucle A-B, enlaces entre páginas, MIDI, sincronización en la nube o entre tablets, gestos faciales,
y editar notas sueltas de un PDF o una foto.

## Datos
Todo queda en el teléfono (IndexedDB). No hay servidor ni cuentas; por eso existe la copia de seguridad.
