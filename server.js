const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");
const channels = require("./channels");

const manifest = {
  id: "com.perritorom.argentina-tv",
  version: "1.1.0",
  name: "Argentina TV",
  description: "Addon personal no listado para organizar canales y fuentes compatibles con Stremio.",
  logo: "https://placehold.co/256x256?text=AR+TV",
  resources: ["catalog", "meta", "stream"],
  types: ["tv"],
  catalogs: [
    {
      type: "tv",
      id: "argentina-tv-national",
      name: "Mis canales"
    }
  ],
  idPrefixes: ["argentina-tv:"]
};

const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(({ type, id }) => {
  if (type !== "tv" || id !== "argentina-tv-national") return Promise.resolve({ metas: [] });
  return Promise.resolve({
    metas: channels.map((channel) => ({
      id: channel.id,
      type: "tv",
      name: channel.name,
      poster: channel.poster,
      description: channel.description
    }))
  });
});

builder.defineMetaHandler(({ type, id }) => {
  const channel = channels.find((item) => item.id === id);
  if (!channel || type !== "tv") return Promise.resolve({ meta: null });
  return Promise.resolve({
    meta: {
      id: channel.id,
      type: "tv",
      name: channel.name,
      poster: channel.poster,
      description: channel.description
    }
  });
});

builder.defineStreamHandler(({ type, id }) => {
  if (type !== "tv") return Promise.resolve({ streams: [] });
  const channel = channels.find((item) => item.id === id);
  if (!channel || !channel.stream) return Promise.resolve({ streams: [] });

  // Cada canal puede tener una URL directa, un ID de YouTube o una página externa.
  return Promise.resolve({
    streams: [{
      ...channel.stream,
      name: channel.stream.name || channel.name,
      description: channel.stream.description || `Transmisión de ${channel.name}`
    }]
  });
});

const port = Number(process.env.PORT) || 7000;
serveHTTP(builder.getInterface(), { port });
console.log(`Argentina TV addon escuchando en el puerto ${port}`);
