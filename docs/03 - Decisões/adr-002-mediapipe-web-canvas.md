---
tipo: decisao
area: visao-e-gameloop
status: ativo
tokens: baixo
fonte: []
decisao: aceita
data: 2026-12-26
atualizado: 2026-12-26
tags: [adr, mediapipe, canvas, performance, arquitetura]
---

> [!tldr] TL;DR
> Vamos rodar `@mediapipe/tasks-vision` (Hand Landmarker) diretamente no navegador via WASM/GPU sobre HTML5 Canvas 2D, com o FPS da IA **desacoplado** do FPS de renderização.
> Motivo: zero latência de rede, privacidade total da webcam e 60 FPS fluidos mesmo quando a inferência oscila.

# ADR-002 — MediaPipe Tasks Vision no navegador e desacoplamento do Game Loop

## Contexto
Um jogo arcade estilo *Fruit Ninja* exige resposta visual imediata (60 FPS estáveis para gravidade, partículas e rastro da lâmina) e baixa latência de detecção da mão. Processar vídeo em servidor adicionaria custo, latência de rede e preocupações de privacidade; já acoplar a renderização diretamente ao tempo de inferência travaria o jogo em máquinas mais fracas.

## Decisão
Adotar `@mediapipe/tasks-vision` (Hand Landmarker) executando 100% no cliente (WebAssembly/GPU) combinado com HTML5 Canvas 2D e TypeScript (Vite), mantendo **dois cadenciamentos independentes**:
- **Cadência de visão:** processa apenas frames novos de vídeo e publica a posição suavizada (EMA/Lerp) do Landmark 8 em memória.
- **Cadência de renderização/física:** `requestAnimationFrame` com *delta time* consome o estado mais recente da mão para desenhar o rastro, testar colisão segmento-círculo e atualizar entidades.

 Complementamos a stack com Web Audio API (áudio sintetizado sem arquivos externos) e `localStorage` (High Score), evitando backend e banco de dados.

## Alternativas consideradas
- **Inferência em backend (Python/OpenCV + WebSocket)** — adiciona latência de rede, custo de servidor e trafega vídeo da webcam do usuário desnecessariamente.
- **Acoplar `detectForVideo` e `render` no mesmo tick rígido** — qualquer queda no FPS da IA engasga a física das frutas e a fluidez do rastro da lâmina.
- **Libraries antigas de MediaPipe via CDN legado / TensorFlow.js genérico** — `@mediapipe/tasks-vision` oferece API moderna, aceleração GPU/WASM e menor atrito com TypeScript/Vite.
- **Assets externos de áudio (MP3/WAV)** — aumentam peso do repositório e consumo de banda; Web Audio API sintetiza os efeitos com custo mínimo.

## Consequências
- ✅ Zero backend, menor custo operacional e vídeo nunca sai do navegador do usuário.
- ✅ Fluidez visual preservada mesmo se a detecção da mão rodar a 20–30 FPS em hardware modesto.
- ✅ Build enxuto sem assets pesados de áudio ou banco de dados.
- ⚠️ Carregamento inicial do modelo `.task` e runtime `.wasm` exige tela dedicada (`IDLE / PERMISSION`) e cuidado com cache/CDN ou empacotamento local.
- ⚠️ O desempenho do Hand Landmarker depende da GPU/iluminação do usuário; ruído é mitigado por EMA/Lerp e *swipe threshold*.

## Relacionado
- Afeta: [[pipeline-visao-e-gameloop]] · [[visao-geral]]
- Glossário: [[glossario]]
- Precedente do cofre: [[ADR-001-cofre-de-contexto]]
