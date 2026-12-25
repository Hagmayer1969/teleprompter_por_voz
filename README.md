# Teleprompter por voz

**v3.0 — o texto rola e a voz comanda o ritmo.** No teste da v2.9 o Edson relatou que a voz não seguia: o texto travava, parava, só apareciam 3 linhas e ele ficava adivinhando o que vinha depois, sem conseguir ditar o ritmo. A sugestão dele virou o desenho: **caminho inverso**. O texto agora **rola sozinho, de forma contínua e suave**, num ritmo base ajustável em Ajustes (80–220 palavras/min, padrão 135). Quem comanda é a **detecção da voz** (nível do microfone, resposta imediata): falando, rola; diminuindo o ritmo ou pausando, desacelera e para junto; retomando, volta a rolar. O reconhecimento (Vosk) virou só **calibração ocasional de posição**: quando reconhece, corrige a deriva acelerando ou segurando a rolagem e aprende o ritmo real — se atrasar ou falhar, a rolagem continua pelo ritmo, **sem travar** esperando palavra. Aparecem **5–6 linhas**, com a linha atual perto do topo do bloco, para enxergar o que vem depois. Botão discreto no palco (**Pausar texto/Retomar texto**) pausa a rolagem manualmente; toque na palavra e arrastar o bloco continuam valendo. Limite honesto: rolagem por ritmo pode adiantar ou atrasar alguns segundos em fala muito irregular — a calibração e o toque corrigem, e o ritmo base ajustável é o ajuste fino.

**v2.9 — voz pronta antes de gravar (correção de regressão).** No teste com roteiro real, nenhuma palavra foi reconhecida durante a gravação. A depuração mostrou que o pipeline em si reconhece (prova com fala pt-BR sintetizada em `tests/pipeline-vosk-manual.py`), mas a integração tinha furos: a gravação podia começar antes de o reconhecedor terminar de carregar; chamadas simultâneas de inicialização (abertura automática + fechar o painel com roteiro novo) podiam deixar nós de áudio órfãos alimentando o reconhecedor com blocos duplicados; erro de criação do reconhecedor no worker era ignorado; e roteiro curto recriava o reconhecedor a cada movimento do destaque. Correções: inicialização única com geração (só a chamada mais recente monta o caminho de áudio), botão de gravar espera a voz ficar pronta mostrando "Preparando a voz…" (com teto de espera, depois grava mesmo assim), buffer de volta a 2048, áudio rebaixado para 16 kHz antes do reconhecimento (um terço das amostras para o aparelho processar sob carga), erro do worker recria com vocabulário aberto, janela de gramática não recria quando já cobre o fim do roteiro, e o aviso de "nenhuma palavra" virou discreto, sem cobrir o rosto.

Protótipo web de teleprompter que rola o roteiro conforme você fala, sem precisar ajustar velocidade, e grava o vídeo em dois formatos ao mesmo tempo: horizontal (1280×720) e vertical (720×1280).

**v2.8 — botão de gravar acessível e avanço preditivo contra o delay.** Feedback do teste: a tela limpa apareceu, mas a parte de gravar ficou muito para baixo e o texto ainda ficava com delay. Os controles do palco subiram para longe da borda inferior e da barra de navegação do Android (margem acima da safe-area, em retrato e paisagem) e o botão Gravar/Parar ficou maior, para acertar com o polegar sem olhar; Roteiro/Ajustes acompanham sem poluir. Contra o delay, o destaque ganhou **avanço preditivo**: enquanto você fala, ele anda no seu ritmo recente (palavras por segundo das últimas confirmações) entre um reconhecimento e outro, e o parcial corrige a posição quando chega — sem nunca andar para trás e com teto de 3 palavras à frente da última confirmação, para a previsão não fugir se o reconhecedor se perder. Pausa ou silêncio no microfone param a previsão junto. Buffer de áudio menor (1024) para parciais mais frequentes e janela de gramática mais enxuta (60 palavras à frente) para o decoder responder mais rápido. Limite honesto da previsão: numa hesitação ela pode passar 1 palavra — o toque na palavra reposiciona e a confirmação seguinte segura a posição. Diagnóstico continua escondido atrás do interruptor em Ajustes (agora mostrando também ritmo aprendido e quanto o destaque está previsto à frente); nenhum medidor na tela.

**v2.7 — abre direto no palco, tela limpa.** Feedback do teste: ainda abria a "versão site" antes do palco e os medidores poluíam a tela. Agora o palco é o primeiro elemento do documento (primeiro quadro já é a tela de gravação, sem piscar página — a biblioteca de voz carrega sob demanda, sem travar a abertura) e abre direto nele **sempre**, inclusive na primeira visita: sem roteiro salvo, o palco mostra um convite discreto "Colar roteiro" e todo o processo (colar/editar roteiro, ajustes, baixar a voz, instalar) fica em painéis sobre o palco. **Nenhum medidor aparece por padrão** — sem barra de microfone, sem números de reconhecimento, sem estado de câmera, sem contador: na tela ficam o texto com destaque, o botão de gravar com um ponto discreto indicando a voz ouvindo, o tempo de gravação e os botões Roteiro/Ajustes. O diagnóstico continua existindo só atrás do interruptor **"Mostrar diagnóstico"** em Ajustes (desligado por padrão, escolha lembrada), para depuração quando pedida; alertas de erro reais (câmera preta, voz não baixada) seguem aparecendo curtos e claros. Controles secundários (ouvir/pausar voz, palavra anterior/seguinte, reiniciar, guia 9:16, fundo) saíram do palco para o painel de Ajustes.

**v2.6 — tela de aplicativo: abre direto no palco e o texto é móvel.** Feedback do teste real: salvar o link e abrir caía numa "página" de edição, e o texto fixo no topo dava nítida impressão de leitura. Agora o aplicativo abre direto na tela de gravação (câmera em tela cheia, texto sobreposto, câmera preparada automaticamente quando já há roteiro salvo; na primeira visita o painel de edição abre sobre o palco já com o exemplo). Roteiro e ajustes viraram um painel por cima do palco, com "Voltar ao palco" — abrir o painel não desliga câmera nem voz. O **bloco de texto é arrastável com o dedo** para qualquer posição (perto da lente, lados, centro), inclusive durante a gravação, com a posição salva no aparelho; toque curto numa palavra continua reposicionando a leitura (arrasto só depois de 10 px). Presets rápidos (lente/centro/esquerda/direita — os lados estreitam o bloco para encostar de verdade) e largura do bloco ajustável. Diagnóstico recolhido por padrão, atrás do botão "Diagnóstico".

**v2.5 — PWA instalável: ícone na tela inicial, tela cheia e uso offline depois da primeira visita.** Protótipo provado no Poco X5 em 25/12/2026: voz acompanhando o texto durante a gravação, câmera ativa e os dois arquivos com imagem e som.

Evolução pelo teste real no Poco X5 (25/12/2026): na v2.3 a câmera ficou ativa gravando e a voz acompanhou no ritmo, mas **ainda com delay** — e o print provou onde: o parcial já dizia "acompanha" com o destaque ainda em "e", 5 palavras atrás, com parcial de ~5 ms. O atraso era da lógica de avanço conservadora (palavra distintiva sozinha num parcial era barrada pela guarda de salto), não do modelo. A v2.4 faz **casamento confiante**: como a gramática restrita só devolve palavras do roteiro, palavra distintiva sozinha avança até a ocorrência mais próxima, sequência casada avança até a palavra mais adiante sustentada por ela sem teto pequeno por parcial, palavra comum só avança isolada se for a atual (na sequência, avança junto) e `[unk]` de improviso não arrasta. O destaque fica na palavra seguinte à última confirmada — 1 palavra de antecipação visual, e pausa continua parando o texto. Ganho adaptativo recuado para pico ~70%/teto 3x (o alvo anterior levou o pico a 100%, clip), diagnóstico de palco mais discreto e com **destaque × ouvido** quando divergem, para provar onde está qualquer atraso restante. Antes disso: na v2 o reconhecedor era criado sem declarar a taxa de amostragem do aparelho e nenhum parcial chegava (0 palavras); a v2.1 corrigiu a taxa e trouxe o medidor de áudio — o texto passou a andar gravando, mas com **delay grande** e avanço frágil, com parciais dominados por palavras comuns soltas. A v2.2 atacou a latência: **gramática restrita ao roteiro** (janela deslizante de vocabulário das próximas ~90 palavras, recriada conforme a leitura avança), buffer de áudio menor (2048), **ganho adaptativo** só para o reconhecedor (o pico observado era 30%, baixo para o modelo; o áudio gravado não muda) e casamento mais ágil — e a voz **acompanhou o texto gravando**. Mas a **câmera ficou preta** durante a gravação. A v2.3 corrige o preview: `play()` explícito ao preparar e ao gravar (antes era só o `autoplay`, sem ninguém religar), desenho dos dois canvas limitado a 30 fps (antes era todo `requestAnimationFrame` — até 240 `drawImage` de 1080p por segundo numa tela de 120 Hz, disputando CPU com Vosk e dois encoders), fim do `backdrop-filter: blur` sobre o vídeo, **diagnóstico de câmera no palco** (resolução, estado e fps) e aviso em português se a imagem ficar preta ou congelada por mais de ~2 s gravando, com tentativa automática de religar o preview.

## Por que a v2

Teste real no Poco X5 (25/12/2026): no modo "Testar só a voz" o texto andou com o reconhecimento do Chrome; gravando ao mesmo tempo, **0 palavras foram reconhecidas**. Causa: no Chrome Android, o reconhecimento de voz do Google disputa o microfone com a gravação (`getUserMedia`/`MediaRecorder`).

Na v2, durante a gravação quem ouve é o **Vosk** rodando no próprio aparelho (WebAssembly), alimentado pelo **mesmo stream de áudio da gravação** — um único microfone, sem disputa e sem enviar sua voz para servidor. O modo "Testar só a voz" continua usando o reconhecimento do Chrome, como comparação.

## Instalar como aplicativo (PWA)

Mesmo código da página, sem Play Store e sem APK: instala pelo Chrome e vira um aplicativo com ícone na tela inicial, tela cheia e funcionamento offline depois da primeira visita. Atualizações chegam sozinhas — online, a página sempre busca a versão nova; se houver uma nova esperando, aparece o aviso "Nova versão disponível" com botão de recarregar.

1. Abra no **Chrome do Android**: https://hagmayer1969.github.io/teleprompter_por_voz/
2. Toque em **"Instalar aplicativo"** na página. Se o botão não aparecer, toque no menu **⋮** do Chrome e escolha **Instalar aplicativo** (ou **Adicionar à tela inicial**).
3. Abra pelo ícone **Teleprompter** na tela inicial. Na primeira vez, baixe a voz no aparelho (32 MB, no Wi-Fi); depois disso abre e grava **offline** — roteiro, modelo de voz e página ficam guardados no aparelho.
4. Para desinstalar, segure o ícone e desinstale como qualquer aplicativo.

## Como usar

1. Abra pelo ícone (ou no **Chrome do Android**: https://hagmayer1969.github.io/teleprompter_por_voz/). Cai **direto na tela de gravação**, sem passar por página — com roteiro salvo a câmera já vem preparada (a permissão continua sendo sua, no aviso do navegador); na primeira vez, a tela mostra o convite **Colar roteiro**.
2. Na primeira vez, toque em **Colar roteiro**, cole o texto e, no mesmo painel, toque em **"Baixar voz no aparelho"** (modelo em português de 32 MB, de preferência no Wi-Fi). Ele fica guardado no aparelho; nas próximas vezes carrega direto.
3. Cole o roteiro no painel (**Roteiro**/**Ajustes** sobre a tela de gravação), ajuste letra, transparência e largura, e toque em **"Voltar ao palco"**.
4. **Arraste o bloco de texto** para onde não pareça leitura — perto da lente costuma funcionar melhor. A posição fica salva. Ajuste o **ritmo base da rolagem** em Ajustes se estiver rápido ou lento. Fale olhando para a lente e grave: o texto rola contínuo, a sua voz acelera/desacelera/para a rolagem junto, e você enxerga 5–6 linhas com o que vem depois. Se improvisar e o texto se perder, toque na palavra onde você está; o botão **Pausar texto** segura a rolagem.
5. Ao parar, baixe os dois arquivos: horizontal e vertical, com o mesmo áudio.

## Limites honestos do PWA

- **iPhone/Safari:** dá para adicionar à tela inicial, mas o Safari tem restrições históricas de câmera/microfone em página instalada e não tem o reconhecimento do Chrome; o caminho provado é o Chrome do Android.
- **Armazenamento:** o sistema pode limpar os dados do site/aplicativo se o aparelho ficar sem espaço — aí o modelo de voz de 32 MB precisa ser baixado de novo e o roteiro salvo se perde. Guarde o roteiro também em outro lugar.
- **Não é Play Store:** sem loja, sem avaliação pública e sem atualização automática pela loja; em troca, atualização é instantânea e não há revisão nem taxa.
- **Quando um aplicativo nativo faria sentido:** publicar na Play Store, acesso mais profundo à câmera (qualidade/estabilização), gravação com a tela apagada ou em segundo plano, e distribuição para quem não instala pelo navegador. Para uso próprio, o PWA entrega o mesmo resultado com muito menos custo de manutenção.

## Limites honestos

- O modelo pequeno em português é menos preciso que o reconhecimento do Google: pode errar palavras, principalmente nomes próprios e termos incomuns. O casamento tolerante com o roteiro compensa parte disso, e o toque na palavra reposiciona.
- Há um atraso inevitável entre falar a palavra e o reconhecedor confirmá-la (a palavra precisa ser pronunciada para ser reconhecida). Na v2.3 o delay percebido era maior que isso, causado pela lógica de avanço; a v2.4 remove esse atraso artificial. Na v2.8 o avanço preditivo cobre essa latência andando no seu ritmo entre confirmações; o que pode restar é passar 1 palavra numa hesitação, corrigido pelo toque ou pela confirmação seguinte. O diagnóstico (interruptor em Ajustes: parcial em ms + destaque × ouvido + ritmo aprendido) mostra onde qualquer atraso restante está.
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
node tests/scroll-logic.test.js
node tests/match-logic.test.js
node tests/pwa.test.js
node tests/app-shell.test.js
```
