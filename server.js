const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");
const channels = require("./channels");

const manifest = {
  id: "com.perritorom.argentina-tv",
  version: "1.0.0",
  name: "Argentina TV",
  description: "Catálogo de canales nacionales argentinos. Las transmisiones se incorporarán únicamente desde fuentes oficiales autorizadas.",
  logo: "https://placehold.co/256x256?text=AR+TV",
  resources: ["catalog", "meta", "stream"],
  types: ["tv"],
  catalogs: [
    {
      type: "tv",
      id: "argentina-tv-national",
      name: "Canales nacionales argentinos"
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

// Se devolverán streams solo cuando haya URLs oficiales y autorizadas.
builder.defineStreamHandler(() => Promise.resolve({ streams: [] }));

const port = Number(process.env.PORT) || 7000;
serveHTTP(builder.getInterface(), { port });
console.log(`Argentina TV addon escuchando en el puerto ${port}`);
