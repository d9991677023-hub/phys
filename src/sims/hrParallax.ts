import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export interface HrParallaxParams {
  D: number; // distance in parsecs (1..20 pc)
  T_star?: number; // optional star temperature in K (3000..30000)
}

export interface ParallaxMetrics {
  D: number; // pc
  pArcsec: number; // arcseconds (1 / D)
  lightYears: number; // 3.26 * D
  T_star: number;
  spectralClass: 'O' | 'B' | 'A' | 'F' | 'G' | 'K' | 'M';
}

export interface DrawHrParallaxOptions {
  params: HrParallaxParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const SPECTRAL_CLASSES: ReadonlyArray<{
  cls: ParallaxMetrics['spectralClass'];
  color: string;
  minT: number;
}> = [
  { cls: 'O', color: '#60a5fa', minT: 25000 },
  { cls: 'B', color: '#93c5fd', minT: 11000 },
  { cls: 'A', color: '#e2e8f0', minT: 7500 },
  { cls: 'F', color: '#fef08a', minT: 6000 },
  { cls: 'G', color: '#fbbf24', minT: 5200 },
  { cls: 'K', color: '#fb923c', minT: 3700 },
  { cls: 'M', color: '#fb7185', minT: 0 },
];

function formatRu(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', ',');
}

export function classifySpectralClass(
  tempK: number,
): ParallaxMetrics['spectralClass'] {
  for (const item of SPECTRAL_CLASSES) {
    if (tempK >= item.minT) return item.cls;
  }
  return 'M';
}

export function computeParallaxMetrics(params: HrParallaxParams): ParallaxMetrics {
  const D = Number.isFinite(params.D) ? Math.max(0.5, params.D) : 4;
  const pArcsec = 1 / D;
  const lightYears = 3.26 * D;
  const T_star = Number.isFinite(params.T_star)
    ? Math.max(2800, Math.min(32000, params.T_star!))
    : 5800;
  return {
    D,
    pArcsec,
    lightYears,
    T_star,
    spectralClass: classifySpectralClass(T_star),
  };
}

export function drawHrParallaxScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawHrParallaxOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeParallaxMetrics(params);

  const sunColor = getReadableColor(symbols.Sun?.color ?? '#fbbf24', theme);
  const earthColor = getReadableColor(symbols.Earth?.color ?? '#38bdf8', theme);
  const starColor = getReadableColor(symbols.D?.color ?? '#c084fc', theme);
  const pColor = getReadableColor(symbols.p?.color ?? '#22d3ee', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = starColor;
  ctx.fillText(`D = ${formatRu(metrics.D, 1)} пк (${formatRu(metrics.lightYears, 1)} св. л.)`, 10, 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = pColor;
  ctx.fillText(`p = ${formatRu(metrics.pArcsec, 2)}″`, width - 10, 8);
  ctx.restore();

  // --- TOP PANEL: ANNUAL PARALLAX ---
  const topH = Math.floor(height * 0.5);
  const midY = 26 + (topH - 26) / 2;
  const sunX = 48;
  const orbitRy = 30;
  const bgX = width - 28;

  // Star position scaled with D (1..20 pc)
  const dNorm = Math.max(0, Math.min(1, (metrics.D - 1) / 19));
  const starX = sunX + 56 + dNorm * Math.max(80, bgX - sunX - 115);

  ctx.save();
  // Background distant stars strip
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bgX, 30);
  ctx.lineTo(bgX, topH - 6);
  ctx.stroke();

  // Distant star dots
  ctx.fillStyle = palette.textMuted;
  for (let i = 0; i < 6; i += 1) {
    const sy = 36 + (i / 5) * (topH - 46);
    ctx.beginPath();
    ctx.arc(bgX + 8, sy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Earth orbit stylized (two opposite positions 6 months apart)
  ctx.strokeStyle = palette.gridMinor;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(sunX, midY - orbitRy);
  ctx.lineTo(sunX, midY + orbitRy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Sight lines from Jan (top) and Jul (bottom) through star to background
  const drawSight = (ey: number) => {
    const slope = (midY - ey) / Math.max(10, starX - sunX);
    const endY = Math.max(30, Math.min(topH - 6, midY + slope * (bgX - starX)));
    ctx.strokeStyle = pColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sunX, ey);
    ctx.lineTo(bgX, endY);
    ctx.stroke();
    return endY;
  };
  const endY1 = drawSight(midY - orbitRy);
  const endY2 = drawSight(midY + orbitRy);

  // Highlight apparent shift on background screen
  ctx.strokeStyle = starColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bgX, endY1);
  ctx.lineTo(bgX, endY2);
  ctx.stroke();

  // Sun, Earth positions, nearby star
  ctx.fillStyle = sunColor;
  ctx.beginPath();
  ctx.arc(sunX, midY, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = earthColor;
  ctx.beginPath();
  ctx.arc(sunX, midY - orbitRy, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sunX, midY + orbitRy, 3.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = starColor;
  ctx.beginPath();
  ctx.arc(starX, midY, 5, 0, Math.PI * 2);
  ctx.fill();

  // Tiny orbit annotation
  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('1 а.е.', sunX - 8, midY - orbitRy / 2);

  // Divider line
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, topH + 2);
  ctx.lineTo(width - 10, topH + 2);
  ctx.stroke();
  ctx.restore();

  // --- BOTTOM PANEL: HERTZSPRUNG–RUSSELL DIAGRAM ---
  const hrTop = topH + 18;
  const hrBot = height - 22;
  const hrL = 32;
  const hrR = width - 14;
  const hrW = Math.max(120, hrR - hrL);
  const hrH = Math.max(60, hrBot - hrTop);

  ctx.save();
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('Диаграмма Г–Р (спектр–светимость)', hrL, hrTop - 3);

  // Axes
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(hrL, hrTop);
  ctx.lineTo(hrL, hrBot);
  ctx.lineTo(hrR, hrBot);
  ctx.stroke();

  // Spectral class ticks & labels (O B A F G K M)
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  SPECTRAL_CLASSES.forEach((sc, idx) => {
    const sx = hrL + ((idx + 0.5) / SPECTRAL_CLASSES.length) * hrW;
    ctx.fillStyle = getReadableColor(sc.color, theme);
    ctx.fillText(sc.cls, sx, hrBot + 4);
  });

  // Main Sequence dots diagonal from hot/bright (top-left) to cool/dim (bottom-right)
  SPECTRAL_CLASSES.forEach((sc, idx) => {
    const sx = hrL + ((idx + 0.5) / SPECTRAL_CLASSES.length) * hrW;
    const sy = hrTop + 10 + (idx / (SPECTRAL_CLASSES.length - 1)) * (hrH - 22);
    ctx.fillStyle = getReadableColor(sc.color, theme);
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // Region labels
  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = getReadableColor('#fb7185', theme);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('Гиганты', hrR - 4, hrTop + 6);

  ctx.fillStyle = getReadableColor('#93c5fd', theme);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('Карлики', hrL + 6, hrBot - 6);

  // Sun marker at G2
  const sunHrX = hrL + (4.5 / 7) * hrW;
  const sunHrY = hrTop + 10 + (4 / 6) * (hrH - 22);
  ctx.strokeStyle = sunColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(sunHrX, sunHrY, 5.5, 0, Math.PI * 2);
  ctx.stroke();

  // Active star marker if T_star provided
  const clsIdx = SPECTRAL_CLASSES.findIndex((sc) => sc.cls === metrics.spectralClass);
  const actX = hrL + ((Math.max(0, clsIdx) + 0.5) / 7) * hrW;
  const actY = hrTop + 10 + (Math.max(0, clsIdx) / 6) * (hrH - 22);
  ctx.fillStyle = getReadableColor(SPECTRAL_CLASSES[Math.max(0, clsIdx)]!.color, theme);
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(actX, actY, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}