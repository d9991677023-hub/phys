import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export const EARTH_G = 9.81;
export const DROP_HEIGHT_M = 10;

export interface PlanetGravityParams {
  M_rel: number; // planet mass / Earth mass
  R_rel: number; // planet radius / Earth radius
  m?: number; // object mass in kg
}

export interface PlanetGravityMetrics {
  M_rel: number;
  R_rel: number;
  m: number;
  g: number; // m/s^2
  gRatio: number; // g / 9.81
  weightN: number; // m * g
  fallTimeS: number; // sqrt(2 * 10 / g)
}

export interface PlanetGravityState {
  t: number;
  y: number; // height in m (10 -> 0)
  phase: 'idle' | 'running' | 'landed';
}

export interface DrawPlanetGravityOptions {
  params: PlanetGravityParams;
  state: PlanetGravityState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function formatRu(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computePlanetGravityMetrics(
  params: PlanetGravityParams,
): PlanetGravityMetrics {
  const M_rel = Number.isFinite(params.M_rel) ? Math.max(0.01, params.M_rel) : 1;
  const R_rel = Number.isFinite(params.R_rel) ? Math.max(0.2, params.R_rel) : 1;
  const m = Number.isFinite(params.m) ? Math.max(1, params.m!) : 10;
  const g = EARTH_G * (M_rel / (R_rel * R_rel));
  const gRatio = g / EARTH_G;
  const weightN = m * g;
  const fallTimeS = Math.sqrt((2 * DROP_HEIGHT_M) / Math.max(0.05, g));
  return { M_rel, R_rel, m, g, gRatio, weightN, fallTimeS };
}

export function createInitialPlanetGravityState(): PlanetGravityState {
  return { t: 0, y: DROP_HEIGHT_M, phase: 'idle' };
}

export function stepPlanetGravityState(
  state: PlanetGravityState,
  params: PlanetGravityParams,
  rawDt: number,
): PlanetGravityState {
  if (state.phase !== 'running') {
    return state;
  }
  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }
  const metrics = computePlanetGravityMetrics(params);
  const nextT = state.t + dt;
  if (nextT >= metrics.fallTimeS) {
    return { t: metrics.fallTimeS, y: 0, phase: 'landed' };
  }
  return {
    t: nextT,
    y: Math.max(0, DROP_HEIGHT_M - 0.5 * metrics.g * nextT * nextT),
    phase: 'running',
  };
}

export function drawPlanetGravityScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawPlanetGravityOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computePlanetGravityMetrics(params);

  const gColor = getReadableColor(symbols.g?.color ?? '#38bdf8', theme);
  const pColor = getReadableColor(symbols.P?.color ?? '#fbbf24', theme);
  const mColor = getReadableColor(symbols.m?.color ?? '#34d399', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = gColor;
  ctx.fillText(`g = ${formatRu(metrics.g, 2)} м/с²`, 12, 9);

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(`g / g⊕ = ${formatRu(metrics.gRatio, 2)}×`, width * 0.52, 9);

  ctx.textAlign = 'right';
  ctx.fillStyle = pColor;
  ctx.fillText(`P = ${formatRu(metrics.weightN, 1)} Н`, width - 12, 9);
  ctx.restore();

  const splitX = Math.floor(width * 0.5);
  ctx.save();
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(splitX, 32);
  ctx.lineTo(splitX, height - 12);
  ctx.stroke();
  ctx.restore();

  // --- LEFT: 10 m free-fall drop tower ---
  const topY = 44;
  const groundY = height - 30;
  const towerH = Math.max(80, groundY - topY);
  const ballX = Math.floor(splitX * 0.56);
  const yToPx = (yM: number) => groundY - (Math.max(0, Math.min(DROP_HEIGHT_M, yM)) / DROP_HEIGHT_M) * towerH;

  // Height ruler
  const rulerX = 36;
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rulerX, topY);
  ctx.lineTo(rulerX, groundY);
  ctx.stroke();

  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.axisText;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const hM of [0, 5, 10]) {
    const ty = yToPx(hM);
    ctx.beginPath();
    ctx.moveTo(rulerX - 5, ty);
    ctx.lineTo(rulerX, ty);
    ctx.stroke();
    ctx.fillText(`${hM} м`, rulerX - 7, ty);
  }

  // Ground line
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, groundY);
  ctx.lineTo(splitX - 14, groundY);
  ctx.stroke();

  // Falling sphere
  const ballR = 11;
  const ballY = yToPx(state.y) - ballR;
  ctx.fillStyle = mColor;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Drop timer label
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    `t = ${formatRu(state.t, 2)} с (полн. ${formatRu(metrics.fallTimeS, 2)} с)`,
    splitX / 2,
    height - 8,
  );
  ctx.restore();

  // --- RIGHT: Dynamometer / weight scale ---
  const rightCenterX = splitX + (width - splitX) / 2;
  const barW = 28;
  const barTop = 52;
  const barH = Math.max(82, height - 110);
  const maxWeightRef = Math.max(250, metrics.m * EARTH_G * 2.5);
  const fillFrac = Math.min(1, metrics.weightN / maxWeightRef);
  const fillH = fillFrac * barH;

  ctx.save();
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('Вес на динамометре', rightCenterX, barTop - 6);

  ctx.fillStyle = palette.surface;
  ctx.beginPath();
  ctx.rect(rightCenterX - barW / 2, barTop, barW, barH);
  ctx.fill();

  ctx.fillStyle = pColor;
  ctx.beginPath();
  ctx.rect(rightCenterX - barW / 2 + 2, barTop + barH - fillH, barW - 4, fillH);
  ctx.fill();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.rect(rightCenterX - barW / 2, barTop, barW, barH);
  ctx.stroke();

  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = pColor;
  ctx.textBaseline = 'top';
  ctx.fillText(`P = ${formatRu(metrics.weightN, 1)} Н`, rightCenterX, barTop + barH + 8);

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = mColor;
  ctx.fillText(
    `Масса m = ${formatRu(metrics.m, 0)} кг (неизменна)`,
    rightCenterX,
    barTop + barH + 28,
  );
  ctx.restore();
}