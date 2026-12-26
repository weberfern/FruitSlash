import type { Point } from '../types';

export function distance(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

/**
 * Teste exato de interseção segmento-círculo.
 * Evita tunneling em cortes rápidos quando o dedo atravessa uma fruta entre dois frames.
 */
export function segmentIntersectsCircle(
  p1: Point,
  p2: Point,
  center: Point,
  radius: number,
): boolean {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    const distSq = (center.x - p1.x) ** 2 + (center.y - p1.y) ** 2;
    return distSq <= radius * radius;
  }

  const tRaw = ((center.x - p1.x) * dx + (center.y - p1.y) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, tRaw));
  const closestX = p1.x + t * dx;
  const closestY = p1.y + t * dy;

  const distSq = (center.x - closestX) ** 2 + (center.y - closestY) ** 2;
  return distSq <= radius * radius;
}
