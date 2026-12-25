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
const { normalizeWord, advancePosition, isDuplicateFinal, audioLevel, recognizerSampleRate,
        buildGrammar, grammarNeedsRefresh, adaptiveGain, applyGain,
        shouldDrawFrame, frameLuminance, previewHealth,
        createPredictor, predictorReset, predictorNoteVoice,
        predictorNoteConfirmation, predictedDisplayPos,
        resampleToRate, createChunkAccumulator } =
  new Function(logic + "; return { normalizeWord, advancePosition, isDuplicateFinal, audioLevel, recognizerSampleRate, buildGrammar, grammarNeedsRefresh, adaptiveGain, applyGain, shouldDrawFrame, frameLuminance, previewHealth, createPredictor, predictorReset, predictorNoteVoice, predictorNoteConfirmation, predictedDisplayPos, resampleToRate, createChunkAccumulator };")();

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

// v2.1: pipeline de áudio na taxa do aparelho (48000) chega não-silencioso
// ao reconhecedor criado NA MESMA taxa (bug da v2: criado sem taxa).
check("áudio 48kHz chega ao reconhecedor na mesma taxa, sem silêncio", () => {
  const ctxRate = 48000;
  const recRate = recognizerSampleRate(ctxRate);
  assert.strictEqual(recRate, 48000);
  assert.strictEqual(recognizerSampleRate(undefined), 16000);
  assert.strictEqual(recognizerSampleRate(44100), 44100);
  // Fala simulada: senoide 180 Hz com envelope silábico, 2 s a 48 kHz,
  // entregue em blocos de 4096 como o ScriptProcessorNode.
  const total = ctxRate * 2;
  const pcm = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const t = i / ctxRate;
    const env = 0.25 + 0.2 * Math.sin(2 * Math.PI * 4 * t);
    pcm[i] = env * Math.sin(2 * Math.PI * 180 * t);
  }
  const received = [];
  const recognizer = { acceptWaveform(buf) { received.push(buf); } };
  let samples = 0, peak = 0;
  for (let off = 0; off < total; off += 4096) {
    const chunk = pcm.subarray(off, Math.min(off + 4096, total));
    const level = audioLevel(chunk);
    samples += chunk.length;
    peak = Math.max(peak, level.peak);
    assert(level.rms > 0.05, "bloco silencioso no pipeline");
    recognizer.acceptWaveform({ sampleRate: ctxRate, numberOfChannels: 1,
      getChannelData: () => chunk });
  }
  assert.strictEqual(samples, total);
  assert(peak > 0.3, "pico baixo demais: " + peak);
  assert(received.length >= 23);
  assert(received.every(b => b.sampleRate === recRate),
    "taxa do bloco difere da taxa declarada do reconhecedor");
  assert.strictEqual(audioLevel(new Float32Array(4096)).rms, 0);
});


// v2.2: gramática restrita à janela do roteiro
check("gramática tem vocabulário da janela + [unk], com e sem acento", () => {
  const raw = "Este é um roteiro de teste você não pausar".split(" ");
  const norm = raw.map(normalizeWord);
  const g = buildGrammar(raw, norm, 0);
  const vocab = JSON.parse(g.grammar);
  assert(vocab.includes("[unk]"));
  assert(vocab.includes("você") && vocab.includes("voce"));
  assert(vocab.includes("não") && vocab.includes("nao"));
  assert.strictEqual(g.vocabCount, vocab.length - 1);
  assert.strictEqual(g.windowStart, 0);
});

check("janela deslizante cobre 8 atrás e 60 à frente, sem repetir", () => {
  const raw = Array.from({length: 300}, (_, i) => "palavra" + i);
  // números não entram na gramática; usa palavras de letras
  const letters = raw.map((_, i) => "termo" + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + (Math.floor(i/26) % 26)));
  const norm = letters.map(normalizeWord);
  const g = buildGrammar(letters, norm, 100);
  assert.strictEqual(g.windowStart, 92);
  assert.strictEqual(g.windowEnd, 160);
  const vocab = JSON.parse(g.grammar);
  assert.strictEqual(new Set(vocab).size, vocab.length);
  assert.strictEqual(grammarNeedsRefresh(g, 100), false);
  assert.strictEqual(grammarNeedsRefresh(g, 145), true);  // perto do fim da janela
  assert.strictEqual(grammarNeedsRefresh(g, 50), true);   // toque para trás, fora da janela
  assert.strictEqual(grammarNeedsRefresh(null, 0), true);
});

// v2.4: ganho mira pico ~70%, teto 3x (85%/4x clipou em 100% na v2.3)
check("ganho mira pico ~70% sem clipar", () => {
  assert.strictEqual(adaptiveGain(0), 1);
  assert(Math.abs(adaptiveGain(0.3) - 0.70/0.3) < 0.01);
  assert.strictEqual(adaptiveGain(0.1), 3);   // teto
  assert.strictEqual(adaptiveGain(0.95), 1);  // já alto: sem ganho
  const out = applyGain(new Float32Array([0.3, -0.3, 0.9]), adaptiveGain(0.3));
  assert(Math.abs(out[0] - 0.70) < 0.01);
  assert(Math.abs(out[2] - 0.98) < 0.001); // clamp
});

// v2.2: parciais ruidosos/lentos no estilo do print (palavras comuns
// soltas, erro de modelo pequeno) avançam sem voltar nem travar
check("parciais ruidosos com palavras comuns avançam no ritmo", () => {
  let pos = 0;
  const partials = ["e", "este", "este e", "este é um", "roteiro",
    "este é um roteiro de", "teste", "fale", "fale no", "fale no seu ritmo"];
  const seen = [];
  for (const p of partials) { pos = feed(pos, p); seen.push(pos); }
  assert.deepStrictEqual(seen, [...seen].sort((a, b) => a - b));
  assert.strictEqual(pos, 10);
});

// v2.3: desenho dos canvas limitado a 30 fps mesmo em tela de 120 Hz
check("drawFrame desenha no máximo 30x/s a 120 Hz", () => {
  let last = 0, draws = 0;
  for (let t = 0; t < 1000; t += 1000 / 120) {
    if (shouldDrawFrame(last, t, 30)) { draws++; last = t; }
  }
  assert(draws >= 28 && draws <= 31, "desenhos em 1s: " + draws);
  assert.strictEqual(shouldDrawFrame(0, 5000, 30), true); // primeiro quadro
});

// v2.3: luminância distingue quadro preto de quadro com imagem
check("frameLuminance separa preto de imagem", () => {
  const black = new Uint8ClampedArray(48 * 27 * 4); // tudo zero
  const white = new Uint8ClampedArray(48 * 27 * 4).fill(255);
  assert.strictEqual(frameLuminance(black), 0);
  assert(frameLuminance(white) > 250);
  assert.strictEqual(frameLuminance(null), null);
});

// v2.3: saúde do preview — cada causa do preto/congelado tem nome
check("previewHealth nomeia cada causa e aprova o saudável", () => {
  const base = { hasStream: true, trackState: "live", trackMuted: false,
    readyState: 4, videoWidth: 1920, paused: false,
    lastFrameAt: 10000, now: 10500, luminance: 80 };
  assert.deepStrictEqual(previewHealth(base), { ok: true, reason: "ok" });
  assert.strictEqual(previewHealth({ ...base, hasStream: false }).reason, "sem-stream");
  assert.strictEqual(previewHealth({ ...base, trackState: "ended" }).reason, "trilha-encerrada");
  assert.strictEqual(previewHealth({ ...base, trackMuted: true }).reason, "trilha-muda");
  assert.strictEqual(previewHealth({ ...base, readyState: 1 }).reason, "sem-quadros");
  assert.strictEqual(previewHealth({ ...base, paused: true }).reason, "pausado");
  assert.strictEqual(previewHealth({ ...base, now: 13000 }).reason, "congelado");
  assert.strictEqual(previewHealth({ ...base, luminance: 2 }).reason, "preto");
  // ambiente escuro mas com imagem não é "preto"
  assert.strictEqual(previewHealth({ ...base, luminance: 20 }).ok, true);
});

// v2.4: caso do print da v2.3 — roteiro de exemplo, destaque em "e"
// (posição 17), parcial já dizendo "acompanha" (índice 22). A palavra
// distintiva sozinha tem que avançar num passo só, sem esperar sequência.
const sample = ("Este é um roteiro de teste apague e cole o seu fale no seu " +
  "ritmo sem pressa e perceba que o texto acompanha a sua voz se você " +
  "pausar para respirar ele espera").split(" ").map(normalizeWord);
function feedSample(pos, transcript) {
  const recognized = transcript.split(/\s+/).map(normalizeWord).filter(Boolean);
  return advancePosition(sample, pos, recognized);
}
check("print v2.3: 'acompanha' sozinha avança do 'e' num passo", () => {
  assert.strictEqual(sample[17], "e");
  assert.strictEqual(sample[22], "acompanha");
  // destaque vai para a palavra seguinte à confirmada ("a", 23)
  assert.strictEqual(feedSample(17, "acompanha"), 23);
});
check("sequência longa avança até o fim sustentado, sem teto por parcial", () => {
  assert.strictEqual(feedSample(17, "e perceba que o texto acompanha"), 23);
  assert.strictEqual(feedSample(11, "fale no seu ritmo sem pressa e perceba que o texto acompanha a sua voz"), 26);
});
check("palavra comum isolada não arrasta; na sequência avança junto", () => {
  assert.strictEqual(feedSample(17, "que"), 17);        // comum, não é a atual
  assert.strictEqual(feedSample(17, "e"), 18);          // comum, é a atual
  assert.strictEqual(feedSample(17, "que o texto"), 22); // comum dentro da sequência
});
check("improviso [unk] não arrasta e pausa não avança", () => {
  assert.strictEqual(feedSample(17, "[unk] [unk]"), 17);
  assert.strictEqual(feedSample(17, "[unk] perceba [unk]"), 19);
  assert.strictEqual(feedSample(23, ""), 23);
});
check("palavra distintiva repetida vai para a ocorrência mais próxima", () => {
  const rep = "voz no inicio e depois muita coisa no meio voz de novo".split(" ").map(normalizeWord);
  const recognized = ["voz"];
  assert.strictEqual(advancePosition(rep, 3, recognized), 10); // próxima à frente
  assert.strictEqual(advancePosition(rep, 10, recognized), 10); // atrás não volta
  const far = ("inicio " + "palavra ".repeat(14) + "voz").split(" ").map(normalizeWord);
  assert.strictEqual(advancePosition(far, 0, recognized), 0); // longe demais: não salta
});
check("avanço confiante continua monotônico no roteiro inteiro", () => {
  let pos = 0;
  const words = sample;
  for (let i = 0; i < words.length; i++) {
    const next = advancePosition(sample, pos, [words[i]]);
    assert(next >= pos, "posição voltou em " + i);
    pos = Math.max(pos, next);
  }
  assert.strictEqual(pos, sample.length);
});

// v2.8: avanço preditivo — destaque anda no ritmo entre parciais
check("predição: fala contínua avança entre confirmações", () => {
  const pred = createPredictor();
  predictorReset(pred, 0, 0);
  // confirmações a cada 500 ms, 1 palavra por vez = ritmo de 2 pal/s
  predictorNoteConfirmation(pred, 1, 500);
  predictorNoteConfirmation(pred, 2, 1000);
  predictorNoteConfirmation(pred, 3, 1500);
  assert(pred.rate > 1.8 && pred.rate < 2.2, "ritmo aprendido: " + pred.rate);
  // falando (voz no microfone), 500 ms depois da última confirmação
  // o destaque já andou 1 palavra sem esperar o próximo parcial
  predictorNoteVoice(pred, 0.05, 1950);
  assert.strictEqual(predictedDisplayPos(pred, 3, 3, 2000, 92), 4);
  predictorNoteVoice(pred, 0.05, 2450);
  assert.strictEqual(predictedDisplayPos(pred, 3, 4, 2500, 92), 5);
});
check("predição: pausa/silêncio para o destaque junto", () => {
  const pred = createPredictor();
  predictorReset(pred, 0, 0);
  predictorNoteConfirmation(pred, 2, 1000);
  predictorNoteConfirmation(pred, 4, 2000); // 2 pal/s
  // sem voz no microfone: não prevê nada
  assert.strictEqual(predictedDisplayPos(pred, 4, 4, 3000, 92), 4);
  // voz parou há mais que a folga: para onde estava, sem voltar
  predictorNoteVoice(pred, 0.05, 2100);
  assert.strictEqual(predictedDisplayPos(pred, 4, 5, 2600, 92), 5);
});
check("predição: teto de 3 palavras e parcial corrige sem voltar", () => {
  const pred = createPredictor();
  predictorReset(pred, 0, 0);
  predictorNoteConfirmation(pred, 3, 1000);
  predictorNoteConfirmation(pred, 6, 2000); // 3 pal/s
  predictorNoteVoice(pred, 0.06, 3400);
  // 1,5 s falando sem confirmação nova: no máximo confirmado + 3
  assert.strictEqual(predictedDisplayPos(pred, 6, 6, 3500, 92), 9);
  // parcial chega confirmando só até 7 (previsão passou): destaque
  // NÃO volta para 7; espera a confirmação alcançar
  predictorNoteConfirmation(pred, 7, 3600);
  predictorNoteVoice(pred, 0.06, 3650);
  assert.strictEqual(predictedDisplayPos(pred, 7, 9, 3700, 92), 9);
});
check("predição: sem ritmo aprendido não inventa avanço", () => {
  const pred = createPredictor();
  predictorReset(pred, 5, 1000);
  predictorNoteVoice(pred, 0.06, 2900);
  assert.strictEqual(predictedDisplayPos(pred, 5, 5, 3000, 92), 5);
  // pausa longa apaga o ritmo antigo
  predictorNoteConfirmation(pred, 7, 2000);
  predictorNoteConfirmation(pred, 9, 3000);
  assert(pred.rate > 0);
  predictorNoteConfirmation(pred, 10, 9000);
  assert.strictEqual(pred.rate, 0);
});
check("predição: nunca passa do fim do roteiro", () => {
  const pred = createPredictor();
  predictorReset(pred, 88, 0);
  predictorNoteConfirmation(pred, 90, 1000);
  predictorNoteConfirmation(pred, 92, 2000);
  predictorNoteVoice(pred, 0.06, 2900);
  assert.strictEqual(predictedDisplayPos(pred, 92, 92, 3000, 92), 92);
});

check("v2.9: roteiro curto nao recria reconhecedor em loop", () => {
  const words = "aqui é o edson tem gente que ama tanto a igreja".split(" ");
  const norms = words.map(normalizeWord);
  const g = buildGrammar(words, norms, 0);
  assert.strictEqual(g.windowEnd, words.length);
  assert.strictEqual(grammarNeedsRefresh(g, 0, words.length), false);
  assert.strictEqual(grammarNeedsRefresh(g, 5, words.length), false);
});
check("v2.9: rebaixamento 48k->16k preserva duracao e nivel", () => {
  const src = new Float32Array(4800).fill(0.3);
  const out = resampleToRate(src, 48000, 16000);
  assert.strictEqual(out.length, 1600);
  assert.ok(Math.abs(out[0] - 0.3) < 1e-6);
  assert.strictEqual(resampleToRate(src, 16000, 16000), src);
});
check("v2.9: acumulador entrega blocos de envio completos", () => {
  const acc = createChunkAccumulator(1024);
  assert.strictEqual(acc.push(new Float32Array(683)).length, 0);
  const chunks = acc.push(new Float32Array(683));
  assert.strictEqual(chunks.length, 1);
  assert.strictEqual(chunks[0].length, 1024);
  assert.strictEqual(acc.pending(), 342);
});

console.log(`\n${passed} testes passaram`);
