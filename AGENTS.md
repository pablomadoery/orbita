# Trabajar con ÓRBITA

- Editá directamente dist/. El código fuente del sitio es HTML, CSS y JavaScript sin empaquetador. Usá rutas relativas para conservar el funcionamiento en subdirectorios.
- app.js maneja la cámara, el audio, el análisis y la escena. rotation.js calcula el ángulo con el reloj de audio. Conservá la sincronización al pausar, buscar y reanudar.
- composer.js sintetiza audio y studio.js controla el generador. archive.js importa y exporta universos. Mantené los identificadores de las pistas y la compatibilidad con archivos sin el ajuste spin.
- Ejecutá node --test tests/orbita.test.cjs con Node 24. Serví dist/ por HTTP y probá reproducción, zoom, modo universo y ajustes en escritorio y móvil.
- Publicá únicamente el contenido de dist/ cuando se solicite un despliegue. Conservá creditos.txt. Evitá subir archivos personales y credenciales.
- music.js contiene los cálculos de ADN, mezcla, eventos y síntesis de patrones. cinema.js dibuja efectos y define los recorridos. live.js gestiona el panel, audio, atlas y grabación. Si reemplazás pistas incluidas, actualizá sus firmas y ejecutá node scripts/library-dna.cjs con FFmpeg para regenerar library-dna.js.
