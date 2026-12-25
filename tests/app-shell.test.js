"use strict";
/* Testes da v2.6/v2.7: abre DIRETO no palco (primeiro quadro, sem
 * piscar site), tela limpa sem medidores, painel sobreposto e texto móvel.
 * Rodar: node tests/app-shell.test.js */
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const start = html.indexOf("/* MATCH-LOGIC-START */");
const end = html.indexOf("/* MATCH-LOGIC-END */");
assert(start > -1 && end > start, "marcadores da lógica não encontrados");
const logic = html.slice(start, end);
const { initialAppMode, needsScriptInvite, diagnosticEnabled,
        clampPrompterPosition, dragPrompterPosition,
        isDragGesture, prompterPreset, parsePrompterPosition } =
  new Function(logic + "; return { initialAppMode, needsScriptInvite, diagnosticEnabled," +
    " clampPrompterPosition, dragPrompterPosition," +
    " isDragGesture, prompterPreset, parsePrompterPosition };")();

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("ok -", name); }

/* Abertura direta no palco */
check("com roteiro salvo abre direto no palco", () => {
  assert.strictEqual(initialAppMode("Meu roteiro de hoje"), "palco");
});
check("sem roteiro salvo TAMBÉM abre no palco, com convite discreto", () => {
  assert.strictEqual(initialAppMode(null), "palco");
  assert.strictEqual(initialAppMode(""), "palco");
  assert.strictEqual(needsScriptInvite(null), true);
  assert.strictEqual(needsScriptInvite("   \n  "), true);
  assert.strictEqual(needsScriptInvite("Meu roteiro"), false);
  assert.ok(html.includes('id="scriptInvite"'), "convite para colar o roteiro no palco");
  assert.ok(html.includes('id="scriptInviteBtn"'));
  const boot = html.slice(html.indexOf("v2.7: abre DIRETO no palco"));
  assert.ok(!boot.includes("openPanel()"), "boot não abre painel sozinho");
});
check("palco é o primeiro elemento do documento; painel nasce escondido", () => {
  assert.ok(html.indexOf('id="stage"') < html.indexOf('id="editScreen"'),
    "palco antes do painel: primeiro quadro já é a tela de gravação");
  assert.ok(html.includes('<main class="edit-wrap" id="editScreen" hidden'));
  assert.ok(html.includes("prepare(false);"), "prepara a câmera ao abrir com roteiro salvo");
  assert.ok(!html.includes('<script src="https://cdn.jsdelivr.net/npm/vosk-browser'),
    "biblioteca Vosk não bloqueia o primeiro quadro");
});
check("painel abre por cima e volta ao palco sem desligar a câmera", () => {
  assert.ok(html.includes('id="closePanelBtn"'));
  assert.ok(html.includes("Voltar ao palco"));
  const leave = html.slice(html.indexOf("function leaveStage()"));
  assert.ok(leave.slice(0, 300).includes("openPanel()"));
  assert.ok(!leave.slice(0, 300).includes("t.stop()"),
    "abrir o painel não pode desligar a câmera");
});

/* Texto móvel */
check("posição é limitada para o bloco caber na tela", () => {
  const pos = clampPrompterPosition({ cx: 0, top: 0 }, 600, 200, 1000, 800);
  assert.ok(pos.cx * 1000 - 300 >= 6, "não sai pela esquerda");
  assert.ok(pos.top * 800 >= 6, "não sai por cima");
  const pos2 = clampPrompterPosition({ cx: 1, top: 1 }, 600, 200, 1000, 800);
  assert.ok(pos2.cx * 1000 + 300 <= 994, "não sai pela direita");
  assert.ok(pos2.top * 800 + 200 <= 794, "não sai por baixo");
});
check("arrastar move em frações da tela e respeita os limites", () => {
  const moved = dragPrompterPosition({ cx: 0.5, top: 0.1 }, 100, 80, 600, 200, 1000, 800);
  assert.ok(Math.abs(moved.cx - 0.6) < 1e-9);
  assert.ok(Math.abs(moved.top - 0.2) < 1e-9);
  const far = dragPrompterPosition({ cx: 0.5, top: 0.1 }, 5000, 5000, 600, 200, 1000, 800);
  assert.ok(far.cx < 1 && far.top < 1, "arrasto exagerado fica preso na tela");
});
check("toque curto não é arrasto; passar de 10px é", () => {
  assert.strictEqual(isDragGesture(0, 0), false);
  assert.strictEqual(isDragGesture(6, 8), false);   /* 10px exatos: toque */
  assert.strictEqual(isDragGesture(7, 8), true);    /* ~10,6px: arrasto */
  assert.strictEqual(isDragGesture(-30, 0), true);
});
check("presets: lente, centro e lados estreitos", () => {
  assert.deepStrictEqual(prompterPreset("lente"), { cx: 0.5, top: 0.012, widthPct: 92 });
  assert.strictEqual(prompterPreset("centro").top, 0.30);
  assert.ok(prompterPreset("esquerda").cx < 0.5);
  assert.ok(prompterPreset("direita").cx > 0.5);
  assert.strictEqual(prompterPreset("esquerda").widthPct, 62);
  assert.strictEqual(prompterPreset("qualquer").cx, 0.5);
});
check("posição salva é lida de volta; lixo vira null", () => {
  assert.deepStrictEqual(parsePrompterPosition('{"cx":0.32,"top":0.2}'), { cx: 0.32, top: 0.2 });
  assert.deepStrictEqual(parsePrompterPosition('{"cx":2,"top":-1}'), { cx: 1, top: 0 });
  assert.strictEqual(parsePrompterPosition("não é json"), null);
  assert.strictEqual(parsePrompterPosition(null), null);
  assert.strictEqual(parsePrompterPosition('{"cx":"x"}'), null);
});
check("arrastar salva a posição e toque na palavra reposiciona", () => {
  assert.ok(html.includes('store.set("posicao-texto"'));
  assert.ok(html.includes("savePrompterPosition();"));
  assert.ok(html.includes("setPos(d.wordIndex, true)"));
  assert.ok(html.includes("touch-action:none"), "arrasto não rola a página");
});
check("medidores fora da tela: diagnóstico desligado por padrão", () => {
  assert.strictEqual(diagnosticEnabled(null), false);
  assert.strictEqual(diagnosticEnabled("0"), false);
  assert.strictEqual(diagnosticEnabled("1"), true);
  assert.ok(html.includes('<div class="diag" id="diagRow" hidden>'),
    "linha de medidores nasce escondida");
  assert.ok(!html.includes('id="diagBtn"'), "sem botão Diagnóstico no palco");
  assert.ok(html.includes('id="diagCheck"'), "interruptor fica em Ajustes");
  assert.ok(html.includes("Mostrar diagnóstico"));
  assert.ok(html.includes('store.set("diagnostico"'), "escolha lembrada no aparelho");
});
check("palco limpo: só roteiro, gravar, tempo e botões discretos", () => {
  const stage = html.slice(html.indexOf('id="stage"'), html.indexOf('id="editScreen"'));
  for (const id of ["backBtn", "recordBtn", "settingsBtn", "timer", "voiceDot"])
    assert.ok(stage.includes('id="' + id + '"'), id + " no palco");
  for (const id of ["voiceBtn", "prevWordBtn", "nextWordBtn", "restartBtn",
                    "guideBtn", "stageOpacityRange", "diagCheck"])
    assert.ok(!stage.includes('id="' + id + '"'), id + " fora do palco (vai para Ajustes)");
  assert.ok(!stage.includes("version-tag\">v"), "sem marcador de versão poluindo o palco");
  assert.ok(!stage.includes("arraste para mover o texto</div>"), "alça sem texto");
});
check("marcador v2.8 discreto no painel", () => {
  assert.ok(html.includes("v2.8 — botão de gravar acessível e texto sem delay"));
});
check("v2.8: controles longe do rodapé, com safe-area e botão grande", () => {
  assert.ok(html.includes("--controls-bottom:calc(34px + env(safe-area-inset-bottom,0px))"),
    "margem confortável acima da barra de navegação");
  assert.ok(html.includes("padding:10px 14px var(--controls-bottom)"),
    "controles usam a margem com safe-area");
  assert.ok(html.includes("@media (orientation:landscape)"), "paisagem conferida");
  assert.ok(html.includes("width:84px;height:84px"), "botão de gravar grande p/ o polegar");
  assert.ok(!html.includes("padding:8px 10px calc(10px + var(--bottom-pad))"),
    "controles não ficam mais colados no rodapé");
});

console.log("\n" + passed + " testes verdes");
