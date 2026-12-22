const express = require("express");
const { addonBuilder, getRouter } = require("stremio-addon-sdk");
const channels = require("./channels");

const manifest = {
  id: "com.perritorom.argentina-tv",
  version: "1.2.0",
  name: "Argentina TV",
  description: "Addon personal para organizar canales y fuentes compatibles con Stremio.",
  logo: "https://placehold.co/256x256?text=AR+TV",
  resources: ["catalog", "meta", "stream"],
  types: ["tv"],
  catalogs: [{ type: "tv", id: "argentina-tv-national", name: "Mis canales" }],
  idPrefixes: ["argentina-tv:"]
};

const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(({ type, id }) => {
  if (type !== "tv" || id !== "argentina-tv-national") return Promise.resolve({ metas: [] });
  return Promise.resolve({ metas: channels.map(channel => ({
    id: channel.id, type: "tv", name: channel.name,
    poster: channel.poster, description: channel.description
  })) });
});

builder.defineMetaHandler(({ type, id }) => {
  const channel = channels.find(item => item.id === id);
  if (!channel || type !== "tv") return Promise.resolve({ meta: null });
  return Promise.resolve({ meta: {
    id: channel.id, type: "tv", name: channel.name,
    poster: channel.poster, description: channel.description
  } });
});

function requestDailymotion(url, options = {}) {
  return new Promise((resolve, reject) => {
    const https = require("node:https");
    // Use Node's normal TLS configuration. Setting SSL_OP_NO_TICKET here
    // would do the opposite of Streamlink's compatibility fix.
    const request = https.request(url, {
      method: options.method || "GET",
      headers: options.headers || {}
    }, response => {
      const chunks = [];
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => resolve({
        statusCode: response.statusCode || 0,
        body: Buffer.concat(chunks).toString("utf8")
      }));
    });
    request.setTimeout(15000, () => request.destroy(new Error("Tiempo de espera agotado al conectar con Dailymotion.")));
    request.on("error", reject);
    request.end();
  });
}

async function resolveTelefeStream() {
  const pageUrl = "https://www.mitelefe.com/telefe-en-vivo";
  const userAgent = "Mozilla/5.0 ArgentinaTVAddon/1.0";
  const pageResponse = await fetch(pageUrl, { headers: { "User-Agent": userAgent } });
  if (!pageResponse.ok) throw new Error("Telefe no respondió la página oficial (HTTP " + pageResponse.status + ").");
  const html = await pageResponse.text();
  const playerMatch = html.match(/data-player-url=["']([^"']+)["']/i);
  if (!playerMatch) throw new Error("No se encontró el reproductor oficial de Telefe.");
  const playerUrl = playerMatch[1].replace(/&amp;/g, "&");
  const parsedPlayerUrl = new URL(playerUrl);
  const host = parsedPlayerUrl.hostname.toLowerCase().replace(/^www\./, "");

  // Telefe can point to a public Dailymotion player. Resolve that public player
  // through Dailymotion's player metadata endpoint, as Streamlink's plugin does.
  if (host === "dailymotion.com") {
    const idMatch = parsedPlayerUrl.pathname.match(/\/(?:embed\/video|video|live)\/([A-Za-z0-9]+)/i);
    if (!idMatch) throw new Error("No se pudo identificar el video público de Dailymotion.");
    const metadataUrl = new URL("https://www.dailymotion.com/player/metadata/video/" + encodeURIComponent(idMatch[1]));
    // Streamlink only sends "embedder" when starting from an embedder page.
    // Telefe already supplies a direct /video/<id> URL, so don't add it here.
    // Dailymotion can reject TLS sessions that use session tickets.
    // Match the compatibility fix used by Streamlink's public plugin.
    const dmResponse = await requestDailymotion(metadataUrl.toString(), {
      method: "GET",
      headers: {
        "User-Agent": userAgent,
        "Accept": "application/json",
        "Referer": pageUrl,
        "Priority": "u=1, i"
      }
    });
    if (dmResponse.statusCode < 200 || dmResponse.statusCode >= 300) {
      throw new Error("Dailymotion no entregó los datos del reproductor (HTTP " + dmResponse.statusCode + ").");
    }
    let metadata;
    try { metadata = JSON.parse(dmResponse.body); }
    catch { throw new Error("Dailymotion devolvió datos no válidos para el reproductor."); }
    if (metadata.error) throw new Error("Dailymotion informó que la transmisión no está disponible.");
    const qualities = metadata.qualities || {};
    const entries = Array.isArray(qualities.auto) ? qualities.auto : [];
    const hlsEntry = entries.find(item => item && item.type === "application/x-mpegURL" && typeof item.url === "string");
    if (!hlsEntry) throw new Error("Dailymotion no ofreció una variante HLS pública para Telefe.");
    const hlsUrl = new URL(hlsEntry.url);
    if (hlsUrl.protocol !== "https:") throw new Error("Dailymotion devolvió una dirección de video no segura.");
    // Validate with GET rather than HEAD: some HLS CDNs reject HEAD even
    // when the playlist itself is playable.
    const check = await requestDailymotion(hlsUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": userAgent, "Referer": pageUrl, "Priority": "u=1, i" }
    });
    if (check.statusCode < 200 || check.statusCode >= 300 || !check.body.includes("#EXTM3U")) {
      throw new Error("Dailymotion no entregó una playlist HLS reproducible (HTTP " + check.statusCode + ").");
    }
    return { url: hlsUrl.toString(), requestHeaders: { "Referer": pageUrl, "User-Agent": userAgent } };
  }

  if (host === "youtube.com" || host === "youtu.be") {
    throw new Error("Telefe devolvió un reproductor de YouTube; no hay una playlist HLS directa para Stremio.");
  }
  if (host !== "mitelefe.com") throw new Error("La página devolvió un reproductor de un dominio no reconocido.");

  const headers = {
    "Origin": "https://mitelefe.com",
    "Referer": pageUrl,
    "Content-Type": "application/json",
    "User-Agent": userAgent
  };
  const tokenResponse = await fetch("https://mitelefe.com/vidya/tokenize", {
    method: "POST",
    headers,
    body: JSON.stringify({ url: playerUrl })
  });
  if (!tokenResponse.ok) throw new Error("El servicio oficial de Telefe no autorizó la reproducción (HTTP " + tokenResponse.status + ").");
  const tokenData = await tokenResponse.json();
  const hlsUrl = typeof tokenData === "string" ? tokenData : tokenData && tokenData.url;
  if (typeof hlsUrl !== "string" || !/^https:\/\//i.test(hlsUrl) || !/\.m3u8(?:[?#]|$)/i.test(hlsUrl)) {
    throw new Error("Telefe no devolvió una playlist HLS compatible.");
  }
  const playlistUrl = new URL(hlsUrl);
  if (!["mdstrm.com", "cdn.mdstrm.com"].some(domain => playlistUrl.hostname === domain || playlistUrl.hostname.endsWith("." + domain))) {
    throw new Error("La playlist devuelta no pertenece al proveedor esperado.");
  }
  const check = await fetch(hlsUrl, { method: "HEAD", headers: { "Origin": headers.Origin, "Referer": headers.Referer, "User-Agent": userAgent } });
  if (!check.ok) throw new Error("La playlist de Telefe no está disponible (HTTP " + check.status + ").");
  return { url: hlsUrl, requestHeaders: { "Origin": headers.Origin, "Referer": headers.Referer, "User-Agent": userAgent } };
}

builder.defineStreamHandler(async ({ type, id }) => {
  if (type !== "tv") return { streams: [] };
  const channel = channels.find(item => item.id === id);
  if (!channel || !channel.stream) return { streams: [] };
  if (channel.stream.telefe === true) {
    try {
      const resolved = await resolveTelefeStream();
      return { streams: [{
        url: resolved.url,
        name: "Telefe · En vivo",
        description: "Señal oficial de Telefe resuelta dinámicamente.",
        behaviorHints: { notWebReady: true, proxyHeaders: { request: resolved.requestHeaders } }
      }] };
    } catch (error) {
      console.error("[Telefe] No se pudo resolver la señal oficial por HLS:", error.message);
      // Official Telefe YouTube live as a standards-based fallback. This keeps
      // the channel visible in Stremio without scraping or replaying temporary tokens.
      return { streams: [{
        ytId: "bfxCwvFOd9c",
        name: "Telefe · En vivo (YouTube oficial)",
        description: "Transmisión publicada por el canal verificado de Telefe."
      }] };
    }
  }
  return { streams: [{
    ...channel.stream,
    name: channel.stream.name || channel.name,
    description: channel.stream.description || `Fuente configurada para ${channel.name}`
  }] };
});

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

function requireAdmin(req, res, next) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return res.status(503).send("Falta configurar ADMIN_PASSWORD en Render.");
  const header = req.headers.authorization || "";
  const match = header.match(/^Basic (.+)$/i);
  if (!match) {
    res.set("WWW-Authenticate", 'Basic realm="Argentina TV Admin"');
    return res.status(401).send("Autenticación requerida.");
  }
  let decoded = "";
  try { decoded = Buffer.from(match[1], "base64").toString("utf8"); } catch {}
  const separator = decoded.indexOf(":");
  const username = separator >= 0 ? decoded.slice(0, separator) : "";
  const supplied = separator >= 0 ? decoded.slice(separator + 1) : "";
  const a = Buffer.from(supplied);
  const b = Buffer.from(password);
  const validPassword = a.length === b.length && require("crypto").timingSafeEqual(a, b);
  if (username !== "admin" || !validPassword) {
    res.set("WWW-Authenticate", 'Basic realm="Argentina TV Admin"');
    return res.status(401).send("Usuario o contraseña incorrectos.");
  }
  next();
}

const adminPage = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Argentina TV · Administración</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#10131b;color:#f4f5f7;font:16px system-ui,sans-serif}
main{max-width:760px;margin:32px auto;padding:0 16px}.panel{background:#1b2130;border:1px solid #30394d;border-radius:16px;padding:20px;margin:16px 0}
h1{font-size:26px;margin:0 0 8px}p,.muted{color:#aeb8ca}.muted{font-size:13px}
label{display:block;font-size:14px;margin:14px 0 6px}input,select,textarea{width:100%;padding:12px;border:1px solid #414c62;border-radius:9px;background:#111722;color:white;font:inherit}
button{border:0;border-radius:9px;padding:11px 15px;background:#77a7ff;color:#101827;font-weight:700;cursor:pointer;margin:8px 6px 0 0}
button.secondary{background:#3b465d;color:#fff}button.danger{background:#8c3944;color:#fff}
.item{border-top:1px solid #354055;padding:14px 0}.item strong{display:block}.item small{color:#aeb8ca;word-break:break-word}
#status{padding:10px 0;color:#a8d5b4;white-space:pre-wrap}.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media(max-width:560px){.row{grid-template-columns:1fr}main{margin:18px auto}}
</style></head><body><main>
<h1>Argentina TV</h1><p>Panel privado para administrar tu catálogo.</p>
<div class="panel"><h2 id="formTitle">Agregar canal</h2>
<form id="channelForm">
<input type="hidden" id="channelId">
<label>Nombre del canal</label><input id="name" required maxlength="70" placeholder="Ej. TV Pública">
<label>URL del logo (opcional)</label><input id="poster" type="url" placeholder="https://...">
<label>Descripción</label><input id="description" maxlength="180" placeholder="Canal argentino">
<div class="row"><div><label>Tipo de fuente</label><select id="kind"><option value="none">Sin transmisión</option><option value="url">Enlace directo de video</option><option value="ytId">ID de YouTube</option><option value="externalUrl">Abrir página externa</option></select></div>
<div><label>Fuente</label><input id="source" placeholder="https://... o ID de YouTube"></div></div>
<p class="muted">Usá fuentes oficiales, propias o autorizadas. Una página web normal no siempre se reproduce dentro de Stremio.</p>
<button type="submit">Guardar canal</button><button type="button" class="secondary" id="cancel" hidden>Cancelar edición</button>
</form><div id="status"></div></div>
<div class="panel"><h2>Canales cargados</h2><div id="list">Cargando...</div></div>
<p class="muted">Los cambios se guardan en GitHub y activan un nuevo despliegue en Render. No compartas la contraseña de este panel.</p>
</main>
<script>
const $=id=>document.getElementById(id);
let channels=[];
function status(message,error=false){$('status').textContent=message;$('status').style.color=error?'#ff9b9b':'#a8d5b4'}
async function request(url,options={}){const response=await fetch(url,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})},credentials:'same-origin'});const data=await response.json().catch(()=>({error:'Respuesta no válida'}));if(!response.ok)throw new Error(data.error||'Error '+response.status);return data}
function render(){const list=$('list');list.replaceChildren();if(!channels.length){list.textContent='Todavía no hay canales.';return}
channels.forEach(channel=>{const item=document.createElement('div');item.className='item';const title=document.createElement('strong');title.textContent=channel.name;const detail=document.createElement('small');detail.textContent=channel.stream?(channel.stream.name||'Fuente configurada'):'Sin transmisión';const edit=document.createElement('button');edit.textContent='Editar';edit.className='secondary';edit.onclick=()=>editChannel(channel);const del=document.createElement('button');del.textContent='Eliminar';del.className='danger';del.onclick=()=>deleteChannel(channel.id);item.append(title,detail,document.createElement('br'),edit,del);list.append(item)})}
async function load(){try{const data=await request('/api/channels');channels=data.channels;render()}catch(e){status(e.message,true)}}
function editChannel(channel){$('channelId').value=channel.id;$('name').value=channel.name;$('poster').value=channel.poster||'';$('description').value=channel.description||'';const stream=channel.stream||{};const kind=stream.url?'url':stream.ytId?'ytId':stream.externalUrl?'externalUrl':'none';$('kind').value=kind;$('source').value=stream[kind]||'';$('formTitle').textContent='Editar canal';$('cancel').hidden=false;window.scrollTo({top:0,behavior:'smooth'})}
function resetForm(){$('channelForm').reset();$('channelId').value='';$('formTitle').textContent='Agregar canal';$('cancel').hidden=true}
$('cancel').onclick=resetForm;
$('kind').onchange=()=>{$('source').disabled=$('kind').value==='none';$('source').placeholder=$('kind').value==='ytId'?'ID de YouTube':'https://...'};$('kind').dispatchEvent(new Event('change'));
$('channelForm').onsubmit=async event=>{event.preventDefault();const payload={id:$('channelId').value||undefined,name:$('name').value.trim(),poster:$('poster').value.trim(),description:$('description').value.trim(),kind:$('kind').value,source:$('source').value.trim()};try{status('Guardando en GitHub...');const result=await request('/api/channels',{method:'POST',body:JSON.stringify(payload)});channels=result.channels;render();resetForm();status('Guardado. Render iniciará un nuevo despliegue automáticamente. Esperá a que figure Live antes de probarlo en Stremio.')}catch(e){status(e.message,true)}};
async function deleteChannel(id){if(!confirm('¿Eliminar este canal?'))return;try{status('Eliminando...');const result=await request('/api/channels/'+encodeURIComponent(id),{method:'DELETE'});channels=result.channels;render();status('Canal eliminado. Render iniciará un nuevo despliegue automáticamente.')}catch(e){status(e.message,true)}}
load();
</script></body></html>`;

app.get("/admin", requireAdmin, (req, res) => {
  res.set("Cache-Control", "no-store");
  res.type("html").send(adminPage);
});

app.get("/api/channels", requireAdmin, (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ channels });
});

function validateAndBuild(body, existingChannels) {
  const name = String(body.name || "").trim();
  const poster = String(body.poster || "").trim();
  const description = String(body.description || "").trim();
  const kind = String(body.kind || "none");
  const source = String(body.source || "").trim();
  if (!name || name.length > 70) throw new Error("El nombre es obligatorio y debe tener hasta 70 caracteres.");
  if (poster && !isHttpsUrl(poster)) throw new Error("El logo debe usar una dirección HTTPS válida.");
  let stream = null;
  if (kind === "url" || kind === "externalUrl") {
    if (!isHttpsUrl(source)) throw new Error("La fuente debe ser una dirección HTTPS válida.");
    stream = kind === "url" ? { url: source, name: "En vivo" } : { externalUrl: source, name: "Abrir página" };
  } else if (kind === "ytId") {
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(source)) throw new Error("Ingresá un ID de YouTube válido.");
    stream = { ytId: source, name: "YouTube" };
  } else if (kind !== "none") {
    throw new Error("Tipo de fuente no reconocido.");
  }
  const oldId = String(body.id || "");
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 45) || "canal";
  const id = oldId || "argentina-tv:" + slug;
  if (!id.startsWith("argentina-tv:")) throw new Error("ID de canal inválido.");
  if (!oldId && existingChannels.some(channel => channel.id === id)) throw new Error("Ya existe un canal con ese nombre. Cambiá el nombre.");
  return { id, name, poster: poster || "https://placehold.co/300x450?text=Canal", description, stream };
}

function isHttpsUrl(value) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

async function saveChannelsToGitHub(nextChannels) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Falta configurar GITHUB_TOKEN en Render.");
  const repo = "perritorom/argentina-tv";
  const branch = "main";
  const api = "https://api.github.com/repos/" + repo + "/contents/channels.json";
  const headers = {
    "Accept": "application/vnd.github+json",
    "Authorization": "Bearer " + token,
    "X-GitHub-Api-Version": "2022-11-28"
  };
  const currentResponse = await fetch(api + "?ref=" + branch, { headers });
  if (!currentResponse.ok) throw new Error("GitHub no pudo leer channels.json (HTTP " + currentResponse.status + "). Revisá los permisos del token.");
  const current = await currentResponse.json();
  const content = Buffer.from(JSON.stringify(nextChannels, null, 2) + "\n").toString("base64");
  const updateResponse = await fetch(api, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Update Argentina TV channel list",
      content,
      sha: current.sha,
      branch
    })
  });
  if (!updateResponse.ok) {
    const error = await updateResponse.json().catch(() => ({}));
    throw new Error("GitHub no pudo guardar los canales: " + (error.message || updateResponse.status));
  }
}

app.post("/api/channels", requireAdmin, async (req, res) => {
  try {
    const next = [...channels];
    const channel = validateAndBuild(req.body || {}, next);
    const index = next.findIndex(item => item.id === channel.id);
    if (index >= 0) next[index] = channel;
    else next.push(channel);
    await saveChannelsToGitHub(next);
    res.json({ ok: true, channels: next });
  } catch (error) {
    res.status(400).json({ error: error.message || "No se pudo guardar." });
  }
});

app.delete("/api/channels/:id", requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const next = channels.filter(item => item.id !== id);
    if (next.length === channels.length) return res.status(404).json({ error: "No se encontró ese canal." });
    await saveChannelsToGitHub(next);
    res.json({ ok: true, channels: next });
  } catch (error) {
    res.status(400).json({ error: error.message || "No se pudo eliminar." });
  }
});

app.use(getRouter(builder.getInterface()));

const port = Number(process.env.PORT) || 7000;
app.listen(port, "0.0.0.0", () => console.log(`Argentina TV escuchando en el puerto ${port}`));
