import { SoundEngine } from '../audio/soundEngine';
import { loadHighScore, saveHighScore } from '../storage/highScore';
import type {
  Entity,
  FloatingText,
  FruitHalf,
  FruitKind,
  GameState,
  JuiceSplash,
  Particle,
  Point,
  TrailPoint,
} from '../types';
import { HandTracker } from '../vision/handTracker';
import {
  drawFruitHalf,
  drawTarget,
  FRUIT_PALETTES,
  NORMAL_FRUITS,
} from './fruits';
import { distance, segmentIntersectsCircle } from './geometry';

const MAX_LIVES = 6;
const TRAIL_MAX_AGE_MS = 190;
const COMBO_WINDOW_MS = 480;
/** Velocidade mínima (px/s) para ativar o corte (swipe threshold). */
const WEBCAM_SWIPE_THRESHOLD = 320;
const POINTER_SWIPE_THRESHOLD = 280;
const VIRTUAL_SWIPE_THRESHOLD = 160;

export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly handTracker: HandTracker;
  private readonly sound: SoundEngine;
  private readonly onStateChange?: (state: GameState) => void;

  private width = window.innerWidth;
  private height = window.innerHeight;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private elapsedSec = 0;

  private state: GameState = 'IDLE_PERMISSION';
  private inputMode: 'webcam' | 'pointer' = 'webcam';

  // Pointer fallback state
  private pointerPos: Point | null = null;
  private pointerDown = false;

  // Blade state
  private cursorPos: Point | null = null;
  private prevCursorPos: Point | null = null;
  private trail: TrailPoint[] = [];
  private isSlicing = false;

  // Game progression
  private score = 0;
  private highScore = loadHighScore();
  private newRecord = false;
  private lives = MAX_LIVES;
  private comboCount = 0;
  private comboTimerMs = 0;
  private spawnTimer = 0;
  private nextEntityId = 1;

  // World collections
  private entities: Entity[] = [];
  private halves: FruitHalf[] = [];
  private particles: Particle[] = [];
  private splashes: JuiceSplash[] = [];
  private floatingTexts: FloatingText[] = [];

  // Juice / feedback
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private flashAlpha = 0;
  private flashColor = '#ffffff';
  private transitionLockUntil = 0;

  constructor(
    canvas: HTMLCanvasElement,
    handTracker: HandTracker,
    sound: SoundEngine,
    onStateChange?: (state: GameState) => void,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Não foi possível inicializar o contexto 2D do Canvas.');
    }
    this.ctx = context;
    this.handTracker = handTracker;
    this.sound = sound;
    this.onStateChange = onStateChange;

    this.resize();
  }

  public getState(): GameState {
    return this.state;
  }

  public setInputMode(mode: 'webcam' | 'pointer'): void {
    this.inputMode = mode;
    this.trail = [];
    this.prevCursorPos = null;
  }

  public setPointerPosition(x: number, y: number, isDown: boolean): void {
    this.pointerPos = { x, y };
    this.pointerDown = isDown;
  }

  public clearPointer(): void {
    this.pointerDown = false;
    this.pointerPos = null;
    if (this.inputMode === 'pointer') {
      this.prevCursorPos = null;
    }
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const tick = (nowMs: number) => {
      const rawDt = (nowMs - this.lastFrameMs) / 1000;
      const dt = Math.min(rawDt, 0.05); // clamp para evitar saltos ao trocar de aba
      this.lastFrameMs = nowMs;

      this.update(nowMs, dt);
      this.render(nowMs);

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Reposiciona frutas virtuais ao redimensionar
    if (this.state === 'MENU') {
      this.spawnMenuFruit();
    } else if (this.state === 'GAME_OVER') {
      this.spawnRetryFruit();
    }
  }

  public enterMenu(): void {
    this.setState('MENU');
    this.entities = [];
    this.halves = [];
    this.splashes = [];
    this.floatingTexts = [];
    this.particles = [];
    this.trail = [];
    this.spawnMenuFruit();
    this.transitionLockUntil = performance.now() + 450;
  }

  public startGame(): void {
    this.sound.playStart();
    this.setState('PLAYING');
    this.score = 0;
    this.newRecord = false;
    this.lives = MAX_LIVES;
    this.comboCount = 0;
    this.comboTimerMs = 0;
    this.spawnTimer = 0.55;
    this.entities = [];
    this.halves = [];
    this.particles = [];
    this.splashes = [];
    this.floatingTexts = [];
    this.trail = [];
    this.transitionLockUntil = performance.now() + 300;
  }

  public triggerGameOver(reason: 'bomb' | 'lives'): void {
    this.setState('GAME_OVER');
    this.highScore = saveHighScore(this.score);
    this.entities = [];
    this.comboCount = 0;
    this.comboTimerMs = 0;
    this.transitionLockUntil = performance.now() + 700;

    if (reason === 'bomb') {
      this.sound.playBomb();
      this.triggerShake(0.45, 16);
      this.flashColor = '#ef4444';
      this.flashAlpha = 0.65;
    } else {
      this.sound.playGameOver();
    }

    this.spawnRetryFruit();
  }

  private setState(next: GameState): void {
    this.state = next;
    this.onStateChange?.(next);
  }

  private spawnMenuFruit(): void {
    const radius = Math.max(46, Math.min(68, Math.min(this.width, this.height) * 0.085));
    this.entities = [
      {
        id: this.nextEntityId++,
        kind: 'start_fruit',
        x: this.width * 0.5,
        y: this.height * 0.62,
        baseY: this.height * 0.62,
        pulsePhase: 0,
        vx: 0,
        vy: 0,
        radius,
        rotation: -0.18,
        vRot: 0.45,
        sliced: false,
        enteredPlay: true,
        isVirtual: true,
        label: 'CORTAR',
      },
    ];
  }

  private spawnRetryFruit(): void {
    const radius = Math.max(46, Math.min(66, Math.min(this.width, this.height) * 0.082));
    this.entities = [
      {
        id: this.nextEntityId++,
        kind: 'retry_fruit',
        x: this.width * 0.5,
        y: this.height * 0.69,
        baseY: this.height * 0.69,
        pulsePhase: 0,
        vx: 0,
        vy: 0,
        radius,
        rotation: 0,
        vRot: -0.35,
        sliced: false,
        enteredPlay: true,
        isVirtual: true,
        label: 'JOGAR',
      },
    ];
  }

  private update(nowMs: number, dt: number): void {
    this.elapsedSec += dt;

    // Atualiza rastreamento de mão sem bloquear o loop (só infere quando há frame novo)
    if (this.inputMode === 'webcam' && this.handTracker.isReady()) {
      this.handTracker.update(nowMs);
    }

    this.updateBlade(nowMs, dt);
    this.updateFeedback(dt);
    this.updateEffects(dt);

    if (this.state === 'MENU' || this.state === 'GAME_OVER') {
      this.updateVirtualTargets(dt);
      this.checkSliceCollisions(nowMs);
      return;
    }

    if (this.state === 'PLAYING') {
      this.updateSpawner(dt);
      this.updateEntities(dt);
      this.updateCombo(nowMs, dt);
      this.checkSliceCollisions(nowMs);
    }
  }

  private updateBlade(nowMs: number, dt: number): void {
    let target: Point | null = null;

    if (this.inputMode === 'webcam') {
      const hand = this.handTracker.state;
      if (hand.detected && hand.normalized) {
        target = this.mapNormalizedToCanvas(hand.normalized);
      }
    } else if (this.pointerDown && this.pointerPos) {
      target = { ...this.pointerPos };
    }

    const baseThreshold =
      this.inputMode === 'webcam' ? WEBCAM_SWIPE_THRESHOLD : POINTER_SWIPE_THRESHOLD;
    const threshold =
      this.state === 'MENU' || this.state === 'GAME_OVER'
        ? VIRTUAL_SWIPE_THRESHOLD
        : baseThreshold;

    if (target) {
      if (this.prevCursorPos) {
        const dist = distance(this.prevCursorPos, target);
        const speed = dt > 0 ? dist / dt : 0;
        const slicingNow = speed >= threshold;

        if (slicingNow && !this.isSlicing) {
          this.sound.playSwoosh(speed / threshold);
        }
        this.isSlicing = slicingNow;

        this.trail.push({
          x: target.x,
          y: target.y,
          time: nowMs,
          speed,
          isSlicing: slicingNow,
        });
      } else {
        this.isSlicing = false;
      }

      this.cursorPos = target;
      this.prevCursorPos = target;
    } else {
      this.cursorPos = null;
      this.prevCursorPos = null;
      this.isSlicing = false;
    }

    // Remove pontos antigos do rastro
    while (this.trail.length > 0 && nowMs - this.trail[0].time > TRAIL_MAX_AGE_MS) {
      this.trail.shift();
    }
  }

  private updateVirtualTargets(dt: number): void {
    for (const entity of this.entities) {
      if (!entity.isVirtual || entity.sliced) continue;
      entity.pulsePhase = (entity.pulsePhase ?? 0) + dt * 2.6;
      entity.y = (entity.baseY ?? entity.y) + Math.sin(entity.pulsePhase) * 8;
      entity.rotation += entity.vRot * dt;
    }
  }

  private updateSpawner(dt: number): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const difficulty = Math.min(1, this.score / 80);
    const waveSize =
      Math.random() < 0.25 + difficulty * 0.45
        ? 2 + Math.floor(Math.random() * (1 + difficulty * 2))
        : 1 + (Math.random() < 0.5 ? 1 : 0);

    for (let i = 0; i < waveSize; i++) {
      this.spawnPlayingEntity(difficulty);
    }

    // Intervalo diminui gradualmente conforme a pontuação sobe
    const minInterval = 0.72;
    const maxInterval = 1.65 - difficulty * 0.6;
    this.spawnTimer = minInterval + Math.random() * Math.max(0.2, maxInterval - minInterval);
  }

  private spawnPlayingEntity(difficulty: number): void {
    const bombChance = Math.min(0.24, 0.1 + difficulty * 0.12);
    const isBomb = this.score >= 3 && Math.random() < bombChance;
    const kind = isBomb
      ? 'bomb'
      : NORMAL_FRUITS[Math.floor(Math.random() * NORMAL_FRUITS.length)];

    const minDim = Math.min(this.width, this.height);
    const baseRadius = Math.max(30, Math.min(48, minDim * 0.056));
    const radius = isBomb ? baseRadius * 0.94 : baseRadius * (0.9 + Math.random() * 0.26);

    const margin = Math.max(60, this.width * 0.12);
    const x = margin + Math.random() * Math.max(100, this.width - margin * 2);
    const y = this.height + radius + 12;

    // Física adaptativa para qualquer altura de tela
    const gravity = Math.max(760, this.height * 1.18);
    const desiredPeak = this.height * (0.2 + Math.random() * 0.24);
    const riseHeight = y - desiredPeak;
    const vy = -Math.sqrt(Math.max(100, 2 * gravity * riseHeight));

    // Direção horizontal tendendo suavemente ao centro
    const towardCenter = (this.width * 0.5 - x) * (0.35 + Math.random() * 0.45);
    const vx = towardCenter + (Math.random() - 0.5) * 90;

    this.entities.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx,
      vy,
      radius,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 4.2,
      sliced: false,
      enteredPlay: false,
      isVirtual: false,
    });
  }

  private updateEntities(dt: number): void {
    const gravity = Math.max(760, this.height * 1.18);

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e.isVirtual) continue;

      e.vy += gravity * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.rotation += e.vRot * dt;

      if (e.y < this.height - e.radius) {
        e.enteredPlay = true;
      }

      if (e.enteredPlay && e.y > this.height + e.radius + 70) {
        this.entities.splice(i, 1);
        if (!e.sliced && e.kind !== 'bomb') {
          this.handleMissedFruit();
          // handleMissedFruit pode disparar GAME_OVER e recriar this.entities com retry_fruit
          if (this.state !== 'PLAYING') {
            return;
          }
        }
      }
    }
  }

  private handleMissedFruit(): void {
    this.lives = Math.max(0, this.lives - 1);
    this.comboCount = 0;
    this.comboTimerMs = 0;
    this.sound.playMiss();
    this.triggerShake(0.18, 6);

    if (this.lives <= 0) {
      this.triggerGameOver('lives');
    }
  }

  private updateCombo(_nowMs: number, dt: number): void {
    if (this.comboTimerMs > 0) {
      this.comboTimerMs -= dt * 1000;
      if (this.comboTimerMs <= 0) {
        this.comboCount = 0;
        this.comboTimerMs = 0;
      }
    }
  }

  private checkSliceCollisions(nowMs: number): void {
    if (nowMs < this.transitionLockUntil) return;
    if (this.trail.length < 2) return;

    // Testa o segmento mais recente e os dois anteriores caso estejam ativos (velocidade >= threshold)
    const startIdx = Math.max(1, this.trail.length - 3);
    for (let i = startIdx; i < this.trail.length; i++) {
      const p1 = this.trail[i - 1];
      const p2 = this.trail[i];
      if (!p2.isSlicing) continue;

      for (const entity of this.entities) {
        if (entity.sliced) continue;
        // Pequena folga de hitbox (+10%) para sensação arcade justa na webcam
        const hitRadius = entity.radius * 1.1;
        if (segmentIntersectsCircle(p1, p2, { x: entity.x, y: entity.y }, hitRadius)) {
          const prevState = this.state;
          this.handleEntitySliced(entity, p2.x - p1.x, p2.y - p1.y);
          // Se houve transição de estado (ex.: start_fruit, retry_fruit ou bomba),
          // não sobrescreva a nova lista de entidades com filter()
          if (this.state !== prevState) {
            return;
          }
        }
      }
    }

    // Remove entidades já cortadas
    this.entities = this.entities.filter((e) => !e.sliced);
  }

  private handleEntitySliced(entity: Entity, dx: number, dy: number): void {
    entity.sliced = true;

    if (entity.kind === 'start_fruit') {
      this.spawnFruitSliceVisuals(entity, dx, dy);
      this.startGame();
      return;
    }

    if (entity.kind === 'retry_fruit') {
      this.spawnFruitSliceVisuals(entity, dx, dy);
      this.startGame();
      return;
    }

    if (entity.kind === 'bomb') {
      this.spawnExplosionParticles(entity.x, entity.y);
      this.triggerGameOver('bomb');
      return;
    }

    // Fruta comum cortada
    this.sound.playSlice();
    this.spawnFruitSliceVisuals(entity, dx, dy);

    this.comboCount += 1;
    this.comboTimerMs = COMBO_WINDOW_MS;

    const multiplier = this.comboCount >= 3 ? this.comboCount : 1;
    const points = this.comboCount >= 3 ? multiplier : 1;
    this.score += points;

    if (this.score > this.highScore) {
      this.highScore = saveHighScore(this.score);
      this.newRecord = true;
    }

    if (this.comboCount >= 3) {
      this.sound.playCombo(this.comboCount);
      this.triggerShake(0.14, 7);
      this.floatingTexts.push({
        text: `COMBO x${this.comboCount}!`,
        subtext: `+${points} pts`,
        x: entity.x,
        y: entity.y - 24,
        vy: -75,
        color: '#fde047',
        scale: Math.min(1.5, 1 + (this.comboCount - 2) * 0.12),
        life: 0,
        maxLife: 0.95,
      });
    } else {
      this.floatingTexts.push({
        text: '+1',
        x: entity.x,
        y: entity.y - 16,
        vy: -55,
        color: '#ffffff',
        scale: 1,
        life: 0,
        maxLife: 0.55,
      });
    }
  }

  private spawnFruitSliceVisuals(entity: Entity, dx: number, dy: number): void {
    const kind = entity.kind as FruitKind | 'start_fruit' | 'retry_fruit';
    const palette = FRUIT_PALETTES[kind];
    const angle = Math.atan2(dy, dx);
    const perpX = -Math.sin(angle);
    const perpY = Math.cos(angle);

    // Duas metades voando em direções opostas
    for (const side of [-1, 1] as const) {
      this.halves.push({
        kind,
        x: entity.x + perpX * side * 6,
        y: entity.y + perpY * side * 6,
        vx: entity.vx + perpX * side * (110 + Math.random() * 60),
        vy: entity.vy - 90 + Math.random() * 40,
        rotation: angle,
        vRot: side * (3 + Math.random() * 2.5),
        radius: entity.radius,
        side,
        alpha: 1,
      });
    }

    // Mancha de suco no fundo
    const drops: Array<{ dx: number; dy: number; r: number }> = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = entity.radius * (0.4 + Math.random() * 0.9);
      drops.push({
        dx: Math.cos(a) * d,
        dy: Math.sin(a) * d,
        r: 4 + Math.random() * 8,
      });
    }
    this.splashes.push({
      x: entity.x,
      y: entity.y,
      color: palette.juice,
      radius: entity.radius * 0.72,
      alpha: 0.32,
      drops,
    });
    if (this.splashes.length > 14) {
      this.splashes.shift();
    }

    // Partículas de suco
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 280;
      const maxLife = 0.4 + Math.random() * 0.35;
      this.particles.push({
        x: entity.x,
        y: entity.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 60,
        size: 3 + Math.random() * 6,
        color: i % 4 === 0 ? '#ffffff' : palette.juice,
        alpha: 1,
        life: 0,
        maxLife,
        gravity: 560,
      });
    }
  }

  private spawnExplosionParticles(x: number, y: number): void {
    const colors = ['#fef08a', '#f97316', '#ef4444', '#52525b'];
    for (let i = 0; i < 42; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 420;
      const maxLife = 0.45 + Math.random() * 0.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 50,
        size: 5 + Math.random() * 10,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife,
        gravity: 400,
      });
    }
  }

  private updateEffects(dt: number): void {
    const gravity = Math.max(760, this.height * 1.18);

    // Metades de frutas
    for (let i = this.halves.length - 1; i >= 0; i--) {
      const h = this.halves[i];
      h.vy += gravity * dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.rotation += h.vRot * dt;
      h.alpha -= dt * 0.65;
      if (h.alpha <= 0 || h.y > this.height + h.radius + 100) {
        this.halves.splice(i, 1);
      }
    }

    // Partículas
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    // Manchas de suco desaparecendo suavemente
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].alpha -= dt * 0.08;
      if (this.splashes[i].alpha <= 0) {
        this.splashes.splice(i, 1);
      }
    }

    // Textos flutuantes
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const t = this.floatingTexts[i];
      t.life += dt;
      t.y += t.vy * dt;
      if (t.life >= t.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private updateFeedback(dt: number): void {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.6);
    }
  }

  private triggerShake(durationSec: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, durationSec);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  // ==================== RENDERIZAÇÃO ====================

  private render(nowMs: number): void {
    const ctx = this.ctx;
    ctx.save();

    // Screen shake
    if (this.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      ctx.translate(sx, sy);
    }

    this.renderBackground(ctx);
    this.renderSplashes(ctx);
    this.renderHalves(ctx);
    this.renderEntities(ctx);
    this.renderParticles(ctx);
    this.renderBladeTrail(ctx, nowMs);
    this.renderCursorReticle(ctx);
    this.renderFloatingTexts(ctx);

    if (this.state === 'MENU') {
      this.renderMenuOverlay(ctx);
    } else if (this.state === 'PLAYING') {
      this.renderHud(ctx);
      this.renderMiniWebcamPreview(ctx);
    } else if (this.state === 'GAME_OVER') {
      this.renderGameOverOverlay(ctx);
    }

    // Flash de impacto (bomba)
    if (this.flashAlpha > 0) {
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private renderBackground(ctx: CanvasRenderingContext2D): void {
    const showFullWebcam =
      this.inputMode === 'webcam' &&
      this.handTracker.isReady() &&
      (this.state === 'MENU' || this.state === 'GAME_OVER');

    if (showFullWebcam) {
      this.drawMirroredVideoCover(ctx, this.handTracker.getVideoElement(), 0, 0, this.width, this.height);
      // Véu escuro elegante para manter alto contraste nas frutas e textos
      ctx.fillStyle = this.state === 'GAME_OVER' ? 'rgba(9, 10, 18, 0.72)' : 'rgba(9, 12, 22, 0.52)';
      ctx.fillRect(0, 0, this.width, this.height);
      return;
    }

    // Fundo dojo escuro estilizado
    const grad = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.42,
      40,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.78,
    );
    grad.addColorStop(0, '#1f2937');
    grad.addColorStop(0.55, '#111827');
    grad.addColorStop(1, '#05070d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Linhas sutis estilo tatame / madeira
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let x = 0; x < this.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
  }

  /**
   * Mapeia coordenadas normalizadas espelhadas [0..1] da webcam para o canvas,
   * respeitando exatamente o recorte "cover" usado ao renderizar o vídeo.
   */
  private mapNormalizedToCanvas(norm: Point): Point {
    const video = this.handTracker.getVideoElement();
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) {
      return { x: norm.x * this.width, y: norm.y * this.height };
    }

    const videoRatio = vw / vh;
    const canvasRatio = this.width / this.height;
    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    if (videoRatio > canvasRatio) {
      sw = vh * canvasRatio;
      sx = (vw - sw) * 0.5;
    } else {
      sh = vw / canvasRatio;
      sy = (vh - sh) * 0.5;
    }

    const px = norm.x * vw;
    const py = norm.y * vh;
    return {
      x: ((px - sx) / sw) * this.width,
      y: ((py - sy) / sh) * this.height,
    };
  }

  private drawMirroredVideoCover(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    const videoRatio = vw / vh;
    const targetRatio = dw / dh;
    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    if (videoRatio > targetRatio) {
      sw = vh * targetRatio;
      sx = (vw - sw) * 0.5;
    } else {
      sh = vw / targetRatio;
      sy = (vh - sh) * 0.5;
    }

    ctx.save();
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1); // espelhamento horizontal natural
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
    ctx.restore();
  }

  private renderSplashes(ctx: CanvasRenderingContext2D): void {
    for (const s of this.splashes) {
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      for (const d of s.drops) {
        ctx.beginPath();
        ctx.arc(s.x + d.dx, s.y + d.dy, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderHalves(ctx: CanvasRenderingContext2D): void {
    for (const h of this.halves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, h.alpha);
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rotation);
      drawFruitHalf(ctx, h.kind, h.radius, h.side);
      ctx.restore();
    }
  }

  private renderEntities(ctx: CanvasRenderingContext2D): void {
    for (const e of this.entities) {
      if (e.sliced) continue;
      ctx.save();
      ctx.translate(e.x, e.y);

      // Halo suave nas frutas virtuais de menu / game over
      if (e.isVirtual) {
        const pulse = 1 + Math.sin(this.elapsedSec * 4) * 0.08;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 1.24 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle =
          e.kind === 'start_fruit'
            ? 'rgba(74, 222, 128, 0.5)'
            : 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      drawTarget(ctx, e.kind, e.radius, e.rotation, this.elapsedSec, e.label);
      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderBladeTrail(ctx: CanvasRenderingContext2D, nowMs: number): void {
    if (this.trail.length < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i < this.trail.length; i++) {
      const p1 = this.trail[i - 1];
      const p2 = this.trail[i];
      if (!p2.isSlicing) continue;

      const age = nowMs - p2.time;
      const lifeRatio = Math.max(0, 1 - age / TRAIL_MAX_AGE_MS);
      const width = Math.max(2, lifeRatio * 14);

      // Brilho externo
      ctx.strokeStyle = `rgba(56, 189, 248, ${lifeRatio * 0.65})`;
      ctx.lineWidth = width * 1.75;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      // Núcleo branco da lâmina
      ctx.strokeStyle = `rgba(255, 255, 255, ${lifeRatio * 0.96})`;
      ctx.lineWidth = width * 0.58;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderCursorReticle(ctx: CanvasRenderingContext2D): void {
    if (!this.cursorPos || this.state === 'IDLE_PERMISSION') return;

    ctx.save();
    ctx.translate(this.cursorPos.x, this.cursorPos.y);

    const r = this.isSlicing ? 11 : 8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = this.isSlicing ? 'rgba(255, 255, 255, 0.95)' : 'rgba(56, 189, 248, 0.72)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.strokeStyle = this.isSlicing
      ? 'rgba(56, 189, 248, 0.95)'
      : 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const t of this.floatingTexts) {
      const progress = t.life / t.maxLife;
      const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(t.x, t.y);
      ctx.scale(t.scale, t.scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '900 28px system-ui, -apple-system, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);

      if (t.subtext) {
        ctx.font = '700 16px system-ui, -apple-system, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeText(t.subtext, 0, 24);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(t.subtext, 0, 24);
      }

      ctx.restore();
    }
  }

  private renderMenuOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';

    ctx.font = '900 clamp(32px, 6vw, 60px) system-ui, -apple-system, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.strokeText('WEBCAM FRUIT SLASH', this.width * 0.5, this.height * 0.24);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('WEBCAM FRUIT SLASH', this.width * 0.5, this.height * 0.24);

    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    const hint =
      this.inputMode === 'webcam'
        ? 'Deslize o dedo indicador rapidamente pela fruta abaixo para iniciar'
        : 'Arraste o mouse ou toque rapidamente pela fruta abaixo para iniciar';
    ctx.fillText(hint, this.width * 0.5, this.height * 0.34);

    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`RECORDE: ${this.highScore}`, this.width * 0.5, this.height * 0.41);

    ctx.restore();
  }

  private renderHud(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Pontuação (canto superior esquerdo)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '900 44px system-ui, -apple-system, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.strokeText(String(this.score), 28, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(this.score), 28, 22);

    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`RECORDE ${this.highScore}`, 30, 72);

    // Vidas (topo central)
    const startX = this.width * 0.5 - (MAX_LIVES - 1) * 20;
    for (let i = 0; i < MAX_LIVES; i++) {
      const alive = i < this.lives;
      const cx = startX + i * 40;
      const cy = 42;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fillStyle = alive ? '#ef4444' : 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.strokeStyle = alive ? '#fecaca' : 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      if (!alive) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy - 5);
        ctx.lineTo(cx + 5, cy + 5);
        ctx.moveTo(cx + 5, cy - 5);
        ctx.lineTo(cx - 5, cy + 5);
        ctx.stroke();
      }
    }

    // Badge de Combo ativo
    if (this.comboCount >= 2) {
      ctx.textAlign = 'center';
      ctx.font = '900 22px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`COMBO x${this.comboCount}`, this.width * 0.5, 76);
    }

    ctx.restore();
  }

  private renderMiniWebcamPreview(ctx: CanvasRenderingContext2D): void {
    if (this.inputMode !== 'webcam' || !this.handTracker.isReady()) return;

    const previewW = Math.max(132, Math.min(188, this.width * 0.16));
    const previewH = previewW * 0.75;
    const x = this.width - previewW - 20;
    const y = this.height - previewH - 20;
    const r = 14;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, previewW, previewH, r);
    ctx.clip();

    this.drawMirroredVideoCover(ctx, this.handTracker.getVideoElement(), x, y, previewW, previewH);

    // Ponto do Landmark 8 dentro do mini-preview
    const hand = this.handTracker.state;
    if (hand.detected && hand.normalized) {
      const px = x + hand.normalized.x * previewW;
      const py = y + hand.normalized.y * previewH;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();

    // Moldura + FPS discreto da IA
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, previewW, previewH, r);
    ctx.strokeStyle = hand.detected ? 'rgba(56, 189, 248, 0.75)' : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const fps = Math.round(hand.inferenceFps);
    if (fps > 0) {
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.textAlign = 'right';
      ctx.fillText(`IA ${fps} fps`, x + previewW - 8, y + previewH - 8);
    }
    ctx.restore();
  }

  private renderGameOverOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';

    ctx.font = '900 clamp(34px, 6vw, 56px) system-ui, -apple-system, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.strokeText('FIM DE JOGO', this.width * 0.5, this.height * 0.24);
    ctx.fillStyle = '#f87171';
    ctx.fillText('FIM DE JOGO', this.width * 0.5, this.height * 0.24);

    ctx.font = '900 54px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(this.score), this.width * 0.5, this.height * 0.36);

    ctx.font = '700 18px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = this.newRecord ? '#4ade80' : '#fde047';
    ctx.fillText(
      this.newRecord ? `NOVO RECORDE: ${this.highScore}!` : `RECORDE: ${this.highScore}`,
      this.width * 0.5,
      this.height * 0.44,
    );

    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.fillText(
      'Corte a fruta abaixo para jogar novamente',
      this.width * 0.5,
      this.height * 0.52,
    );

    ctx.restore();
  }
}
