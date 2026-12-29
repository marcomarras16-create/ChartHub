// Vite inserisce la lista chiusa delle risorse e la revisione della build.
const prefix = "charthub-shell:" + self.registration.scope + ":";
const version = prefix + "__VERSION__";
// Pages reindirizza index.html alla directory. Memorizza la risposta
// canonica per poterla servire anche alle navigazioni offline.
const index = self.registration.scope;
const urls = new Set(
  __ASSETS__.map(
    (path) => new URL(path === "index.html" ? "./" : path, index).href,
  ),
);

self.addEventListener("install", (event) => {
  // La nuova versione attende la chiusura delle schede precedenti.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await cache.addAll(
        [...urls].map(
          (url) =>
            new Request(url, { cache: "reload", credentials: "same-origin" }),
        ),
      );
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== version) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const page =
    request.mode === "navigate" ? url.origin + url.pathname : request.url;
  const key = page === new URL("index.html", index).href ? index : page;
  if (!urls.has(key)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(version);
      return (await cache.match(key)) ?? fetch(request);
    })(),
  );
});

// Solo dopo conferma esplicita, senza sostituire la shell di altre schede.
self.addEventListener("message", event=>{
 if(event.data!=="apply-update")return
 event.waitUntil((async()=>{
 const clients=await self.clients.matchAll({includeUncontrolled:true,type:"window"})
 if(clients.some(client=>client.id!==event.source?.id && client.url.startsWith(index))){
 event.source?.postMessage("other-tabs");return
 }
 await self.skipWaiting()
 })())
})
