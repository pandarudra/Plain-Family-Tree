// Lets the installed app open without internet: newest version when online, last copy when not
const CACHE = "plain-family-tree";
addEventListener("install", e => {
  skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(["./", "manifest.webmanifest", "icon.svg", "icon-512.png"])));
});
addEventListener("activate", e => e.waitUntil(clients.claim()));
addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => await caches.match(e.request, {ignoreSearch: true}) || Response.error()));
});
