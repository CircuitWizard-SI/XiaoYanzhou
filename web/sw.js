/* Standalone sprint-only service worker; no original app cache is touched. */
importScripts("./offline-assets.js");
const prefix = "xiaoyanzhou-sprint-v1-";
const cacheKey = prefix + self.SPRINT_OFFLINE.hash;
const scope = self.registration.scope;
const assets = self.SPRINT_OFFLINE.files.map(name => new URL(name,scope).href);
const eligible = new Set(assets);
const start = new URL("index.html",scope).href;
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheKey).then(c => c.addAll(assets.map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(item=>item.startsWith(prefix) && item!==cacheKey).map(item=>caches.delete(item)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== new URL(scope).origin || !url.href.startsWith(scope)) return;
  if (request.mode === "navigate" && (url.href === scope || url.pathname === new URL(start).pathname)) {
    event.respondWith(caches.open(cacheKey).then(async c => (await c.match(start)) || fetch(request)));
    return;
  }
  url.hash = ""; url.search = "";
  if (eligible.has(url.href)) {
    event.respondWith(caches.open(cacheKey).then(async c => {
      const r = await c.match(url.href);
      if (r && !request.headers.has('Range')) return r;
      if (r && url.pathname.endsWith('.pdf')) {
        const range = request.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/);
        if (range) {
          const b = await r.arrayBuffer(), from = Number(range[1]), to = Math.min(range[2] ? Number(range[2]) : b.byteLength-1,b.byteLength-1);
          if (from <= to) return new Response(b.slice(from,to+1),{status:206,headers:{"Content-Type":"application/pdf","Content-Range":"bytes "+from+"-"+to+"/"+b.byteLength,"Content-Length":to-from+1,"Accept-Ranges":"bytes"}});
        }
        return r;
      }
      return fetch(request);
    }));
  }
});

