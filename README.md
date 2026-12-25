# Teleprompter por voz

Protótipo web de teleprompter que rola o roteiro conforme você fala, sem precisar ajustar velocidade, e grava o vídeo em dois formatos ao mesmo tempo: horizontal (1280×720) e vertical (720×1280).

**v2.4 — voz no aparelho com gramática do roteiro, câmera vigiada e avanço confiante, para o destaque andar junto com a fala.**

Evolução pelo teste real no Poco X5 (25/12/2026): na v2.3 a câmera ficou ativa gravando e a voz acompanhou no ritmo, mas **ainda com delay** — e o print provou onde: o parcial já dizia "acompanha" com o destaque ainda em "e", 5 palavras atrás, com parcial de ~5 ms. O atraso era da lógica de avanço conservadora (palavra distintiva sozinha num parcial era barrada pela guarda de salto), não do modelo. A v2.4 faz **casamento confiante**: como a gramática restrita só devolve palavras do roteiro, palavra distintiva sozinha avança até a ocorrência mais próxima, sequência casada avança até a palavra mais adiante sustentada por ela sem teto pequeno por parcial, palavra comum só avança isolada se for a atual (na sequência, avança junto) e `[unk]` de improviso não arrasta. O destaque fica na palavra seguinte à última confirmada — 1 palavra de antecipação visual, e pausa continua parando o texto. Ganho adaptativo recuado para pico ~70%/teto 3x (o alvo anterior levou o pico a 100%, clip), diagnóstico de palco mais discreto e com **destaque × ouvido** quando divergem, para provar onde está qualquer atraso restante. Antes disso: na v2 o reconhecedor era criado sem declarar a taxa de amostragem do aparelho e nenhum parcial chegava (0 palavras); a v2.1 corrigiu a taxa e trouxe o medidor de áudio — o texto passou a andar gravando, mas com **delay grande** e avanço frágil, com parciais dominados por palavras comuns soltas. A v2.2 atacou a latência: **gramática restrita ao roteiro** (janela deslizante de vocabulário das próximas ~90 palavras, recriada conforme a leitura avança), buffer de áudio menor (2048), **ganho adaptativo** só para o reconhecedor (o pico observado era 30%, baixo para o modelo; o áudio gravado não muda) e casamento mais ágil — e a voz **acompanhou o texto gravando**. Mas a **câmera ficou preta** durante a gravação. A v2.3 corrige o preview: `play()` explícito ao preparar e ao gravar (antes era só o `autoplay`, sem ninguém religar), desenho dos dois canvas limitado a 30 fps (antes era todo `requestAnimationFrame` — até 240 `drawImage` de 1080p por segundo numa tela de 120 Hz, disputando CPU com Vosk e dois encoders), fim do `backdrop-filter: blur` sobre o vídeo, **diagnóstico de câmera no palco** (resolução, estado e fps) e aviso em português se a imagem ficar preta ou congelada por mais de ~2 s gravando, com tentativa automática de religar o preview.

## Por que a v2

Teste real no Poco X5 (25/12/2026): no modo "Testar só a voz" o texto andou com o reconhecimento do Chrome; gravando ao mesmo tempo, **0 palavras foram reconhecidas**. Causa: no Chrome Android, o reconhecimento de voz do Google disputa o microfone com a gravação (`getUserMedia`/`MediaRecorder`).

Na v2, durante a gravação quem ouve é o **Vosk** rodando no próprio aparelho (WebAssembly), alimentado pelo **mesmo stream de áudio da gravação** — um único microfone, sem disputa e sem enviar sua voz para servidor. O modo "Testar só a voz" continua usando o reconhecimento do Chrome, como comparação.

## Como usar

1. Abra a página no **Chrome do Android**: https://hagmayer1969.github.io/teleprompter_por_voz/
2. Na primeira vez, toque em **"Baixar voz no aparelho"** (modelo em português de 32 MB, de preferência no Wi-Fi). Ele fica guardado no aparelho; nas próximas vezes carrega direto.
3. Cole o roteiro, ajuste o tamanho da letra e a transparência do fundo.
4. Prepare a câmera, fale olhando para a lente e grave. O texto fica sobre a imagem, perto da lente, com a palavra atual destacada. Se improvisar e o texto se perder, toque na palavra onde você está.
5. Ao parar, baixe os dois arquivos: horizontal e vertical, com o mesmo áudio.

## Limites honestos

- O modelo pequeno em português é menos preciso que o reconhecimento do Google: pode errar palavras, principalmente nomes próprios e termos incomuns. O casamento tolerante com o roteiro compensa parte disso, e o toque na palavra reposiciona.
- Há um atraso inevitável entre falar a palavra e o reconhecedor confirmá-la (a palavra precisa ser pronunciada para ser reconhecida). Na v2.3 o delay percebido era maior que isso, causado pela lógica de avanço; a v2.4 remove esse atraso artificial. O que resta é a latência real de reconhecimento, e o diagnóstico no palco (parcial em ms + destaque × ouvido) mostra onde ela está.
- Reconhecer no aparelho consome CPU/bateria junto com a gravação dupla — grave com o celular carregando quando der.

## Privacidade

- O roteiro, os vídeos e a sua voz na gravação ficam **no seu aparelho** — nada é enviado para servidor.
- Só o modo "Testar só a voz" usa o reconhecimento do Chrome, que exige internet e processa a voz no serviço do Google.

## Créditos e licenças

- [Vosk](https://alphacephei.com/vosk/) e modelo `vosk-model-small-pt-0.3`, da Alpha Cephei — Apache License 2.0.
- [vosk-browser](https://github.com/ccoreilly/vosk-browser) (WebAssembly no navegador) — Apache License 2.0, carregado via jsDelivr.
- O arquivo do modelo é baixado de uma cópia pública repacotada em `.tar.gz` (formato que o vosk-browser lê) e conferido por tamanho e SHA-256 antes de usar.

## Testes

```bash
node tests/match-logic.test.js
```
