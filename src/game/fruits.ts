import type { FruitKind, TargetKind } from '../types';

export interface FruitPalette {
  outer: string;
  inner: string;
  juice: string;
  seed?: string;
}

export const FRUIT_PALETTES: Record<FruitKind | 'start_fruit' | 'retry_fruit', FruitPalette> = {
  watermelon: { outer: '#2f8f3d', inner: '#f04352', juice: '#ff3b52', seed: '#1b1b1b' },
  orange: { outer: '#f97316', inner: '#fdba74', juice: '#fb923c' },
  apple: { outer: '#dc2626', inner: '#fef3c7', juice: '#ef4444', seed: '#5c3415' },
  lemon: { outer: '#facc15', inner: '#fef9c3', juice: '#fde047' },
  kiwi: { outer: '#85583a', inner: '#84cc16', juice: '#a3e635', seed: '#1c1917' },
  strawberry: { outer: '#e11d48', inner: '#fda4af', juice: '#fb7185', seed: '#fde68a' },
  start_fruit: { outer: '#16a34a', inner: '#ff4d6d', juice: '#4ade80', seed: '#111827' },
  retry_fruit: { outer: '#0ea5e9', inner: '#bae6fd', juice: '#38bdf8' },
};

export const NORMAL_FRUITS: FruitKind[] = [
  'watermelon',
  'orange',
  'apple',
  'lemon',
  'kiwi',
  'strawberry',
];

export function drawTarget(
  ctx: CanvasRenderingContext2D,
  kind: TargetKind,
  radius: number,
  rotation: number,
  timeSec: number,
  label?: string,
): void {
  ctx.save();
  ctx.rotate(rotation);

  if (kind === 'bomb') {
    drawBomb(ctx, radius, timeSec);
    ctx.restore();
    return;
  }

  // Sombra sutil
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;

  switch (kind) {
    case 'watermelon':
    case 'start_fruit':
      drawWatermelon(ctx, radius);
      break;
    case 'orange':
      drawCitrus(ctx, radius, '#f97316', '#ea580c', '#fed7aa');
      break;
    case 'lemon':
      drawCitrus(ctx, radius, '#facc15', '#eab308', '#fef9c3');
      break;
    case 'apple':
      drawApple(ctx, radius);
      break;
    case 'kiwi':
      drawKiwi(ctx, radius);
      break;
    case 'strawberry':
      drawStrawberry(ctx, radius);
      break;
    case 'retry_fruit':
      drawRetryOrb(ctx, radius, timeSec);
      break;
  }

  ctx.restore();

  if (label) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.max(12, Math.round(radius * 0.34))}px system-ui, -apple-system, sans-serif`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10, 12, 20, 0.9)';
    ctx.strokeText(label, 0, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 0, 2);
    ctx.restore();
  }
}

export function drawFruitHalf(
  ctx: CanvasRenderingContext2D,
  kind: FruitKind | 'start_fruit' | 'retry_fruit',
  radius: number,
  side: -1 | 1,
): void {
  const palette = FRUIT_PALETTES[kind];

  ctx.beginPath();
  if (side < 0) {
    ctx.arc(0, 0, radius, Math.PI * 0.5, Math.PI * 1.5);
  } else {
    ctx.arc(0, 0, radius, -Math.PI * 0.5, Math.PI * 0.5);
  }
  ctx.closePath();

  // Casca
  ctx.fillStyle = palette.outer;
  ctx.fill();

  // Polpa interna
  ctx.beginPath();
  if (side < 0) {
    ctx.arc(0, 0, radius * 0.84, Math.PI * 0.5, Math.PI * 1.5);
  } else {
    ctx.arc(0, 0, radius * 0.84, -Math.PI * 0.5, Math.PI * 0.5);
  }
  ctx.closePath();
  ctx.fillStyle = palette.inner;
  ctx.fill();

  // Sementes rápidas para dar leitura visual de fruta cortada
  if (palette.seed) {
    ctx.fillStyle = palette.seed;
    const xDir = side < 0 ? -1 : 1;
    const offsets = [
      { x: 0.3 * xDir, y: -0.32 },
      { x: 0.45 * xDir, y: 0 },
      { x: 0.3 * xDir, y: 0.32 },
    ];
    for (const o of offsets) {
      ctx.beginPath();
      ctx.ellipse(o.x * radius, o.y * radius, radius * 0.06, radius * 0.09, 0.2 * xDir, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWatermelon(ctx: CanvasRenderingContext2D, r: number): void {
  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#4ade80');
  grad.addColorStop(0.7, '#16a34a');
  grad.addColorStop(1, '#14532d');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Listras características
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(13, 60, 30, 0.65)';
  ctx.lineWidth = r * 0.14;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(i * r * 0.42, 0, r * 0.28, r * 1.15, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  drawHighlight(ctx, r);
}

function drawCitrus(
  ctx: CanvasRenderingContext2D,
  r: number,
  colorA: string,
  colorB: string,
  highlight: string,
): void {
  const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.08, 0, 0, r);
  grad.addColorStop(0, highlight);
  grad.addColorStop(0.35, colorA);
  grad.addColorStop(1, colorB);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Textura pontilhada da casca
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

  // Folhinha verde
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.ellipse(r * 0.18, -r * 0.88, r * 0.26, r * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();

  drawHighlight(ctx, r);
}

function drawApple(ctx: CanvasRenderingContext2D, r: number): void {
  const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#f87171');
  grad.addColorStop(0.55, '#dc2626');
  grad.addColorStop(1, '#7f1d1d');

  ctx.beginPath();
  ctx.arc(-r * 0.16, r * 0.04, r * 0.84, 0, Math.PI * 2);
  ctx.arc(r * 0.16, r * 0.04, r * 0.84, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Cabo e folha
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#713f12';
  ctx.lineWidth = r * 0.11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.72);
  ctx.quadraticCurveTo(r * 0.06, -r * 1.05, r * 0.16, -r * 1.12);
  ctx.stroke();

  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.ellipse(r * 0.28, -r * 0.86, r * 0.28, r * 0.13, -0.45, 0, Math.PI * 2);
  ctx.fill();

  drawHighlight(ctx, r * 0.85);
}

function drawKiwi(ctx: CanvasRenderingContext2D, r: number): void {
  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#a67c52');
  grad.addColorStop(0.7, '#7c5333');
  grad.addColorStop(1, '#4a2e1b');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Anel verde sutil
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(163, 230, 53, 0.35)';
  ctx.lineWidth = r * 0.08;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
  ctx.stroke();

  drawHighlight(ctx, r);
}

function drawStrawberry(ctx: CanvasRenderingContext2D, r: number): void {
  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.08, 0, 0, r * 1.1);
  grad.addColorStop(0, '#fb7185');
  grad.addColorStop(0.6, '#e11d48');
  grad.addColorStop(1, '#881337');

  ctx.beginPath();
  ctx.moveTo(0, r * 1.05);
  ctx.bezierCurveTo(-r * 1.1, r * 0.35, -r * 0.95, -r * 0.92, 0, -r * 0.78);
  ctx.bezierCurveTo(r * 0.95, -r * 0.92, r * 1.1, r * 0.35, 0, r * 1.05);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Sementinhas
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#fde68a';
  const seeds = [
    [-0.35, -0.15],
    [0.35, -0.15],
    [0, 0.05],
    [-0.22, 0.38],
    [0.22, 0.38],
    [0, 0.65],
  ];
  for (const [sx, sy] of seeds) {
    ctx.beginPath();
    ctx.ellipse(sx * r, sy * r, r * 0.045, r * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Coroa de folhas
  ctx.fillStyle = '#22c55e';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(i * r * 0.2, -r * 0.76, r * 0.16, r * 0.24, i * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRetryOrb(ctx: CanvasRenderingContext2D, r: number, timeSec: number): void {
  const pulse = 1 + Math.sin(timeSec * 4) * 0.04;
  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * pulse);
  grad.addColorStop(0, '#7dd3fc');
  grad.addColorStop(0.6, '#0284c7');
  grad.addColorStop(1, '#0c4a6e');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = r * 0.08;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();

  drawHighlight(ctx, r);
}

function drawBomb(ctx: CanvasRenderingContext2D, r: number, timeSec: number): void {
  // Aura de perigo pulsante
  const glow = 0.25 + Math.sin(timeSec * 9) * 0.12;
  ctx.shadowColor = `rgba(239, 68, 68, ${glow + 0.35})`;
  ctx.shadowBlur = 20;

  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#52525b');
  grad.addColorStop(0.55, '#18181b');
  grad.addColorStop(1, '#09090b');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowColor = 'transparent';

  // Anel vermelho discreto para leitura rápida no meio do combo
  ctx.strokeStyle = `rgba(239, 68, 68, ${glow + 0.35})`;
  ctx.lineWidth = Math.max(2.5, r * 0.09);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  ctx.stroke();

  // Símbolo de X/alerta
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = Math.max(3, r * 0.11);
  ctx.lineCap = 'round';
  const s = r * 0.34;
  ctx.beginPath();
  ctx.moveTo(-s, -s);
  ctx.lineTo(s, s);
  ctx.moveTo(s, -s);
  ctx.lineTo(-s, s);
  ctx.stroke();

  // Tampa e pavio
  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(-r * 0.22, -r * 1.08, r * 0.44, r * 0.24);

  ctx.strokeStyle = '#d6d3d1';
  ctx.lineWidth = Math.max(2.5, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.08);
  ctx.quadraticCurveTo(r * 0.22, -r * 1.38, r * 0.42, -r * 1.24);
  ctx.stroke();

  // Faísca animada na ponta do pavio
  const sparkX = r * 0.42;
  const sparkY = -r * 1.24;
  const sparkR = r * (0.18 + Math.sin(timeSec * 24) * 0.06);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(sparkX, sparkY, sparkR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sparkX, sparkY, sparkR * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

function drawHighlight(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.24, r * 0.13, -0.6, 0, Math.PI * 2);
  ctx.fill();
}
