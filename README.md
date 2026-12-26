<p align="center">
  <img src="public/favicon.svg" width="84" height="84" alt="Logo Webcam Fruit Slash" />
</p>

<h1 align="center">Webcam Fruit Slash</h1>

<p align="center">
  Jogo arcade 2D estilo <em>Fruit Ninja</em> no navegador onde o seu <strong>dedo indicador</strong> na frente da webcam atua como lâmina para cortar frutas, acumular combos e desviar de bombas.
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" />
  <img alt="MediaPipe" src="https://img.shields.io/badge/MediaPipe-Tasks%20Vision-00A8E8" />
  <img alt="Canvas 2D" src="https://img.shields.io/badge/HTML5-Canvas%202D-E34F26?logo=html5&logoColor=white" />
  <img alt="Web Audio API" src="https://img.shields.io/badge/Audio-Web%20Audio%20API-22c55e" />
  <a href="https://fruitslash-delta.vercel.app/"><img alt="Demo Online" src="https://img.shields.io/badge/Demo%20Online-Jogar%20Agora-22c55e?style=flat&logo=vercel&logoColor=white" /></a>
</p>

<h3 align="center">
  <a href="https://fruitslash-delta.vercel.app/">🎮 JOGAR AGORA — fruitslash-delta.vercel.app</a>
</h3>

> [!TIP]
> **Teste direto no navegador (sem instalar nada):** acesse **[https://fruitslash-delta.vercel.app/](https://fruitslash-delta.vercel.app/)**, autorize a webcam e corte a melancia **CORTAR** para começar! Também funciona com **Mouse / Toque**.

---

## Demonstração

<p align="center">
  <a href="https://fruitslash-delta.vercel.app/">
    <img src="assets/demo.gif" width="320" alt="GIF de demonstração do Webcam Fruit Slash rodando no celular com rastreamento de mão pela webcam" />
  </a>
</p>

<p align="center">
  <em>Gameplay real no celular usando apenas a câmera frontal e o dedo indicador como lâmina (MediaPipe Hand Landmarker no navegador).</em>
</p>

<details>
  <summary>Ver captura estática no desktop</summary>
  <p align="center">
    <img src="assets/demo-gameplay.png" width="680" alt="Captura do Webcam Fruit Slash no desktop durante um corte com combo, partículas de suco e HUD" />
  </p>
</details>

---

## Funcionalidades

- **Controle por Webcam (Visão Computacional):**
  - Captura espelhada horizontalmente (`scaleX(-1)` e `1 - x`) com compensação exata do recorte `cover` para alinhamento real entre o dedo e a mira.
  - Rastreamento do **Landmark 8** (ponta do dedo indicador) via `@mediapipe/tasks-vision` (WebAssembly/GPU no cliente, com fallback automático para CPU).
  - Suavização adaptativa (tipo *One-Euro*) para manter firmeza quando parado e resposta rápida durante cortes.
- **Modo alternativo Mouse / Toque:** permite jogar e testar mesmo sem webcam disponível.
- **Física e Mecânica Arcade:**
  - Colisão **segmento-círculo** para evitar *tunneling* em cortes rápidos.
  - Rastro luminoso da lâmina ativado apenas acima do limite mínimo de velocidade (*swipe threshold*).
  - **6 vidas**, dificuldade progressiva, bombas com pavio aceso, partículas de suco e multiplicador de **combo**.
  - Frutas virtuais para iniciar (**CORTAR**) e jogar novamente (**JOGAR**).
- **Áudio Sintetizado Leve:** efeitos de *swoosh*, corte, combo crescente, explosão e fim de jogo gerados via **Web Audio API** (zero arquivos MP3/WAV externos).
- **Persistência Local:** recorde (*High Score*) salvo automaticamente no `localStorage`.

---

## Stack & Arquitetura

| Camada | Tecnologia |
|---|---|
| Renderização / UI | HTML5 Canvas 2D + TypeScript + Vite |
| Visão Computacional | `@mediapipe/tasks-vision` (Hand Landmarker WASM/GPU) |
| Áudio | Web Audio API (sintetizador procedural) |
| Persistência | `localStorage` |

O loop de renderização (`requestAnimationFrame` com *delta time*) roda **desacoplado** da inferência de IA: o `HandTracker` só executa `detectForVideo` quando há um novo frame de vídeo, garantindo fluidez visual mesmo em hardware modesto.

```text
src/
├── main.ts                  # Inicialização e ligação entre DOM, câmera, áudio e jogo
├── types.ts                 # Tipos compartilhados (FSM, entidades, partículas, mão)
├── style.css                # Layout fullscreen, overlay de permissão e tema escuro
├── vision/handTracker.ts    # Webcam + MediaPipe Hand Landmarker (Landmark 8 + smoothing)
├── game/engine.ts           # Game loop, física, rastro da lâmina, combos e HUD
├── game/fruits.ts           # Desenho procedural de frutas, bombas e metades cortadas
├── game/geometry.ts         # Interseção segmento-círculo e distância vetorial
├── audio/soundEngine.ts     # Efeitos sonoros sintetizados via Web Audio API
└── storage/highScore.ts     # Leitura/escrita segura do recorde no localStorage
```

Documentação de arquitetura e decisões do projeto disponível em [`docs/`](docs/00%20-%20Contexto/_INDICE.md).

---

## Como rodar localmente

```bash
# 1. Clone o repositório
git clone https://github.com/weberfern/FruitSlash.git
cd FruitSlash

# 2. Instale as dependências
npm install

# 3. Inicie o servidor de desenvolvimento
npm run dev
```

Abra **`http://localhost:5173`** no navegador (use `localhost` ou HTTPS para que o navegador autorize o acesso à webcam).

### Outros comandos

```bash
npm run build    # Verifica tipos (tsc --noEmit) e gera o build de produção em dist/
npm run preview  # Pré-visualiza o build de produção localmente
```

---

## Como jogar

1. Clique em **Ativar Webcam e Jogar** (ou **Jogar com Mouse / Toque**).
2. Deslize o dedo indicador rapidamente pela melancia **CORTAR** na tela para iniciar.
3. Corte as frutas lançadas para somar pontos e encadear **combos**.
4. Evite cortar as **bombas** (encerram a partida imediatamente) e não deixe frutas caírem sem cortar (você tem **6 vidas**).
5. Ao terminar, corte a fruta **JOGAR** para tentar bater seu recorde!

*(Dica: em ambientes com pouca luz, uma iluminação frontal suave melhora significativamente a detecção da mão pela webcam.)*

---

## Licença

MIT
