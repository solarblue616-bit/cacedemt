# Cacedent · Contenido

Aplicación de Cacedent para revisar videos y propuestas, con su identidad visual y acceso sin contraseña.

## Sitio existente

https://glistening-choux-0a2bb5.netlify.app/

Este proyecto debe vincularse al sitio existente de Netlify, conservando su dirección.

## Archivos

- `public/index.html`: estructura y propuestas.
- `public/assets/estilos.css`: diseño y colores.
- `public/assets/app.js`: interacción y aprobación visual.
- `public/videos/`: videos que se muestran en la aplicación.
- `netlify.toml`: publica la carpeta `public` sin un proceso de compilación.

El Reel 04 incluye sus 15 segundos y su resolución vertical de 1080 × 1920. La copia web se optimizó para cargar más rápido; el archivo original permanece disponible por separado.

## Actualizaciones a pedido

Juan Carlos solicita el cambio en la conversación. El asistente actualiza y verifica los archivos, sube el cambio a la rama de publicación de GitHub y comprueba el despliegue de Netlify. No se hacen cambios de contenido ni publicaciones por iniciativa propia.

## Estado de esta versión

Conserva el comportamiento del HTML entregado: el video se puede revisar y aprobar en el navegador. El envío real a redes mediante Buffer pertenece al panel conectado, y esta copia estática no contiene ninguna credencial de Buffer.

## Comprobaciones locales

```sh
node --check public/assets/app.js
```
