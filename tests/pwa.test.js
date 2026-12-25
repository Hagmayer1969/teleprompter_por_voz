/* Testes do PWA v2.5: manifest, ícones, service worker e instalação.
   Rodar: node tests/pwa.test.js */
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok -", name); }

const manifest = JSON.parse(read("manifest.webmanifest"));
const index = read("index.html");
const sw = read("sw.js");

test("manifest é JSON válido com identidade pt-BR", () => {
  assert.strictEqual(manifest.name, "Teleprompter por Voz");
  assert.ok(manifest.short_name && manifest.short_name.length <= 12);
  assert.strictEqual(manifest.lang, "pt-BR");
  assert.strictEqual(manifest.display, "standalone");
  assert.strictEqual(manifest.theme_color, "#0b0e13");
  assert.strictEqual(manifest.background_color, "#0b0e13");
});

test("start_url e scope dentro do caminho do GitHub Pages", () => {
  assert.strictEqual(manifest.start_url, "/teleprompter_por_voz/");
  assert.strictEqual(manifest.scope, "/teleprompter_por_voz/");
  assert.ok(manifest.start_url.startsWith(manifest.scope));
});

test("ícones 192 e 512, incluindo maskable, arquivos presentes", () => {
  const sizes = manifest.icons.map((i) => i.sizes + ":" + i.purpose);
  assert.ok(sizes.includes("192x192:any"), sizes.join(","));
  assert.ok(sizes.includes("512x512:any"), sizes.join(","));
  assert.ok(sizes.includes("512x512:maskable"), sizes.join(","));
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(root, icon.src)), icon.src);
  }
});

test("PNGs gerados têm assinatura e dimensões certas", () => {
  for (const [file, size] of [["icons/icon-192.png", 192],
                              ["icons/icon-512.png", 512],
                              ["icons/icon-maskable-512.png", 512]]) {
    const buf = fs.readFileSync(path.join(root, file));
    assert.deepStrictEqual([...buf.subarray(0, 8)],
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], file);
    assert.strictEqual(buf.readUInt32BE(16), size, file + " largura");
    assert.strictEqual(buf.readUInt32BE(20), size, file + " altura");
  }
});

test("página liga manifest, tema e marcador v3.1", () => {
  assert.ok(index.includes('<link rel="manifest" href="manifest.webmanifest">'));
  assert.ok(index.includes('<meta name="theme-color" content="#0b0e13">'));
  assert.ok(index.includes("v3.1 — paisagem sem zoom, rosto inteiro no quadro"));
});

test("fluxo de instalação: prompt, botão, instrução e standalone", () => {
  assert.ok(index.includes("beforeinstallprompt"));
  assert.ok(index.includes('id="installBtn"'));
  assert.ok(index.includes("Instalar aplicativo"));
  assert.ok(index.includes("Adicionar à tela inicial"));
  assert.ok(index.includes("isStandaloneApp"));
  assert.ok(index.includes("appinstalled"));
});

test("service worker registrado com scope relativo", () => {
  assert.ok(index.includes('navigator.serviceWorker.register("sw.js"'));
  assert.ok(index.includes('scope:"./"'));
});

test("SW: HTML network-first com fallback offline", () => {
  assert.ok(sw.includes("networkFirst"));
  assert.ok(sw.includes('request.mode === "navigate"'));
  assert.ok(sw.includes('caches.match("./index.html"'));
});

test("SW: precache do shell e da biblioteca Vosk do CDN", () => {
  for (const item of ["./index.html", "./manifest.webmanifest",
                      "icons/icon-192.png", "icons/icon-512.png",
                      "cdn.jsdelivr.net/npm/vosk-browser@0.0.5"]) {
    assert.ok(sw.includes(item), item);
  }
});

test("SW: nunca apaga o cache do modelo Vosk de 32 MB", () => {
  assert.ok(!sw.includes('caches.delete("teleprompter-vosk'));
  assert.ok(sw.includes("teleprompter-vosk-v2")); /* citado como intocado */
  assert.ok(sw.includes('name.indexOf("teleprompter-shell-")'));
  assert.ok(sw.includes("huggingface.co")); /* modelo não é interceptado */
});

test("SW: aviso de nova versão em vez de prender em versão velha", () => {
  assert.ok(sw.includes("SKIP_WAITING"));
  assert.ok(index.includes("Nova versão disponível"));
  assert.ok(index.includes("updatefound"));
});

console.log("\n" + passed + " testes PWA verdes");
