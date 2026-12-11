# Cacedent · Contenido

Interfaz sin contraseña para revisar videos y propuestas, aprobar el contenido y elegir su fecha y hora de publicación.

## Uso

1. Abrir Videos o Carruseles y elegir el contenido.
2. Revisar las imágenes con las miniaturas y pulsar Continuar.
3. Activar las redes deseadas y elegir la fecha y hora de publicación (America/Lima).
4. Confirmar Aprobar y programar desde el panel conectado. La copia HTML solo guarda la selección en el navegador.

El recorrido conserva fecha, hora y redes al volver a revisar las imágenes. Cada red indica si recibirá el contenido. El botón final se habilita solo con una red activa y una fecha y hora futuras.

Los horarios ofrecidos proceden del calendario real de Cacedent en Buffer. La API no proporciona datos de personas conectadas ni recomendaciones de audiencia. En la copia HTML son una instantánea del calendario; en el panel se consultan al cargar. No se muestran fechas de creación.

## Archivos

- public/index.html: interfaz y propuestas.
- public/assets/app.js: revisión, aprobación y elección de fecha.
- public/assets/schedule.js: fechas y conversión de zona horaria a UTC.
- public/assets/estilos.css: identidad visual y diseño adaptable.
- public/videos/: video de Cacedent optimizado para la web.
- server/buffer-api.mjs: servidor usado por el panel conectado.
- scripts/build-html.py: exportación de un HTML portátil.

## Comprobaciones

```sh
node --check public/assets/app.js
node --check public/assets/schedule.js
node --test scripts/check-buffer.mjs
```

## Exportar el HTML con el video incluido

```sh
python scripts/build-html.py --output index.html --embed-video
```

Las fechas locales se guardan en el navegador y no se envían a Buffer. En el panel conectado, solo Aprobar y programar confirma el contenido y envía la publicación para la fecha elegida. El servidor valida el canal, el contenido revisado, el estado de Buffer y la fecha futura.

Las credenciales se guardan como secretos del servidor y no forman parte de este repositorio ni del HTML.

## Publicación

netlify.toml mantiene public como carpeta de publicación. El sitio existente es https://glistening-choux-0a2bb5.netlify.app/. Su vinculación automática con este repositorio sigue pendiente. El panel con Buffer se despliega por separado.

Las actualizaciones se realizan cuando se solicitan en esta conversación.

## Redes y propuestas visuales

El panel muestra Facebook, Instagram y TikTok de Cacedent. Los interruptores incluyen o excluyen cada red de un envío; si todas están desactivadas, no se puede programar. Solo se programan las redes seleccionadas, tras aprobar el contenido y confirmar fecha y hora. Las propuestas nuevas incluyen imágenes generadas con IA y conservan el logo de Cacedent. Las escenas son publicitarias e ilustrativas; no representan testimonios ni pacientes reales. No se han publicado contenidos durante las comprobaciones.

## Descargar carruseles

Al revisar un carrusel, Descargar imágenes guarda un único ZIP con las imágenes originales numeradas en orden. No requiere aprobar ni programar. La copia HTML incluye la misma descarga con sus imágenes integradas.
