"use strict";
/* Testes da lógica de casamento com parciais no estilo do Vosk:
 * partialresult cumulativo por frase, result final ao pausar,
 * frase seguinte começando do zero. Rode: node tests/match-logic.test.js */
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const start = html.indexOf("/* MATCH-LOGIC-START */");
const end = html.indexOf("/* MATCH-LOGIC-END */");
assert(start > -1 && end > start, "marcadores da lógica não encontrados");
const logic = html.slice(start, end);
const { normalizeWord, advancePosition, isDuplicateFinal } =
  new Function(logic + "; return { normalizeWord, advancePosition, isDuplicateFinal };")();

const script = ("Este é um roteiro de teste fale no seu ritmo sem pressa " +
  "e perceba que o texto acompanha a sua voz se você pausar ele espera")
  .split(" ").map(normalizeWord);

function feed(pos, transcript) {
  const recognized = transcript.split(/\s+/).map(normalizeWord).filter(Boolean);
  return advancePosition(script, pos, recognized);
}

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("ok -", name); }

// Parciais cumulativos do Vosk andando palavra a palavra
check("parciais cumulativos avançam sem voltar", () => {
  let pos = 0;
  const partials = ["este", "este é", "este é um", "este é um roteiro",
    "este é um roteiro de", "este é um roteiro de teste"];
  const seen = [];
  for (const p of partials) { pos = feed(pos, p); seen.push(pos); }
  assert.deepStrictEqual(seen, [...seen].sort((a, b) => a - b));
  assert.strictEqual(pos, 6);
});

// Final fecha a frase; frase seguinte começa do zero e continua
check("final + frase nova continua de onde parou", () => {
  let pos = feed(0, "este é um roteiro de teste");
  pos = feed(pos, "fale no seu");
  pos = feed(pos, "fale no seu ritmo sem pressa");
  assert.strictEqual(pos, 12);
});

// Pausa: nenhum parcial novo = posição parada
check("pausa mantém a posição", () => {
  const pos = feed(0, "este é um roteiro");
  assert.strictEqual(feed(pos, ""), pos);
});

// Improviso fora do roteiro não arrasta; voltar ao roteiro retoma
check("improviso não salta e retorno retoma", () => {
  let pos = feed(0, "este é um roteiro de teste");
  pos = feed(pos, "glória a deus aleluia irmãos");
  assert.strictEqual(pos, 6);
  pos = feed(pos, "fale no seu ritmo");
  assert.strictEqual(pos, 10);
});

// Erro típico de modelo pequeno: palavra parecida casa por tolerância
check("palavra mal ouvida com 1 letra de diferença casa", () => {
  let pos = feed(0, "este é um roteiro de teste");
  pos = feed(pos, "fale no seu ritmo sem pressa");
  pos = feed(pos, "e perceba que o texto acompanha");
  assert.strictEqual(pos, 18);
});

// Final repetido (Chrome) continua ignorado; final novo não
check("final duplicado é detectado", () => {
  assert.strictEqual(isDuplicateFinal("fale no seu ritmo", 1000, "fale no seu ritmo", 2000), true);
  assert.strictEqual(isDuplicateFinal("fale no seu ritmo", 1000, "sem pressa", 2000), false);
});

// Roteiro inteiro em frases curtas, posição monotônica até o fim
check("roteiro inteiro termina no fim sem voltar", () => {
  const phrases = ["este é um roteiro de teste", "fale no seu ritmo sem pressa",
    "e perceba que o texto acompanha a sua voz", "se você pausar ele espera"];
  let pos = 0;
  for (const phrase of phrases) {
    const words = phrase.split(" ");
    for (let i = 1; i <= words.length; i++) {
      const next = feed(pos, words.slice(0, i).join(" "));
      assert(next >= pos, "posição voltou");
      pos = next;
    }
  }
  assert.strictEqual(pos, script.length);
});

console.log(`\n${passed} testes passaram`);
