"use strict";
/* Testes da v3.0: rolagem contínua comandada pela voz.
 * O texto rola sozinho no ritmo base; a atividade da voz acelera,
 * desacelera e para; o reconhecimento só calibra a posição e, se
 * atrasar ou faltar, a rolagem continua sem travar.
 * Rode: node tests/scroll-logic.test.js */
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const start = html.indexOf("/* MATCH-LOGIC-START */");
const end = html.indexOf("/* MATCH-LOGIC-END */");
assert(start > -1 && end > start, "marcadores da lógica não encontrados");
const logic = html.slice(start, end);
const { createScroller, scrollerReset, scrollerSetBaseWpm, scrollerNoteVoice,
        scrollerSpeaking, scrollerCalibrate, scrollerTick,
        scrollerSetManualPaused, scrollerSetArmed, SCROLL_DEFAULT_WPM } =
  new Function(logic + "; return { createScroller, scrollerReset, scrollerSetBaseWpm, scrollerNoteVoice, scrollerSpeaking, scrollerCalibrate, scrollerTick, scrollerSetManualPaused, scrollerSetArmed, SCROLL_DEFAULT_WPM };")();

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("ok -", name); }

/* Simula segundos de uso: voz ligada/desligada por trechos,
 * tick de 50 ms como no palco. */
function simulate(scroller, seconds, speaking, total, startNow, arm) {
  if (arm !== false && !scroller.armed) scrollerSetArmed(scroller, true);
  let now = startNow || 100000;
  const steps = Math.round(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    now += 50;
    if (speaking) scrollerNoteVoice(scroller, 0.08, now);
    scrollerTick(scroller, 0.05, now, total);
  }
  return now;
}

check("falando, o texto rola contínuo no ritmo base", () => {
  const s = createScroller(120); /* 2 palavras/s */
  scrollerReset(s, 0, 100000);
  simulate(s, 5, true, 200, 100000);
  /* ~10 palavras em 5 s, menos a rampa de aceleração suave */
  assert.ok(s.pos > 7 && s.pos < 11, "pos=" + s.pos);
  assert.ok(s.factor > 0.95, "fator cheio falando");
});

check("pausa desacelera e para junto; retomada volta a rolar", () => {
  const s = createScroller(120);
  scrollerReset(s, 0, 100000);
  let now = simulate(s, 3, true, 200, 100000);
  const atPause = s.pos;
  now = simulate(s, 3, false, 200, now);
  const stopped = s.pos;
  assert.ok(stopped - atPause < 1.6, "freou suave, sem fugir: " + (stopped - atPause));
  assert.strictEqual(s.factor, 0, "parado na pausa");
  now = simulate(s, 3, false, 200, now);
  assert.strictEqual(s.pos, stopped, "não anda em silêncio");
  simulate(s, 3, true, 200, now);
  assert.ok(s.pos > stopped + 3, "retomou ao voltar a falar");
});

check("diminuir o ritmo (pausas entre frases) rola menos que fala contínua", () => {
  const continuo = createScroller(135);
  scrollerReset(continuo, 0, 100000);
  simulate(continuo, 10, true, 300, 100000);
  const pausado = createScroller(135);
  scrollerReset(pausado, 0, 100000);
  let now = 100000;
  for (let i = 0; i < 5; i++) {
    now = simulate(pausado, 1, true, 300, now);
    now = simulate(pausado, 1, false, 300, now);
  }
  assert.ok(pausado.pos < continuo.pos * 0.75,
    "pausado=" + pausado.pos + " contínuo=" + continuo.pos);
  assert.ok(pausado.pos > 4, "mas continua andando nas falas");
});

check("sem reconhecimento nenhum, a rolagem não trava", () => {
  const s = createScroller(135);
  scrollerReset(s, 0, 100000);
  /* nenhum scrollerCalibrate: só atividade de voz */
  simulate(s, 8, true, 300, 100000);
  assert.ok(s.pos > 12, "rolou pelo ritmo, pos=" + s.pos);
});

check("calibração atrasada acelera para alcançar, sem pular", () => {
  const s = createScroller(120);
  scrollerReset(s, 0, 100000);
  let now = simulate(s, 2, true, 300, 100000);
  const before = s.pos;
  scrollerCalibrate(s, Math.round(before) + 6, now); /* fala está 6 à frente */
  assert.strictEqual(s.pos, before, "calibrar não teleporta o texto");
  now = simulate(s, 1, true, 300, now);
  assert.ok(s.factor > 1.2, "acelerou para corrigir a deriva, fator=" + s.factor);
});

check("calibração diz que rolou à frente: segura a rolagem", () => {
  const s = createScroller(180);
  scrollerReset(s, 20, 100000);
  s.confirmedPos = 20;
  let now = simulate(s, 2, true, 300, 100000);
  scrollerCalibrate(s, 21, now); /* fala mal saiu do lugar */
  now = simulate(s, 1, true, 300, now);
  assert.ok(s.factor < 0.7, "segurou, fator=" + s.factor);
});

check("deriva enorme reposiciona mantendo contexto", () => {
  const s = createScroller(135);
  scrollerReset(s, 0, 100000);
  scrollerSetArmed(s, true);
  scrollerCalibrate(s, 40, 101000);
  assert.strictEqual(s.pos, 34, "volta a enxergar onde a fala está");
  const s2 = createScroller(135);
  scrollerReset(s2, 0, 100000);
  scrollerSetArmed(s2, true);
  s2.pos = 50; /* rolou pelo ritmo sem calibração */
  scrollerCalibrate(s2, 10, 101000);
  assert.strictEqual(s2.pos, 14, "rolou longe demais: retorna perto da fala");
});

check("pausa manual para mesmo falando; retomar volta", () => {
  const s = createScroller(135);
  scrollerReset(s, 0, 100000);
  let now = simulate(s, 2, true, 300, 100000);
  scrollerSetManualPaused(s, true);
  const at = s.pos;
  now = simulate(s, 3, true, 300, now);
  assert.ok(s.pos - at < 1.2, "parou com a pausa manual");
  scrollerSetManualPaused(s, false);
  simulate(s, 2, true, 300, now);
  assert.ok(s.pos > at + 3, "retomou");
});

check("ritmo base ajustável e limitado", () => {
  const s = createScroller(9999);
  assert.strictEqual(s.baseWpm, 220);
  scrollerSetBaseWpm(s, 10);
  assert.strictEqual(s.baseWpm, 80);
  scrollerSetBaseWpm(s, 150);
  assert.strictEqual(s.baseWpm, 150);
  assert.strictEqual(createScroller().baseWpm, SCROLL_DEFAULT_WPM);
  const lento = createScroller(80); scrollerReset(lento, 0, 100000);
  simulate(lento, 6, true, 300, 100000);
  const rapido = createScroller(220); scrollerReset(rapido, 0, 100000);
  simulate(rapido, 6, true, 300, 100000);
  assert.ok(rapido.pos > lento.pos * 1.8, "ritmo base manda na velocidade");
});

check("não passa do fim do roteiro e posição é fracionária suave", () => {
  const s = createScroller(220);
  scrollerReset(s, 0, 100000);
  simulate(s, 30, true, 40, 100000);
  assert.strictEqual(s.pos, 40);
  const s2 = createScroller(135);
  scrollerReset(s2, 0, 100000);
  simulate(s2, 1.3, true, 300, 100000);
  assert.ok(s2.pos % 1 !== 0, "posição contínua, não pula palavra a palavra: " + s2.pos);
});

check("mais linhas visíveis e linha atual perto do topo (v3.0)", () => {
  assert.ok(html.includes("calc(var(--font-size)*8.6)"), "bloco alto: 5-6 linhas");
  assert.ok(html.includes("els.prompter.clientHeight * 0.30"), "linha atual perto do topo");
  assert.ok(html.includes('id="scrollPauseBtn"'), "botão discreto de pausar a rolagem");
  assert.ok(html.includes('id="paceRange"'), "ritmo base ajustável nos Ajustes");
  assert.ok(html.includes("v3.2 — texto parado até você mandar, com Voltar ao início"), "marcador v3.2");
});

check("v3.2: abertura/reset nao rola sozinho, mesmo falando", () => {
  const s = createScroller(135);
  scrollerReset(s, 0, 100000);
  assert.strictEqual(s.armed, false, "reset desarma");
  simulate(s, 5, true, 300, 100000, false);
  assert.strictEqual(s.pos, 0, "voz ouvindo sem comando nao move");
  scrollerCalibrate(s, 40, 106000);
  assert.strictEqual(s.pos, 0, "calibracao desarmada nao teleporta");
});

check("v3.2: Gravar/Rolar arma; voltar ao inicio zera tudo e para", () => {
  const s = createScroller(135);
  scrollerReset(s, 0, 100000);
  scrollerSetArmed(s, true); /* Gravar ou Rolar texto */
  let now = simulate(s, 4, true, 300, 100000);
  scrollerCalibrate(s, Math.round(s.pos) + 2, now);
  assert.ok(s.pos > 5, "armado rola com a voz");
  scrollerReset(s, 0, now); /* Voltar ao inicio */
  assert.strictEqual(s.pos, 0);
  assert.strictEqual(s.confirmedPos, 0);
  assert.strictEqual(s.learnedWps, 0, "ritmo aprendido zerado");
  assert.strictEqual(s.calibrated, false);
  assert.strictEqual(s.armed, false, "espera o proximo comando");
  simulate(s, 3, true, 300, now, false);
  assert.strictEqual(s.pos, 0, "nao dispara depois de voltar");
  scrollerSetArmed(s, true);
  simulate(s, 3, true, 300, now + 3000);
  assert.ok(s.pos > 3, "Rolar texto retoma do inicio");
});

check("v3.2: botao Voltar ao inicio no palco e gravar arma a rolagem", () => {
  assert.ok(html.includes('id="restartStageBtn"'), "botao no palco");
  assert.ok(html.includes("↺ Voltar ao início"), "rotulo claro");
  assert.ok(html.includes("function backToStart()"), "acao unica");
  assert.ok(html.includes("A gravação continua, sem parar"), "gravando confirma sem parar");
  assert.ok(html.includes("scrollerSetArmed(state.scroller, true); /* v3.2: Gravar arma"), "gravar arma");
  assert.ok(html.includes('label = !s.armed ? "Rolar texto"'), "ensaio explicito");
});

console.log("\n" + passed + " testes verdes");
