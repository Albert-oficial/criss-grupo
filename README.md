# ALBERT DEV CODE — catálogo digital

Proyecto inicial Node.js + Express listo para publicar en Render.

## Diseño visual actualizado
- Estética negra con acentos morados neón inspirada en la referencia de ALBERT DEV CODE.
- Logotipo vectorial con la letra A, ilustración del robot y tarjetas de catálogo.
- Animaciones discretas (hover y brillo), sin fondos de partículas ni efectos pesados.
- Tres productos de demostración de ejemplo se cargan en el primer inicio; puedes editarlos o eliminarlos desde `/admin.html`.

## Funciones incluidas
- Página pública adaptable a celular y computadora.
- Catálogo con filtros: gratuitos, premium y personalizados.
- Búsqueda de productos.
- Demostración interactiva del HTML original dentro de un iframe.
- Vista previa de escritorio y móvil.
- Panel de administración en `/admin.html`.
- Publicación de proyectos `.html` o `.zip` (ZIP debe incluir `index.html`).
- Portada opcional, precio, descripción y categoría.
- Ocultar, publicar y eliminar productos.
- Enlaces configurables a WhatsApp, canal y grupo.
- Sección de promoción de SHIRLEY AI con sus características y un chat web integrado.
- El chat de la página consulta a la IA del bot mediante una API privada entre servidores; no abre WhatsApp ni expone el número del bot.

## Ejecutar localmente
1. Instala Node.js 20 o superior.
2. En la carpeta del proyecto ejecuta `npm install`.
3. Configura variables de entorno (ver abajo).
4. Ejecuta `npm start`.
5. Abre `http://localhost:3000`.

## Variables de entorno
- `ADMIN_PASSWORD`: contraseña privada del panel.
- `SESSION_SECRET`: cadena larga y aleatoria para firmar la cookie de administrador.
- `WHATSAPP_NUMBER`: número internacional solo con dígitos, incluyendo código de país. Para Perú comienza con 51. No pongas `+`.
- `CHANNEL_URL`: enlace de invitación del canal de WhatsApp.
- `GROUP_URL`: enlace de invitación del grupo.
- `SITE_URL`: dirección pública de esta página.
- `SHIRLEY_BOT_URL`: URL base del servicio Render donde está desplegada SHIRLEY AI, por ejemplo `https://tu-bot.onrender.com` (sin `/` al final).
- `SHIRLEY_WEB_API_KEY`: secreto compartido entre ALBERT DEV CODE y SHIRLEY AI. Debe ser exactamente el mismo en ambos servicios.

No compartas `ADMIN_PASSWORD` ni `SESSION_SECRET`.

## Publicar en Render
1. Sube estos archivos a un repositorio privado de GitHub.
2. En Render crea un servicio Web Service conectado al repositorio.
3. Build Command: `npm install`.
4. Start Command: `npm start`.
5. Añade `ADMIN_PASSWORD` y `SESSION_SECRET` en Environment.
6. Añade `WHATSAPP_NUMBER`, `CHANNEL_URL` y `GROUP_URL` cuando tengas los enlaces.
7. Añade un Persistent Disk montado en `/opt/render/project/src/storage`. Si utilizas el `render.yaml`, revisa el plan y el disco al crear el servicio.
8. Para conectar el chat web, sigue `INTEGRACION_SHIRLEY_AI/README.md` y configura `SHIRLEY_BOT_URL` y `SHIRLEY_WEB_API_KEY` en este servicio.
9. Abre `https://TU-SERVICIO.onrender.com/admin.html` para iniciar sesión.

## Cómo subir proyectos
- Un único HTML: sube el archivo `.html`; se guardará como `index.html`.
- Proyecto con varios archivos: crea un ZIP con `index.html`, CSS, JS e imágenes conservando las rutas relativas.
- El ZIP puede contener una carpeta raíz única con el proyecto dentro.
- Añade portada y elige Gratis, Premium o Personalizado.
- Para proyectos premium, el precio se muestra y el visitante consulta por WhatsApp. Este starter NO procesa pagos automáticamente ni entrega archivos premium; eso requiere integrar un proveedor de pagos y un sistema de entrega protegido.

## Seguridad y límites de esta primera versión
- El panel está protegido por contraseña y cookie firmada.
- Las demos se muestran en un iframe con sandbox. Algunos proyectos que necesiten permisos especiales del navegador pueden requerir ajustes.
- No subas proyectos de terceros sin permiso ni archivos ejecutables.
- Este starter no inspecciona ni elimina scripts maliciosos de los HTML subidos. Publica únicamente proyectos que hayas creado o revisado.
- El almacenamiento de archivos en Render necesita un disco persistente. Sin él, los archivos pueden perderse en despliegues/reinicios.
- Para un emprendimiento con ventas reales conviene añadir base de datos, backups y pagos antes de aceptar pedidos a escala.


## Conexión con SHIRLEY AI

El chat web consulta el servicio existente de SHIRLEY AI. Configura en Render de ALBERT DEV CODE:
- `SHIRLEY_BOT_URL`: URL base del servicio Render de SHIRLEY AI, sin barra final.
- `SHIRLEY_WEB_API_KEY`: secreto compartido con el servicio de SHIRLEY AI.

En Render de SHIRLEY AI configura la misma variable `SHIRLEY_WEB_API_KEY`. El servidor de ALBERT DEV CODE envía el catálogo publicado y el enlace `CHANNEL_URL` en cada consulta, por lo que SHIRLEY puede recomendar productos vigentes. Nunca pongas la clave en archivos de `public/` ni la subas a GitHub.

El ZIP incluye el archivo actualizado del bot en `SHIRLEY_AI_ACTUALIZADO/index.js`. Reemplaza el `index.js` del repositorio del bot solo después de guardar una copia de seguridad. Se conserva el flujo Baileys y las funciones existentes; se añade un endpoint privado `/api/web-chat`.
