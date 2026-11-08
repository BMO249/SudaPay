/* SudaPay service worker (hand written, no library).

   What it does:
   - Saves the app shell (HTML, JS, CSS, icons, fonts) so the app opens fast
     and still opens without internet.
   - NEVER saves API answers (/api/...). Balances and payments always come
     live from the server, so a user never sees an old balance as if it were new.

   Strategy:
   - Page navigations: network first, saved index.html when offline.
   - Static files (/assets/*, icons, fonts): cache first, then network.
*/
const VERSION = "sudapay-v1";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/favicon.svg", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// the page asks the new worker to take over (after "Update" is pressed)
self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // money data is never cached
  if (url.pathname.startsWith("/api/") || url.pathname === "/health") return;

  // pages: try the network, fall back to the saved app shell
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put("/index.html", copy));
          return res;
        })
        .catch(() => caches.match("/index.html")),
    );
    return;
  }

  // static files and Google fonts: cache first
  const isStatic = url.origin === self.location.origin
    ? url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/") || url.pathname.endsWith(".svg")
    : url.hostname.endsWith("fonts.googleapis.com") || url.hostname.endsWith("fonts.gstatic.com");
  if (isStatic) {
    event.respondWith(
      caches.match(req).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok || res.type === "opaque") {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        }),
      ),
    );
  }
});
