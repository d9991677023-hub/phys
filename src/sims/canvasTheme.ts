import type { Theme } from '../engine/theme';

export interface CanvasPalette {
  bg: string;
  surface: string;
  grid: string;
  gridMinor: string;
  axis: string;
  axisText: string;
  text: string;
  textMuted: string;
  border: string;
  blockFill: string;
  blockStroke: string;
  wheelFill: string;
  wheelStroke: string;
  preview: string;
  divider: string;
}

const DARK_PALETTE: CanvasPalette = {
  bg: '#091020',
  surface: 'rgba(30, 41, 59, 0.82)',
  grid: 'rgba(51, 65, 85, 0.45)',
  gridMinor: 'rgba(148, 163, 184, 0.35)',
  axis: '#64748b',
  axisText: '#94a3b8',
  text: '#cbd5e1',
  textMuted: '#94a3b8',
  border: '#475569',
  blockFill: '#1e293b',
  blockStroke: '#e2e8f0',
  wheelFill: '#0f172a',
  wheelStroke: '#94a3b8',
  preview: 'rgba(148, 163, 184, 0.48)',
  divider: 'rgba(51, 65, 85, 0.7)',
};

const LIGHT_PALETTE: CanvasPalette = {
  bg: '#f8fafc',
  surface: 'rgba(226, 232, 240, 0.85)',
  grid: 'rgba(148, 163, 184, 0.38)',
  gridMinor: 'rgba(100, 116, 139, 0.45)',
  axis: '#475569',
  axisText: '#475569',
  text: '#0f172a',
  textMuted: '#475569',
  border: '#94a3b8',
  blockFill: '#e2e8f0',
  blockStroke: '#1e293b',
  wheelFill: '#ffffff',
  wheelStroke: '#475569',
  preview: 'rgba(100, 116, 139, 0.48)',
  divider: 'rgba(148, 163, 184, 0.65)',
};

export function getCanvasPalette(theme: Theme = 'dark'): CanvasPalette {
  return theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
}

function parseHexColor(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0]! + clean[0]!, 16);
    const g = Number.parseInt(clean[1]! + clean[1]!, 16);
    const b = Number.parseInt(clean[2]! + clean[2]!, 16);
    return Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) ? [r, g, b] : null;
  }
  if (clean.length === 6 || clean.length === 8) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) ? [r, g, b] : null;
  }
  return null;
}

/**
 * Делает яркие пастельные цвета из lesson.symbols контрастными на светлом фоне,
 * сохраняя их исходный оттенок. В тёмной теме возвращает цвет без изменений.
 */
export function getReadableColor(color: string, theme: Theme = 'dark'): string {
  if (theme !== 'light') {
    return color;
  }
  const rgb = parseHexColor(color);
  if (!rgb) {
    return color;
  }
  // Perceived luminance 0..1
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  if (lum < 0.42) {
    return color;
  }
  // Blend toward slate-900 (#0f172a) so bright neon/pastel accents stay crisp on #f8fafc
  const target: [number, number, number] = [15, 23, 42];
  const mix = lum > 0.78 ? 0.65 : lum > 0.6 ? 0.42 : 0.28;
  const r = Math.round(rgb[0] * (1 - mix) + target[0] * mix);
  const g = Math.round(rgb[1] * (1 - mix) + target[1] * mix);
  const b = Math.round(rgb[2] * (1 - mix) + target[2] * mix);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
