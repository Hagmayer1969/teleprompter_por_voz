# Teleprompter por voz

Protótipo web de teleprompter que rola o roteiro conforme você fala, sem precisar ajustar velocidade, e grava o vídeo em dois formatos ao mesmo tempo: horizontal (1280×720) e vertical (720×1280).

**v2.3 — voz no aparelho com gramática do roteiro e câmera vigiada, para andar no seu ritmo sem a imagem apagar.**

Evolução pelo teste real no Poco X5 (25/12/2026): na v2 o reconhecedor era criado sem declarar a taxa de amostragem do aparelho e nenhum parcial chegava (0 palavras); a v2.1 corrigiu a taxa e trouxe o medidor de áudio — o texto passou a andar gravando, mas com **delay grande** e avanço frágil, com parciais dominados por palavras comuns soltas. A v2.2 atacou a latência: **gramática restrita ao roteiro** (janela deslizante de vocabulário das próximas ~90 palavras, recriada conforme a leitura avança), buffer de áudio menor (2048), **ganho adaptativo** só para o reconhecedor (o pico observado era 30%, baixo para o modelo; o áudio gravado não muda) e casamento mais ágil — e a voz **acompanhou o texto gravando**. Mas a **câmera ficou preta** durante a gravação. A v2.3 corrige o preview: `play()` explícito ao preparar e ao gravar (antes era só o `autoplay`, sem ninguém religar), desenho dos dois canvas limitado a 30 fps (antes era todo `requestAnimationFrame` — até 240 `drawImage` de 1080p por segundo numa tela de 120 Hz, disputando CPU com Vosk e dois encoders), fim do `backdrop-filter: blur` sobre o vídeo, **diagnóstico de câmera no palco** (resolução, estado e fps) e aviso em português se a imagem ficar preta ou congelada por mais de ~2 s gravando, com tentativa automática de religar o preview.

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
- Há atraso entre falar e o destaque andar: na v2.1 ele foi grande demais para falar no próprio ritmo; a v2.2 (gramática do roteiro + buffer menor + ganho) foi feita para reduzir, mas o número real só o teste no aparelho confirma. O diagnóstico no palco mostra o atraso aproximado do parcial.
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
