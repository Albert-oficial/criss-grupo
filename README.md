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
- `GEMINI_API_KEY_1` hasta `GEMINI_API_KEY_8`: pool opcional de hasta ocho claves privadas de Gemini. Shirley prueba otra clave si Gemini devuelve un error de cuota/límite (HTTP 429 o `RESOURCE_EXHAUSTED`). Configura las claves solo en Render; nunca las pongas en `public/` ni en GitHub.
- `GEMINI_API_KEY`: compatibilidad con la configuración antigua de una sola clave; se usa únicamente si no hay ninguna clave numerada configurada.
- `GEMINI_MODEL`: opcional. Por defecto usa `gemini-3.6-flash` para respuestas ágiles.
- `WHATSAPP_NUMBER`: número internacional solo con dígitos, incluyendo código de país. Para Perú comienza con 51. El proyecto trae configurado el contacto indicado por el propietario (`51925341295`); puedes reemplazarlo aquí.
- `CHANNEL_URL`: enlace de invitación del canal de WhatsApp. Si no se configura, se utiliza el canal oficial ya indicado por el propietario.
- `GROUP_URL`: enlace de invitación del grupo.
- `SITE_URL`: dirección pública de esta página.
- `SMTP_HOST`: servidor SMTP de tu proveedor de correo.
- `SMTP_PORT`: puerto SMTP (normalmente 587 para STARTTLS o 465 para SSL).
- `SMTP_SECURE`: `false` para 587 o `true` para 465.
- `SMTP_USER`: usuario/correo autenticado del servicio SMTP.
- `SMTP_PASS`: contraseña SMTP o contraseña de aplicación (no la contraseña normal de Gmail).
- `SMTP_FROM`: remitente verificado; opcional, por defecto usa `SMTP_USER`.

No compartas `ADMIN_PASSWORD`, `SESSION_SECRET` ni `GEMINI_API_KEY`.

## Publicar en Render
1. Sube estos archivos a un repositorio privado de GitHub.
2. En Render crea un servicio Web Service conectado al repositorio.
3. Build Command: `npm install`.
4. Start Command: `npm start`.
5. Añade `ADMIN_PASSWORD` y `SESSION_SECRET` en Environment.
6. Añade `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2` ... hasta `GEMINI_API_KEY_8` en Environment (puedes empezar con menos y completar después). Opcionalmente configura `GEMINI_MODEL`, `WHATSAPP_NUMBER` y `CHANNEL_URL`.
7. Añade un Persistent Disk montado en `/opt/render/project/src/storage`. Si utilizas el `render.yaml`, revisa el plan y el disco al crear el servicio.
8. Abre `https://TU-SERVICIO.onrender.com/admin.html` para iniciar sesión.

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


## SHIRLEY AI en la página web

La asistente de la página utiliza Gemini directamente desde `server.js`. Es independiente del bot de WhatsApp, que conserva sus funciones y despliegue por separado.

- Configura `GEMINI_API_KEY_1` hasta `GEMINI_API_KEY_8` en las variables de entorno de Render para ALBERT DEV CODE. También se admite `GEMINI_API_KEY` como compatibilidad de una sola clave.
- El modelo predeterminado es `gemini-3.6-flash`; puedes cambiarlo mediante `GEMINI_MODEL`.
- Las preguntas frecuentes de obtención gratuita y consultas premium/personalizadas se resuelven mediante respuestas rápidas sin esperar una llamada a Gemini.
- Las preguntas de catálogo y consultas generales se envían a Gemini con contexto del catálogo publicado. Las respuestas idénticas se guardan en caché durante cinco minutos. Si una clave llega al límite de cuota, Shirley intenta automáticamente la siguiente.
- Importante: ocho claves NO significan automáticamente ocho veces más cuota. Las claves creadas dentro del mismo proyecto de Google AI Studio normalmente comparten los límites de ese proyecto. Para disponer de cuotas independientes, Google debe asignar límites independientes a los proyectos/cuentas correspondientes; respeta siempre sus condiciones y límites.
- Los HTML gratuitos dirigen al canal oficial de WhatsApp. Los premium y personalizados dirigen al contacto privado configurado.
- La clave Gemini permanece en el servidor y no se envía al navegador.


## Configuración de SHIRLEY AI (chat web)

En Render, dentro del servicio web `albert-code`, configura las variables `GEMINI_API_KEY_1` hasta `GEMINI_API_KEY_8` con tus claves privadas. Puedes dejar vacías las que no uses. Configura también `GEMINI_MODEL=gemini-3.6-flash`. El servidor prueba modelos alternativos únicamente si Gemini indica que el modelo principal no está disponible.

La clave nunca debe ponerse en `public/`, `app.js`, HTML ni subirse a GitHub. Después de guardar las variables, vuelve a desplegar el servicio. El chat web utiliza `/api/shirley/chat`; el bot independiente de WhatsApp no se modifica.

Si el chat falla, revisa los logs del servicio en Render: esta versión registra el estado HTTP de Gemini sin imprimir las claves. Un error 401/403 suele indicar clave inválida o falta de permisos; 404 indica modelo no disponible; 429 indica límite de uso.


## Shirley AI: respuestas completas y conocimiento de la web
- Shirley construye una base de conocimiento dinámica a partir del texto visible de `public/index.html`, el catálogo publicado y el contenido textual de las demos HTML.
- La base se actualiza automáticamente al menos cada 30 segundos, por lo que los cambios publicados en el catálogo y la página se reflejan sin volver a entrenar Gemini.
- Conserva más contexto reciente de la conversación para entender preguntas de seguimiento.
- Se amplió el límite de salida para reducir respuestas que terminan a mitad de frase y se ajustó el estilo para evitar saludos repetidos.
- Esto es recuperación de información de la web (RAG ligero), no entrenamiento permanente del modelo: Shirley no aprende datos privados de visitantes ni modifica sus propios parámetros.

**Importante:** para que Shirley conozca un producto nuevo, publícalo desde el panel y completa su título, categoría, precio y descripción. El contenido de páginas externas o privadas no se rastrea automáticamente.

## Rediseño del catálogo (diciembre 2026)
- La portada muestra enlaces rápidos al canal, grupo de WhatsApp y TikTok oficial.
- El catálogo inicia en Gratuitos y cambia con transición lateral entre Gratuitos, Premium y Personalizados.
- Se añadieron apartados independientes de Bots y de Ideas/Comentarios.
- Las sugerencias abren el correo del visitante con destino a `aldomacalopu@gmail.com`.
- El grupo oficial se configura por defecto en `GROUP_URL` si no se define la variable.
- En el panel admin, la descripción del proyecto está dentro de un desplegable para mantener el formulario compacto.


## Formulario de contacto: envío directo desde la página
El formulario de ideas utiliza `POST /api/ideas` desde el navegador hacia el servidor. No abre Gmail, Outlook ni la aplicación de correo del visitante. El servidor envía el mensaje a `aldomacalopu@gmail.com` usando SMTP.

En Render configura `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER` y `SMTP_PASS`. Si utilizas Gmail, activa la verificación en dos pasos y crea una contraseña de aplicación; usa esa contraseña como `SMTP_PASS`. No pongas credenciales SMTP en `public/` ni en GitHub. Si no configuras SMTP, el formulario mostrará un aviso y no simulará que el mensaje se envió.

## Navegación y estructura del rediseño
La página queda organizada en cinco secciones principales: Gratuitos, Premium, Personalizados, Bots y Contáctanos. Los enlaces oficiales aparecen inmediatamente debajo del nombre de marca. La sección Bots contiene SHIRLEY AI y CRISS AI; se eliminó la sección repetida de “Conocer a Shirley” que aparecía más abajo. El formulario de ideas y el correo están al final, dentro de Contáctanos.


## Persistencia y sincronización automática con GitHub

Render conserva los archivos mientras el servicio tenga montado el disco persistente definido en `render.yaml` (`/opt/render/project/src/storage`). Además, cada publicación, cambio o eliminación puede crear un commit de respaldo en GitHub. Configura estas variables en Render:

- `GITHUB_TOKEN`: token fine-grained con permiso **Contents: Read and write** únicamente sobre el repositorio de la web.
- `GITHUB_OWNER`: usuario u organización propietaria del repositorio.
- `GITHUB_REPO`: nombre del repositorio.
- `GITHUB_BRANCH`: rama de despliegue (normalmente `main`).
- `GITHUB_STORAGE_PATH`: carpeta de respaldo dentro del repositorio (por defecto `data`).

No pongas el token en archivos del proyecto ni en el navegador. Si no configuras esas variables, el catálogo sigue usando el disco persistente de Render, pero no se sincroniza a GitHub.

## Demos con audio y bots

El visor de demos permite autoplay dentro del iframe cuando el navegador lo autoriza; el usuario debe tocar **Ver demo** para iniciar la experiencia. En Personalizados puedes publicar una ficha sin archivo o adjuntar HTML/ZIP para mostrar una demo. El panel de administración también permite añadir y quitar bots de la sección Bots.
