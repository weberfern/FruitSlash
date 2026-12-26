import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { HandState } from '../types';

const INDEX_FINGER_TIP_LANDMARK = 8;
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

/**
 * Wrapper para webcam + MediaPipe Hand Landmarker desacoplado do Game Loop.
 * - Aplica espelhamento horizontal (1 - x) nas coordenadas normalizadas.
 * - Suaviza o Landmark 8 (ponta do indicador) com EMA / Lerp.
 * - Só executa inferência quando há um novo frame de vídeo.
 */
export class HandTracker {
  private readonly video: HTMLVideoElement;
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private lastInferenceAt = 0;
  private ready = false;

  public state: HandState = {
    normalized: null,
    rawNormalized: null,
    lastSeenAt: 0,
    detected: false,
    inferenceFps: 0,
  };

  constructor(video: HTMLVideoElement) {
    this.video = video;
  }

  public isReady(): boolean {
    return this.ready;
  }

  public getVideoElement(): HTMLVideoElement {
    return this.video;
  }

  public async init(onProgress?: (msg: string) => void): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Seu navegador não suporta acesso à webcam (getUserMedia).');
    }

    onProgress?.('Solicitando acesso à webcam...');
    this.stream = await this.openCameraStream();

    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('webkit-playsinline', '');
    this.video.muted = true;
    this.video.srcObject = this.stream;
    await this.video.play();

    onProgress?.('Carregando modelo Hand Landmarker (WASM/GPU)...');
    const vision = await FilesetResolver.forVisionTasks(WASM_CDN);

    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.38,
        minHandPresenceConfidence: 0.35,
        minTrackingConfidence: 0.35,
      });
    } catch {
      // Fallback para CPU caso o delegate GPU falhe no dispositivo/navegador
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.38,
        minHandPresenceConfidence: 0.35,
        minTrackingConfidence: 0.35,
      });
    }

    this.ready = true;
  }

  /**
   * Deve ser chamado dentro do loop de animação. Só executa `detectForVideo`
   * se houver um frame novo, evitando travar o FPS de renderização.
   */
  public update(nowMs: number): HandState {
    if (!this.ready || !this.landmarker || this.video.readyState < 2) {
      return this.state;
    }

    if (this.video.currentTime === this.lastVideoTime) {
      // Mantém brevemente a última posição durante motion blur de cortes rápidos
      if (this.state.detected && nowMs - this.state.lastSeenAt > 240) {
        this.state.detected = false;
      }
      return this.state;
    }

    this.lastVideoTime = this.video.currentTime;
    const result = this.landmarker.detectForVideo(this.video, nowMs);

    if (this.lastInferenceAt > 0) {
      const delta = nowMs - this.lastInferenceAt;
      if (delta > 0) {
        const instantFps = 1000 / delta;
        this.state.inferenceFps =
          this.state.inferenceFps === 0
            ? instantFps
            : this.state.inferenceFps * 0.8 + instantFps * 0.2;
      }
    }
    this.lastInferenceAt = nowMs;

    const hand = result.landmarks?.[0];
    const tip = hand?.[INDEX_FINGER_TIP_LANDMARK];

    if (tip) {
      // Espelhamento horizontal: 1 - x para movimento natural
      const mirroredX = 1 - tip.x;
      const mirroredY = tip.y;

      this.state.rawNormalized = { x: mirroredX, y: mirroredY };

      if (!this.state.normalized || !this.state.detected) {
        this.state.normalized = { x: mirroredX, y: mirroredY };
      } else {
        // Suavização adaptativa (tipo One-Euro simplificado):
        // estável quando parado (alpha baixo), responsivo em cortes rápidos (alpha alto)
        const moveDist = Math.hypot(
          mirroredX - this.state.normalized.x,
          mirroredY - this.state.normalized.y,
        );
        const alpha = Math.min(0.88, Math.max(0.28, moveDist * 10));
        this.state.normalized = {
          x: this.state.normalized.x + (mirroredX - this.state.normalized.x) * alpha,
          y: this.state.normalized.y + (mirroredY - this.state.normalized.y) * alpha,
        };
      }

      this.state.detected = true;
      this.state.lastSeenAt = nowMs;
    } else if (nowMs - this.state.lastSeenAt > 220) {
      this.state.detected = false;
      this.state.rawNormalized = null;
    }

    return this.state;
  }

  private async openCameraStream(): Promise<MediaStream> {
    const attempts: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      },
      { video: { facingMode: 'user' }, audio: false },
      { video: true, audio: false },
    ];

    let lastError: unknown;
    for (const constraints of attempts) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        lastError = err;
        // Se o usuário negou permissão ou não está em contexto seguro, não adianta tentar de novo
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'NotFoundError') {
          throw err;
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('Não foi possível abrir a câmera deste dispositivo.');
  }

  public dispose(): void {
    this.ready = false;
    this.landmarker?.close();
    this.landmarker = null;
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.video.srcObject = null;
  }
}
