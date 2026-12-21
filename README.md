# Argentina TV para Stremio

Addon personal no listado para organizar canales argentinos y otras fuentes compatibles con Stremio.

## Estado

- Catálogo de canales editable.
- Cada canal puede tener una fuente opcional.
- El addon no se publica en el catálogo comunitario de Stremio.
- Render entrega una URL pública: no estar listado no equivale a tener contraseña. Cualquiera que conozca la URL puede acceder al addon.
- Solo se deben agregar transmisiones propias, oficiales o cuyo uso esté autorizado.

## Tipos de fuente admitidos

En `channels.js`, cada canal puede incluir una propiedad `stream` con una de estas formas:

```js
stream: { url: "https://servidor/stream.m3u8", name: "En vivo" }
```

```js
stream: { ytId: "ID_DE_YOUTUBE", name: "YouTube" }
```

```js
stream: { externalUrl: "https://sitio-oficial.example/vivo", name: "Abrir sitio oficial" }
```

Una página web normal no necesariamente es una URL de video reproducible directamente. El soporte de formatos y protocolos depende de la aplicación Stremio.

## Editar canales

Cada entrada tiene `id`, `name`, `poster`, `description` y `stream`. Para agregar un canal, duplicá una entrada y asignale un ID único que comience con `argentina-tv:`. Para dejarlo en el catálogo sin reproducción, usá `stream: null`.

## Ejecutar localmente

Requiere Node.js 18 o superior.

```bash
npm install
npm start
```

El manifiesto estará disponible en `http://localhost:7000/manifest.json`.
