import { LAST_24H_MS } from '../constants/sortator';

export function formatMonthKey(creationTimeMs) {
  if (!creationTimeMs) return 'Necunoscut';
  const d = new Date(creationTimeMs);
  if (Number.isNaN(d.getTime())) return 'Necunoscut';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function isWithinLast24Hours(creationTimeMs) {
  if (!creationTimeMs) return false;
  return Date.now() - creationTimeMs <= LAST_24H_MS;
}

export function isLikelyScreenshot(asset) {
  const subtypes = asset?.mediaSubtypes;
  if (Array.isArray(subtypes) && subtypes.includes('screenshot')) {
    return true;
  }
  const w = asset?.width || 0;
  const h = asset?.height || 0;
  if (!w || !h) return false;
  const ratio = Math.max(w, h) / Math.min(w, h);
  return ratio >= 1.85 && Math.min(w, h) >= 720;
}

export function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}