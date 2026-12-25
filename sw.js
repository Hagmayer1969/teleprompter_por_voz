/* Teleprompter por Voz — service worker (v3.1, PWA instalável)
 *
 * Estratégia para nunca prender o usuário numa versão velha:
 * - HTML (navegação): network-first. Online, sempre a versão nova;
 *   offline, cai para a última cópia guardada.
 * - Arquivos do próprio site (manifest, ícones): stale-while-revalidate.
 * - Biblioteca Vosk (CDN) e fontes: cache-first, para abrir offline
 *   depois da primeira visita.
 * - O modelo Vosk de 32 MB NÃO passa por aqui: ele já vive no Cache
 *   Storage próprio da página ("teleprompter-vosk-v2") e este worker
 *   nunca apaga caches que não sejam os dele.
 */
"use strict";

var SHELL_CACHE = "teleprompter-shell-v3.1.0";
var RUNTIME_CACHE = "teleprompter-runtime-v1";
var VOSK_CDN = "https://cdn.jsdelivr.net/npm/vosk-browser@0.0.5/dist/vosk.js";

var PRECACHE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-maskable.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  VOSK_CDN
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      /* Um arquivo que falhe (ex.: PNG ainda não gerado, CDN fora do ar)
         não pode impedir a instalação do worker inteiro. */
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(url).catch(function () { /* segue sem ele */ });
      }));
    })
    /* Sem skipWaiting aqui: versão nova espera a página avisar
       "nova versão, recarregue" e o usuário aceitar. */
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (name) {
        var meu = name.indexOf("teleprompter-shell-") === 0 ||
                  name.indexOf("teleprompter-runtime-") === 0;
        if (meu && name !== SHELL_CACHE && name !== RUNTIME_CACHE) {
          return caches.delete(name);
        }
        return null; /* teleprompter-vosk-v2 e outros: intocados */
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function networkFirst(request) {
  return fetch(request).then(function (response) {
    var copy = response.clone();
    caches.open(SHELL_CACHE).then(function (cache) {
      cache.put("./index.html", copy);
    });
    return response;
  }).catch(function () {
    return caches.match("./index.html", { ignoreSearch: true })
      .then(function (cached) {
        return cached || caches.match("./", { ignoreSearch: true });
      });
  });
}

function staleWhileRevalidate(request) {
  return caches.open(SHELL_CACHE).then(function (cache) {
    return cache.match(request).then(function (cached) {
      var network = fetch(request).then(function (response) {
        if (response && response.ok) cache.put(request, response.clone());
        return response;
      }).catch(function () { return cached; });
      return cached || network;
    });
  });
}

function cacheFirst(request) {
  return caches.open(RUNTIME_CACHE).then(function (cache) {
    return cache.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response && (response.ok || response.type === "opaque")) {
          cache.put(request, response.clone());
        }
        return response;
      });
    });
  });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url = new URL(request.url);

  /* Modelo Vosk (32 MB): a página baixa, confere o SHA-256 e guarda no
     cache próprio dela. O worker não intercepta. */
  if (url.hostname.indexOf("huggingface.co") > -1 ||
      url.pathname.slice(-7) === ".tar.gz") return;

  if (request.mode === "navigate" ||
      (url.origin === self.location.origin &&
       (url.pathname.slice(-1) === "/" || url.pathname.slice(-10) === "index.html"))) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  /* CDN da biblioteca Vosk e fontes do Google: cache-first p/ offline. */
  if (url.hostname === "cdn.jsdelivr.net" ||
      url.hostname === "fonts.googleapis.com" ||
      url.hostname === "fonts.gstatic.com") {
    event.respondWith(cacheFirst(request));
  }
});
