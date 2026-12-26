import './style.css';
import { SoundEngine } from './audio/soundEngine';
import { GameEngine } from './game/engine';
import { HandTracker } from './vision/handTracker';

const videoEl = document.getElementById('webcam') as HTMLVideoElement;
const canvasEl = document.getElementById('game-canvas') as HTMLCanvasElement;
const permissionOverlay = document.getElementById('permission-overlay') as HTMLDivElement;
const enableCamBtn = document.getElementById('enable-cam-btn') as HTMLButtonElement;
const mouseModeBtn = document.getElementById('mouse-mode-btn') as HTMLButtonElement;
const statusArea = document.getElementById('status-area') as HTMLDivElement;
const statusText = document.getElementById('status-text') as HTMLSpanElement;
const errorText = document.getElementById('error-text') as HTMLParagraphElement;
const muteBtn = document.getElementById('mute-btn') as HTMLButtonElement;
const inputBadge = document.getElementById('input-badge') as HTMLDivElement;

const sound = new SoundEngine();
const handTracker = new HandTracker(videoEl);
const engine = new GameEngine(canvasEl, handTracker, sound, (state) => {
  if (state !== 'IDLE_PERMISSION') {
    permissionOverlay.classList.add('hidden');
  }
});

// Inicia o loop de fundo imediatamente para manter a experiência responsiva
engine.startLoop();

function setLoading(loading: boolean, message = ''): void {
  enableCamBtn.disabled = loading;
  mouseModeBtn.disabled = loading;
  if (loading) {
    statusText.textContent = message;
    statusArea.classList.remove('hidden');
    errorText.classList.add('hidden');
  } else {
    statusArea.classList.add('hidden');
  }
}

function showError(message: string): void {
  errorText.textContent = message;
  errorText.classList.remove('hidden');
}

enableCamBtn.addEventListener('click', async () => {
  sound.unlock();
  setLoading(true, 'Iniciando câmera...');

  try {
    await handTracker.init((msg) => {
      statusText.textContent = msg;
    });
    engine.setInputMode('webcam');
    inputBadge.classList.add('hidden');
    setLoading(false);
    engine.enterMenu();
  } catch (err) {
    setLoading(false);
    const detail =
      err instanceof Error ? err.message : 'Permissão negada ou erro ao carregar o modelo.';
    showError(
      `Não foi possível ativar a webcam (${detail}). Você pode tentar novamente ou usar o modo Mouse / Toque.`,
    );
  }
});

mouseModeBtn.addEventListener('click', () => {
  sound.unlock();
  engine.setInputMode('pointer');
  inputBadge.classList.remove('hidden');
  engine.enterMenu();
});

muteBtn.addEventListener('click', () => {
  sound.unlock();
  const muted = sound.toggleMute();
  muteBtn.textContent = muted ? '🔇' : '🔊';
  muteBtn.setAttribute('aria-label', muted ? 'Ativar som' : 'Silenciar som');
});

// Suporte a mouse e toque (fallback e testes rápidos)
canvasEl.addEventListener('pointerdown', (e) => {
  sound.unlock();
  engine.setPointerPosition(e.clientX, e.clientY, true);
});

canvasEl.addEventListener('pointermove', (e) => {
  const isDown = (e.buttons & 1) === 1 || e.pointerType === 'touch';
  engine.setPointerPosition(e.clientX, e.clientY, isDown);
});

window.addEventListener('pointerup', () => {
  engine.clearPointer();
});

canvasEl.addEventListener('pointercancel', () => {
  engine.clearPointer();
});

window.addEventListener('resize', () => {
  engine.resize();
});

window.addEventListener('beforeunload', () => {
  engine.stopLoop();
  handTracker.dispose();
});
