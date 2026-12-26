---
tipo: contexto
area: projeto
status: ativo
tokens: baixo
fonte: []
atualizado: 2026-12-26
tags: [glossario, dominio, visao-computacional, game]
---

> [!tldr] TL;DR
> Dicionário dos termos de visão computacional e mecânicas de jogo do **Webcam Fruit Slash**.
> Consulte aqui antes de reexplicar conceitos de rastreamento, suavização, colisão e loop de jogo.

# Glossário

| Termo | Significado | Nota relacionada |
|---|---|---|
| **Hand Landmarks** | Conjunto de 21 pontos-chave 3D normalizados (`x`, `y`, `z`) detectados pelo MediaPipe Hand Landmarker para representar a pose da mão em cada frame. | [[pipeline-visao-e-gameloop]] |
| **Landmark 8 / Ponta do Indicador** | Índice `8` da malha de *Hand Landmarks* (`INDEX_FINGER_TIP`), usado como posição de entrada da lâmina no espaço da tela. | [[pipeline-visao-e-gameloop]] |
| **Espelhamento Horizontal** | Inversão no eixo X (`scaleX(-1)` e `1 - x` nas coordenadas normalizadas) aplicada ao feed da webcam para que movimentos reais e virtuais coincidam como num espelho. | [[pipeline-visao-e-gameloop]] |
| **Smoothing / Suavização** | Interpolação temporal (EMA / Lerp) entre a posição anterior e a atual do Landmark 8 para reduzir ruído e tremor (*jitter*) da câmera sem perder responsividade. | [[pipeline-visao-e-gameloop]] |
| **Velocidade de Corte / Swipe Threshold** | Limite mínimo da velocidade vetorial do dedo entre frames para ativar o estado de corte, desenhar o rastro luminoso (*blade trail*) e permitir fatiar alvos. | [[pipeline-visao-e-gameloop]] |
| **Hitbox Circular** | Área de colisão simplificada definida por centro e raio para cada fruta ou bomba; testada por interseção segmento-círculo contra o rastro da lâmina. | [[pipeline-visao-e-gameloop]] |
| **Game Loop** | Ciclo contínuo baseado em `requestAnimationFrame` com *delta time* que atualiza física, spawns, partículas e renderização no Canvas independentemente do FPS da inferência de IA. | [[pipeline-visao-e-gameloop]] · [[adr-002-mediapipe-web-canvas]] |
| **Combo** | Sequência de cortes válidos de frutas em uma mesma janela de tempo/gesto que aplica multiplicador de pontuação; interrompida ao errar ou atingir uma bomba. | [[visao-geral]] |

> Sempre que surgir um termo novo de domínio em uma nota, registre-o aqui e linke.
