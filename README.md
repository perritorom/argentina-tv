# Argentina TV para Stremio

Addon personal no listado con un panel privado para administrar canales.

## Panel de administración

Abrí `https://TU-SERVICIO.onrender.com/admin`. El acceso usa autenticación HTTP básica:
- Usuario: `admin`
- Contraseña: el valor configurado en Render como `ADMIN_PASSWORD`

El panel guarda cambios en `channels.json` mediante la API de GitHub. Render detecta el commit y vuelve a desplegar automáticamente.

## Variables de entorno requeridas en Render

- `ADMIN_PASSWORD`: contraseña larga y única para el panel.
- `GITHUB_TOKEN`: token fine-grained de GitHub limitado a este repositorio, con permiso **Contents: Read and write**.

No publiques ni compartas estos valores. Si el token se filtra, revocalo desde GitHub.

## Fuentes compatibles

Cada canal puede tener:
- `stream: { "url": "https://...", "name": "En vivo" }` para una URL directa compatible.
- `stream: { "ytId": "ID_DE_YOUTUBE", "name": "YouTube" }` para un ID de YouTube.
- `stream: { "externalUrl": "https://...", "name": "Abrir página" }` para abrir una página externa.
- `stream: null` para dejar el canal sin fuente.

Agregá únicamente fuentes propias, oficiales o cuyo uso esté autorizado. Una página web común no siempre es un video reproducible dentro de Stremio.

## Instalación y ejecución

Requiere Node.js 18 o superior. Ejecutar `npm install` y `npm start`.
