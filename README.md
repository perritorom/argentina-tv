# Argentina TV para Stremio

Addon en desarrollo para organizar canales nacionales argentinos en un catálogo de Stremio.

## Estado actual

- Catálogo inicial de canales nacionales.
- Servidor basado en el SDK oficial `stremio-addon-sdk`.
- El endpoint de streams todavía no entrega transmisiones.
- Solo se agregarán enlaces de emisión oficiales y autorizados; no se extraerán señales privadas ni se eludirán protecciones.

## Ejecutar localmente

Requiere Node.js 18 o superior.

```bash
npm install
npm start
```

El manifiesto estará disponible en `http://localhost:7000/manifest.json`.

## Despliegue

Configurar el servicio para ejecutar `npm install` y `npm start`. El proveedor debe ofrecer HTTPS para instalarlo en Stremio.
