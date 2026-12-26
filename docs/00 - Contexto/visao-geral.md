---
tipo: contexto
area: projeto
status: ativo
tokens: baixo
fonte:
  - package.json
  - index.html
  - src/main.ts
  - src/types.ts
atualizado: 2026-12-26
tags: [overview, stack, webcam, fruit-slash]
---

> [!tldr] TL;DR
> **Webcam Fruit Slash** é um jogo arcade 2D estilo *Fruit Ninja* no navegador onde o dedo indicador capturado pela webcam atua como lâmina.
> Stack cliente-side em HTML5 Canvas + TypeScript (Vite) + `@mediapipe/tasks-vision` (WASM/GPU) + Web Audio API + `localStorage`.

# Visão Geral do Projeto

> [!info] Nota de entrada mais lida do cofre. Mantenha-a densa e atual — ela substitui varrer o repositório para entender o projeto.

## O que é
Jogo arcade 2D estilo *Fruit Ninja* executado integralmente no navegador. O jogador movimenta o dedo indicador em frente à webcam para cortar frutas lançadas com física de gravidade, acumular multiplicadores de combo e desviar de bombas — sem backend, banco de dados ou assets pesados de áudio.

## Stack
| Camada | Tecnologia |
|---|---|
| Frontend / Renderização | HTML5 Canvas 2D + TypeScript (Vite) |
| Visão Computacional | `@mediapipe/tasks-vision` (Hand Landmarker via WebAssembly/GPU no cliente) |
| Áudio | Web Audio API (efeitos sonoros sintetizados leves, sem MP3 externos) |
| Persistência | Estado em memória + `localStorage` (recorde / High Score) |
| Banco / Backend | Não aplicável (100% client-side) |

## Pipeline de captura da câmera e controle
1. **Captura:** `getUserMedia` lê o stream da webcam e aplica espelhamento horizontal (`scaleX(-1)`) para que o movimento reflita o usuário naturalmente.
2. **Rastreamento:** O Hand Landmarker extrai os pontos da mão e acompanha o **Landmark 8** (ponta do indicador).
3. **Suavização:** Coordenadas passam por filtro EMA/Lerp para eliminar tremores da câmera.
4. **Lâmina e corte:** A velocidade vetorial do dedo ativa o rastro luminoso (*blade trail*) apenas acima do *velocity threshold*; a colisão é resolvida via segmento-círculo contra frutas e bombas.

Detalhes completos em [[pipeline-visao-e-gameloop]].

## Estados e telas
1. `IDLE / PERMISSION` — Solicita acesso à webcam e carrega o modelo Hand Landmarker.
2. `MENU` — Preview da webcam ao fundo com fruta virtual "Cortar para Iniciar".
3. `PLAYING` — Loop principal com frutas/bombas sob gravidade, rastro da lâmina, partículas de suco, HUD (Pontuação, Vidas, Combo) e mini-preview discreto da câmera no canto.
4. `GAME_OVER` — Pontuação final, recorde salvo no `localStorage` e fruta virtual "Cortar e Jogar Novamente".

## Como rodar (dev)
```bash
npm install
npm run dev      # servidor local de desenvolvimento (Vite em http://localhost:5173)
npm run build    # tsc --noEmit && vite build para dist/
npm run preview  # pré-visualização local do build
```

## Estrutura do código
- `index.html` / `src/style.css` — Viewport fullscreen, overlay de permissão, botão de som e modo mouse/toque.
- `src/main.ts` — Inicialização e ligação entre DOM, `HandTracker`, `SoundEngine` e `GameEngine`.
- `src/types.ts` — Contratos de tipos (`GameState`, `HandState`, `Entity`, `TrailPoint`, partículas).
- `src/vision/handTracker.ts` — Captura da webcam e wrapper do MediaPipe Hand Landmarker (Landmark 8 + espelhamento `1 - x` + EMA/Lerp).
- `src/game/engine.ts` — Loop desacoplado (`requestAnimationFrame`), FSM, física, rastro da lâmina, combos, HUD e mini-preview.
- `src/game/fruits.ts` — Renderização procedural Canvas 2D das frutas, bombas e metades cortadas.
- `src/game/geometry.ts` — Interseção segmento-círculo e distância vetorial.
- `src/audio/soundEngine.ts` — Sintetizador Web Audio API (swoosh, corte, combo, bomba, miss, start, game over).
- `src/storage/highScore.ts` — Leitura/escrita segura do High Score via `localStorage`.

## Decisões e dívidas que moldam o projeto
- Decisões: [[ADR-001-cofre-de-contexto]] · [[adr-002-mediapipe-web-canvas]]
- Arquitetura: [[pipeline-visao-e-gameloop]]
- Dívidas: ver painel dinâmico em [[_INDICE]]
