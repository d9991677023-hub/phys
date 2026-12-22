import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export interface PhotometryParams {
  I: number; // luminous intensity in cd
  r: number; // distance in m
  alpha: number; // incidence angle from normal in degrees
}

export interface PhotometryMetrics {
  I: number; // cd
  r: number; // m
  alpha: number; // deg
  cosAlpha: number;
  E: number; // illuminance in lux (lx)
  spotAreaFactor: number; // r^2 relative spot area
}

export interface DrawPhotometryOptions {
  params: PhotometryParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function formatRu(value: number, digits = 1): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computePhotometryMetrics(
  params: PhotometryParams,
): PhotometryMetrics {
  const I = Number.isFinite(params.I) ? Math.max(10, params.I) : 400;
  const r = Number.isFinite(params.r) ? Math.max(0.5, params.r) : 2.0;
  const alpha = Number.isFinite(params.alpha)
    ? Math.max(0, Math.min(85, params.alpha))
    : 0;
  const cosAlpha = Math.cos((alpha * Math.PI) / 180);
  const E = (I * cosAlpha) / (r * r);
  const spotAreaFactor = r * r;
  return { I, r, alpha, cosAlpha, E, spotAreaFactor };
}

export function drawPhotometryLawScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawPhotometryOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computePhotometryMetrics(params);

  const lampColor = getReadableColor(symbols.I?.color ?? '#fbbf24', theme);
  const eColor = getReadableColor(symbols.E?.color ?? '#22d3ee', theme);
  const rColor = getReadableColor(symbols.r?.color ?? '#34d399', theme);
  const alphaColor = getReadableColor(symbols.alpha?.color ?? '#c084fc', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = lampColor;
  ctx.fillText(`I = ${formatRu(metrics.I, 0)} кд`, 12, 9);

  ctx.textAlign = 'center';
  ctx.fillStyle = rColor;
  ctx.fillText(`r = ${formatRu(metrics.r, 1)} м · α = ${formatRu(metrics.alpha, 0)}°`, width * 0.5, 9);

  ctx.textAlign = 'right';
  ctx.fillStyle = eColor;
  ctx.fillText(`E = ${formatRu(metrics.E, 0)} лк`, width - 12, 9);
  ctx.restore();

  // Geometry: lamp on left, tilted illuminated plate on right at distance scaled by r
  const lampX = 34;
  const cy = Math.floor(height * 0.5);
  const rNorm = Math.max(0, Math.min(1, (metrics.r - 1.0) / 3.0));
  const minDistPx = 88;
  const maxDistPx = Math.max(150, width - 92);
  const plateX = lampX + minDistPx + rNorm * (maxDistPx - minDistPx);

  // Light cone expands linearly in height with r (so area grows as r^2!)
  const coneHalfH = 18 + (plateX - lampX) * 0.22;
  const brightness = Math.max(0.08, Math.min(0.85, metrics.E / 260));

  ctx.save();
  // Translucent light cone
  ctx.fillStyle = `rgba(251, 191, 36, ${(brightness * 0.34).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(lampX, cy);
  ctx.lineTo(plateX, cy - coneHalfH);
  ctx.lineTo(plateX, cy + coneHalfH);
  ctx.closePath();
  ctx.fill();

  // Cone outer rays
  ctx.strokeStyle = lampColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(lampX, cy);
  ctx.lineTo(plateX, cy - coneHalfH);
  ctx.moveTo(lampX, cy);
  ctx.lineTo(plateX, cy + coneHalfH);
  ctx.stroke();

  // Central axis ray (distance r)
  ctx.strokeStyle = rColor;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(lampX, cy);
  ctx.lineTo(plateX, cy);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Tilted illuminated surface plate around (plateX, cy)
  const rad = (metrics.alpha * Math.PI) / 180;
  const plateHalfLen = Math.min(58, coneHalfH + 8);
  const sinA = Math.sin(rad);
  const cosA = Math.cos(rad);
  const pTopX = plateX + sinA * plateHalfLen;
  const pTopY = cy - cosA * plateHalfLen;
  const pBotX = plateX - sinA * plateHalfLen;
  const pBotY = cy + cosA * plateHalfLen;

  ctx.save();
  // Normal vector pointing back-left toward source when alpha=0
  const nLen = 36;
  const nx = -cosA * nLen;
  const ny = -sinA * nLen;
  ctx.strokeStyle = alphaColor;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(plateX, cy);
  ctx.lineTo(plateX + nx, cy + ny);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = alphaColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('n', plateX + nx - 4, cy + ny - 2);

  // Plate base stroke
  ctx.strokeStyle = palette.blockStroke;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pTopX, pTopY);
  ctx.lineTo(pBotX, pBotY);
  ctx.stroke();

  // Illuminated glowing edge facing the lamp
  ctx.strokeStyle = `rgba(251, 191, 36, ${Math.min(1, brightness + 0.12).toFixed(3)})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(pTopX - cosA * 2, pTopY - sinA * 2);
  ctx.lineTo(pBotX - cosA * 2, pBotY - sinA * 2);
  ctx.stroke();
  ctx.restore();

  // Lamp source disc
  ctx.save();
  ctx.fillStyle = `rgba(251, 191, 36, 0.25)`;
  ctx.beginPath();
  ctx.arc(lampX, cy, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lampColor;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(lampX, cy, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Bottom readout: inverse square law spot area
  ctx.save();
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`Площадь пятна ∝ r² = ${formatRu(metrics.spotAreaFactor, 2)}`, 12, height - 8);

  ctx.textAlign = 'right';
  ctx.fillStyle = eColor;
  ctx.fillText(`cos(${formatRu(metrics.alpha, 0)}°) = ${formatRu(metrics.cosAlpha, 2)}`, width - 12, height - 8);
  ctx.restore();
}