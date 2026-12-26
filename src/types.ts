export type GameState = 'IDLE_PERMISSION' | 'MENU' | 'PLAYING' | 'GAME_OVER';

export type FruitKind =
  | 'watermelon'
  | 'orange'
  | 'apple'
  | 'lemon'
  | 'kiwi'
  | 'strawberry';

export type TargetKind = FruitKind | 'bomb' | 'start_fruit' | 'retry_fruit';

export interface Point {
  x: number;
  y: number;
}

export interface TrailPoint extends Point {
  time: number;
  speed: number;
  isSlicing: boolean;
}

export interface HandState {
  /** Posição normalizada já espelhada e suavizada [0..1] */
  normalized: Point | null;
  /** Posição normalizada bruta já espelhada [0..1] */
  rawNormalized: Point | null;
  /** Timestamp do último frame em que a mão foi detectada */
  lastSeenAt: number;
  /** Indica se a mão está visível atualmente */
  detected: boolean;
  /** FPS estimado da inferência de IA */
  inferenceFps: number;
}

export interface Entity {
  id: number;
  kind: TargetKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  vRot: number;
  sliced: boolean;
  enteredPlay: boolean;
  /** Para frutas virtuais fixas de MENU / GAME_OVER */
  isVirtual: boolean;
  baseY?: number;
  pulsePhase?: number;
  label?: string;
}

export interface FruitHalf {
  kind: FruitKind | 'start_fruit' | 'retry_fruit';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  radius: number;
  side: -1 | 1;
  alpha: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface JuiceSplash {
  x: number;
  y: number;
  color: string;
  radius: number;
  alpha: number;
  drops: Array<{ dx: number; dy: number; r: number }>;
}

export interface FloatingText {
  text: string;
  subtext?: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}
