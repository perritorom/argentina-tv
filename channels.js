// Configuración de canales de Argentina TV.
// Para activar un canal, agregá un objeto "stream" con UNA de estas opciones:
// { url: "https://...", name: "En vivo" }  // enlace directo compatible con Stremio
// { ytId: "ID_DE_YOUTUBE", name: "YouTube" } // ID del video/transmisión
// { externalUrl: "https://...", name: "Abrir en navegador" } // abre una página externa
// Usá fuentes que tengas autorización para reproducir. Una página web común no siempre
// es una transmisión directa compatible con Stremio.

module.exports = [
  { id: "argentina-tv:tv-publica", name: "TV Pública", poster: "https://placehold.co/300x450?text=TV+Publica", description: "Canal público nacional argentino.", stream: null },
  { id: "argentina-tv:canal-9", name: "El Nueve", poster: "https://placehold.co/300x450?text=El+Nueve", description: "Canal de televisión abierta argentino.", stream: null },
  { id: "argentina-tv:telefe", name: "Telefe", poster: "https://placehold.co/300x450?text=Telefe", description: "Canal de televisión abierta argentino.", stream: null },
  { id: "argentina-tv:eltrece", name: "eltrece", poster: "https://placehold.co/300x450?text=eltrece", description: "Canal de televisión abierta argentino.", stream: null },
  { id: "argentina-tv:america", name: "América", poster: "https://placehold.co/300x450?text=America", description: "Canal de televisión abierta argentino.", stream: null },
  { id: "argentina-tv:net-tv", name: "NET TV", poster: "https://placehold.co/300x450?text=NET+TV", description: "Canal de televisión abierta argentino.", stream: null },
  { id: "argentina-tv:canal-26", name: "Canal 26", poster: "https://placehold.co/300x450?text=Canal+26", description: "Canal argentino de noticias.", stream: null }
];
