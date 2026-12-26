const HIGH_SCORE_KEY = 'webcam-fruit-slash:high-score';

export function loadHighScore(): number {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): number {
  const safe = Math.max(0, Math.floor(score));
  const current = loadHighScore();
  if (safe <= current) return current;

  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(safe));
  } catch {
    // Silencia erro caso localStorage esteja bloqueado (ex.: modo restrito)
  }
  return safe;
}
