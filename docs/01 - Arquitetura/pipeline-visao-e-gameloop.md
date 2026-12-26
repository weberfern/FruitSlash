---
tipo: arquitetura
area: visao-e-gameloop
camada: frontend
status: ativo
tokens: baixo
fonte:
  - src/vision/handTracker.ts
  - src/game/engine.ts
  - src/game/geometry.ts
  - src/game/fruits.ts
  - src/audio/soundEngine.ts
  - src/storage/highScore.ts
atualizado: 2026-12-26
tags: [arquitetura, mediapipe, canvas, gameloop, webcam]
---

> [!tldr] TL;DR
> Pipeline cliente-side que desacopla a inferência do MediaPipe Hand Landmarker do `requestAnimationFrame` do Canvas.
> Fluxo único: **Webcam (`scaleX(-1)`) → MediaPipe (Landmark 8 + EMA/Lerp) → Rastro da Lâmina → Colisão segmento-círculo → Renderização Canvas + Áudio**.

# Pipeline de Visão e Game Loop

## Responsabilidade
- **Faz:** capturar o vídeo da webcam espelhado, rastrear o Landmark 8 com suavização, calcular velocidade vetorial e rastro da lâmina, resolver colisão segmento-círculo contra frutas/bombas, gerenciar a máquina de estados e renderizar jogo + partículas + HUD no Canvas 2D.
- **Não faz:** enviar vídeo para servidores, usar backend/banco de dados ou depender de arquivos de áudio externos (MP3/WAV).

## Como funciona (essencial)
1. **Webcam (espelhamento horizontal):** stream obtido via `getUserMedia` em elemento `<video>` oculto (ou mini-preview discreto em `PLAYING`). A coordenada X normalizada é invertida (`1 - x`) e o preview usa `scaleX(-1)`.
2. **MediaPipe Hand Landmarker (`@mediapipe/tasks-vision`):** executa via WASM/GPU apenas quando há um novo frame de vídeo (`currentTime` alterado), atualizando o último **Landmark 8** detectado sem bloquear o loop de renderização.
3. **Suavização e Rastro da Lâmina:** a posição crua passa por filtro EMA/Lerp para eliminar tremores; um buffer curto de pontos recentes forma o *blade trail*. A velocidade vetorial entre pontos consecutivos é comparada ao *swipe threshold* para ativar ou desativar o corte.
4. **Colisão segmento-círculo:** durante o `Game Loop`, cada segmento ativo da lâmina é testado contra a **hitbox circular** das entidades (frutas somam pontos e alimentam combo; bombas tiram vidas ou encerram a partida; frutas virtuais acionam transições em `MENU` e `GAME_OVER`).
5. **Canvas, Partículas e Áudio:** o `requestAnimationFrame` com *delta time* atualiza física de gravidade, partículas de suco, HUD e dispara efeitos sintetizados pela Web Audio API.

## Interface / contrato
**Estados principais (FSM):**
- `IDLE / PERMISSION` → aguarda permissão da webcam e carregamento do modelo Hand Landmarker.
- `MENU` → exibe preview espelhado e fruta virtual "Cortar para Iniciar".
- `PLAYING` → executa spawn/física, pontuação, vidas, combo e mini-preview da câmera.
- `GAME_OVER` → exibe pontuação final, persiste recorde em `localStorage` e exibe fruta virtual "Cortar e Jogar Novamente".

**Dados compartilhados entre Visão e Jogo (em memória):**
- Estado da mão: posição normalizada/projetada suavizada `(x, y)`, flag de detecção, timestamp do último frame.
- Estado da lâmina: histórico de pontos do *trail*, velocidade vetorial atual, flag `isSlicing` (acima do *velocity threshold*).
- Persistência: chave única no `localStorage` para o High Score.

## Dependências e relações
- Visão geral: [[visao-geral]]
- Glossário: [[glossario]]
- Decisões: [[adr-002-mediapipe-web-canvas]]
- Dívidas conhecidas: nenhuma registrada ainda (ver painel em [[_INDICE]]).

## Gotchas
- **FPS da IA ≠ FPS do jogo:** nunca chame `detectForVideo` com o mesmo timestamp ou bloqueie a renderização esperando o modelo; use o último Landmark 8 válido e deixe o EMA/Lerp suavizar o movimento entre inferências.
- **Túnelling em cortes rápidos:** comparar apenas o ponto atual falha quando o dedo atravessa a fruta entre frames — use sempre interseção **segmento-círculo** entre a posição anterior e a atual.
- **Inversão de coordenadas:** esquecer `1 - x` ao espelhar o vídeo com `scaleX(-1)` faz a lâmina andar ao contrário da mão.
- **Permissão e áudio no navegador:** `AudioContext` pode iniciar suspenso até uma interação do usuário; inicialize/retome na transição de permissão/início.
