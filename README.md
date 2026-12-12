# ÓRBITA

Visualizador de música electrónica en 3D con un planeta por pista. Escuchá las demos, explorá la biblioteca, abrí archivos de tu dispositivo o generá techno, progressive house y melodic techno en el navegador.

## Primer recorrido

1. Pulsá Reproducir. Los satélites de graves, medios y agudos completan una órbita cada 1, 2 y 4 beats.
2. Abrí **Ajustes → Rotación del planeta**. La superficie acelera en cada beat y completa una vuelta cada 32 pulsos. Podés elegir 8, 16, 32, 64 o desactivarla. Si el tempo detectado no coincide con tu pista, ajustá el BPM visual.
3. Explorá el universo con arrastre y zoom. Exportá un archivo `.orbita` para conservar la selección y los ajustes. Los audios locales y generados se incluyen en el archivo. Compartilo solo si tenés permiso para distribuirlos.

## Cielo musical

Los destellos aparecen por grupos al ritmo del bajo y los agudos. Los acentos de percusión disparan estrellas fugaces celestes y violetas. Los golpes graves más marcados generan meteoritos ámbar con fragmentos. Cuando vuelve el bajo tras una pausa, puede aparecer una lluvia breve.

En **Ajustes → Cantidad de estrellas** podés cambiar la densidad del fondo. El valor inicial es 35 %. Al llevarlo a cero quedan las fugaces y los meteoritos.

En **Ajustes → Cielo musical** regulá el brillo entre 0 y 150 %. El valor 0 desactiva los efectos. Si tu dispositivo pide reducir el movimiento, los universos nuevos empiezan con el cielo musical apagado. Cada universo exportado conserva el ajuste. Las estelas siguen el tiempo de la pista al pausar, adelantar o retroceder.

## Ejecutar en tu equipo

Desde la raíz del proyecto, con Python 3 instalado, ejecutá

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Abrí [la aplicación local](http://127.0.0.1:8080/). El audio requiere HTTP o HTTPS para cargar los recursos. La app funciona sin claves, cuentas, compilación ni servicios de backend.

## Pruebas

Usá Node.js 24 y ejecutá `node --test tests/orbita.test.cjs`. Las pruebas cubren recursos, síntesis de audio, archivos de universo y rotación.

## Despliegue

Publicá el contenido de `dist/` en cualquier servidor estático. En GitHub, elegí **Settings → Pages → Source → GitHub Actions** y ejecutá **Actions → Publicar ÓRBITA → Run workflow** sobre main. Los siguientes cambios en main ejecutan pruebas y despliegue. [Guía de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Para compartir con otro agente

> Leé AGENTS.md, ejecutá las pruebas y serví dist/ por HTTP. Verificá la reproducción y el giro de los planetas. Conservá todos los recursos y los créditos al desplegar.

## Música y créditos

Las seis pistas de la biblioteca de Kevin MacLeod y Scott Buckley se distribuyen bajo CC BY 4.0. Conservá [los créditos, fuentes y cambios de formato](dist/creditos.txt). Los universos inspirados en DJs contienen demos, no grabaciones de esos artistas. La licencia de las seis pistas se aplica a esas grabaciones. El código aún no tiene una licencia de distribución específica.
