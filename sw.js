// Funciona sem internet: tenta a rede (para receber atualizações) e cai na cópia guardada.
const CAIXA = "diario-v1";
const ARQUIVOS = ["./", "index.html", "logica.js", "app.js", "manifest.webmanifest", "icone-192.png", "icone-512.png"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(ARQUIVOS))));

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copia = r.clone();
        if (r.ok) caches.open(CAIXA).then((c) => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
