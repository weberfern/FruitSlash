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
    const name = err instanceof DOMException ? err.name : '';
    let message: string;

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      message =
        'Permissão da câmera bloqueada. No celular, toque no ícone de cadeado / "AA" na barra de endereço → Permissões → Câmera → Permitir e recarregue a página. Se abriu pelo WhatsApp/Instagram, abra direto no Chrome ou Safari.';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      message = 'Nenhuma câmera foi encontrada neste dispositivo.';
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      message = 'A câmera parece estar em uso por outro app. Feche outros apps e tente novamente.';
    } else {
      const detail =
        err instanceof Error ? err.message : 'erro desconhecido ao acessar a câmera';
      message = `Não foi possível ativar a webcam (${detail}).`;
    }

    showError(`${message} Você também pode jogar no modo Mouse / Toque.`);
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
