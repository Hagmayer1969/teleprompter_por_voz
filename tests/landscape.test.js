"use strict";
/* Testes da v3.1: paisagem sem zoom/corte do rosto.
 * Rodar: node tests/landscape.test.js */
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const start = html.indexOf("/* MATCH-LOGIC-START */");
const end = html.indexOf("/* MATCH-LOGIC-END */");
assert(start > -1 && end > start, "marcadores da lógica não encontrados");
const logic = html.slice(start, end);
const { cameraVideoConstraints, frameFit } =
  new Function(logic + "; return { cameraVideoConstraints, frameFit };")();

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("ok -", name); }

check("deitado pede câmera em paisagem; em pé, em retrato", () => {
  const land = cameraVideoConstraints(true);
  assert.strictEqual(land.width.ideal, 1920);
  assert.strictEqual(land.height.ideal, 1080);
  assert.ok(Math.abs(land.aspectRatio.ideal - 16/9) < 1e-9);
  const port = cameraVideoConstraints(false);
  assert.strictEqual(port.width.ideal, 1080);
  assert.strictEqual(port.height.ideal, 1920);
  assert.ok(Math.abs(port.aspectRatio.ideal - 9/16) < 1e-9);
});

check("fonte em retrato no horizontal: quadro inteiro, sem zoom", () => {
  const f = frameFit(1080, 1920, 1280, 720);
  assert.strictEqual(f.mode, "contain");
  assert.deepStrictEqual([f.sx, f.sy, f.sw, f.sh], [0, 0, 1080, 1920],
    "usa a fonte inteira, nada cortado");
  assert.strictEqual(f.dh, 720);
  assert.strictEqual(f.dw, 405);
  assert.ok(f.dx > 0, "barras laterais em vez de zoom no rosto");
});

check("fonte em paisagem no horizontal: preenche o quadro", () => {
  const f = frameFit(1920, 1080, 1280, 720);
  assert.strictEqual(f.mode, "cover");
  assert.deepStrictEqual([f.dx, f.dy, f.dw, f.dh], [0, 0, 1280, 720]);
  assert.deepStrictEqual([f.sw, f.sh], [1920, 1080]);
});

check("vertical continua recorte central guiado", () => {
  const f = frameFit(1920, 1080, 720, 1280);
  assert.strictEqual(f.mode, "cover");
  assert.strictEqual(f.sh, 1080);
  assert.ok(f.sx > 0 && f.sw < 1920, "recorta o centro, como a guia mostra");
  const g = frameFit(1080, 1920, 720, 1280);
  assert.deepStrictEqual([g.sw, g.sh], [1080, 1920]);
});

check("preview em paisagem é contain e controles cabem deitado", () => {
  const land = html.slice(html.indexOf("@media (orientation:landscape){"),
                          html.indexOf(".prompter.dragging"));
  assert.ok(land.includes("#preview{object-fit:contain"),
    "preview sem recorte em paisagem");
  assert.ok(land.includes(".prompter{height:min(52dvh"),
    "bloco de texto mais baixo deitado, sem cobrir os controles");
  assert.ok(land.includes("flex-wrap:nowrap"), "controles em uma linha");
  assert.ok(land.includes("safe-area-inset-left"), "respeita safe-area lateral");
  assert.ok(html.includes("syncCameraOrientation"),
    "girar reajusta o stream sem gravar");
  assert.ok(html.includes("state.recording || state.countingDown"),
    "gravando, não troca o stream");
  assert.ok(html.includes("v3.1 — paisagem sem zoom"), "marcador v3.1");
});

console.log("\n" + passed + " testes de paisagem verdes");
