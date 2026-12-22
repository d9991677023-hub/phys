import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export interface InclinedPlaneParams {
  angleDeg: number;
  mu: number;
  m: number;
  g: number;
  planeLength?: number;
}

export interface InclinedPlaneForces {
  mg: number;
  mgParallel: number;
  normal: number;
  maxFriction: number;
  friction: number;
  netForce: number;
  acceleration: number;
  isSliding: boolean;
}

export type InclinedPlanePhase = 'idle' | 'running' | 'stopped';

export interface InclinedPlaneState {
  t: number;
  s: number;
  v: number;
  phase: InclinedPlanePhase;
}

export interface DrawInclinedPlaneOptions {
  params: InclinedPlaneParams;
  state: InclinedPlaneState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const DEFAULT_COLORS = {
  mg: '#fb7185',
  N: '#38bdf8',
  F_tr: '#fbbf24',
  parallel: '#34d399',
  alpha: '#c084fc',
  slopeFill: 'rgba(30, 41, 59, 0.85)',
  slopeStroke: '#64748b',
  blockFill: '#1e293b',
  blockStroke: '#e2e8f0',
};

function sanitizeParams(params: InclinedPlaneParams): Required<InclinedPlaneParams> {
  const angleDeg = Number.isFinite(params.angleDeg)
    ? Math.max(5, Math.min(70, params.angleDeg))
    : 30;
  const mu = Number.isFinite(params.mu) ? Math.max(0, Math.min(1.2, params.mu)) : 0.2;
  const m = Number.isFinite(params.m) && params.m > 0 ? params.m : 2;
  const g = Number.isFinite(params.g) && params.g > 0 ? params.g : 9.81;
  const planeLength =
    Number.isFinite(params.planeLength) && (params.planeLength ?? 0) > 1
      ? params.planeLength!
      : 6;
  return { angleDeg, mu, m, g, planeLength };
}

export function computeInclinedPlaneForces(
  params: InclinedPlaneParams,
): InclinedPlaneForces {
  const { angleDeg, mu, m, g } = sanitizeParams(params);
  const rad = (angleDeg * Math.PI) / 180;
  const mg = m * g;
  const mgParallel = mg * Math.sin(rad);
  const normal = mg * Math.cos(rad);
  const maxFriction = mu * normal;

  const isSliding = mgParallel > maxFriction + 1e-6;
  const friction = isSliding ? maxFriction : mgParallel;
  const netForce = isSliding ? mgParallel - maxFriction : 0;
  const acceleration = isSliding ? netForce / m : 0;

  return {
    mg,
    mgParallel,
    normal,
    maxFriction,
    friction,
    netForce,
    acceleration,
    isSliding,
  };
}

export function createInitialInclinedPlaneState(): InclinedPlaneState {
  return {
    t: 0,
    s: 0,
    v: 0,
    phase: 'idle',
  };
}

export function stepInclinedPlaneState(
  state: InclinedPlaneState,
  params: InclinedPlaneParams,
  rawDt: number,
): InclinedPlaneState {
  if (state.phase !== 'running') {
    return state;
  }

  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }

  const { planeLength } = sanitizeParams(params);
  const forces = computeInclinedPlaneForces(params);

  if (!forces.isSliding) {
    return {
      ...state,
      v: 0,
      phase: 'stopped',
    };
  }

  const nextT = state.t + dt;
  const nextV = state.v + forces.acceleration * dt;
  const nextS = state.s + state.v * dt + 0.5 * forces.acceleration * dt * dt;

  if (nextS >= planeLength) {
    return {
      t: nextT,
      s: planeLength,
      v: nextV,
      phase: 'stopped',
    };
  }

  return {
    t: nextT,
    s: nextS,
    v: nextV,
    phase: 'running',
  };
}

function drawVectorArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string,
  labelOffsetX = 0,
  labelOffsetY = 0,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) {
    return;
  }

  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(8, Math.max(5, len * 0.25));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6),
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6),
  );
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x2 + labelOffsetX, y2 + labelOffsetY);
  ctx.restore();
}

export function drawInclinedPlaneScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawInclinedPlaneOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const safeParams = sanitizeParams(params);
  const forces = computeInclinedPlaneForces(safeParams);
  const rad = (safeParams.angleDeg * Math.PI) / 180;

  const colorMg = getReadableColor(symbols.mg?.color ?? symbols.m?.color ?? DEFAULT_COLORS.mg, theme);
  const colorN = getReadableColor(symbols.N?.color ?? DEFAULT_COLORS.N, theme);
  const colorFtr = getReadableColor(symbols.F_tr?.color ?? DEFAULT_COLORS.F_tr, theme);
  const colorAlpha = getReadableColor(symbols.alpha?.color ?? DEFAULT_COLORS.alpha, theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const groundY = height - 28;
  const leftX = 34;
  const maxBase = Math.max(120, width - leftX - 38);
  const maxRise = Math.max(70, groundY - 52);

  let baseLen = maxBase;
  let riseLen = baseLen * Math.tan(rad);
  if (riseLen > maxRise) {
    riseLen = maxRise;
    baseLen = riseLen / Math.tan(rad);
  }

  const rightX = leftX + baseLen;
  const topY = groundY - riseLen;
  const slopePxLen = Math.hypot(baseLen, riseLen);

  // Unit vectors: down the slope and normal out of the slope
  const ux = baseLen / slopePxLen;
  const uy = riseLen / slopePxLen;
  const nx = uy;
  const ny = -ux;

  // Wedge triangle
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX, groundY);
  ctx.lineTo(leftX, topY);
  ctx.lineTo(rightX, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Angle arc alpha at bottom-right vertex
  ctx.save();
  const arcRadius = Math.min(34, baseLen * 0.28);
  ctx.strokeStyle = colorAlpha;
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.arc(rightX, groundY, arcRadius, Math.PI, Math.PI + rad, false);
  ctx.stroke();

  ctx.fillStyle = colorAlpha;
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    `${safeParams.angleDeg}°`,
    rightX - arcRadius - 6,
    groundY - 4,
  );
  ctx.restore();

  // Block along the slope
  const blockW = 38;
  const blockH = 24;
  const minDist = blockW * 0.72;
  const maxDist = Math.max(minDist, slopePxLen - blockW * 0.9);
  const progress = Math.max(0, Math.min(1, state.s / safeParams.planeLength));
  const distAlong = minDist + (maxDist - minDist) * progress;

  const baseContactX = leftX + ux * distAlong;
  const baseContactY = topY + uy * distAlong;
  const centerX = baseContactX + nx * (blockH / 2);
  const centerY = baseContactY + ny * (blockH / 2);

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(rad);
  ctx.fillStyle = palette.blockFill;
  ctx.strokeStyle = palette.blockStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(-blockW / 2, -blockH / 2, blockW, blockH);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = palette.text;
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${safeParams.m} кг`, 0, 0);
  ctx.restore();

  // Force vectors scaled relative to mg
  const maxArrowPx = 62;
  const forceScale = forces.mg > 0 ? maxArrowPx / forces.mg : 1;

  // mg (straight down)
  const mgLen = forces.mg * forceScale;
  drawVectorArrow(
    ctx,
    centerX,
    centerY,
    centerX,
    centerY + mgLen,
    colorMg,
    'mg',
    14,
    -2,
  );

  // N (outward normal)
  const nLen = forces.normal * forceScale;
  drawVectorArrow(
    ctx,
    centerX,
    centerY,
    centerX + nx * nLen,
    centerY + ny * nLen,
    colorN,
    'N',
    nx * 12,
    ny * 10,
  );

  // F_tr (up along the slope)
  const fLen = forces.friction * forceScale;
  if (fLen >= 3) {
    drawVectorArrow(
      ctx,
      centerX,
      centerY,
      centerX - ux * fLen,
      centerY - uy * fLen,
      colorFtr,
      'Fтр',
      -ux * 14,
      -uy * 12 - 4,
    );
  }

  // Status badge top-right
  ctx.save();
  const statusText = forces.isSliding
    ? `Скользит: a = ${forces.acceleration.toFixed(1).replace('.', ',')} м/с²`
    : 'Покой (a = 0)';
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = forces.isSliding ? getReadableColor(DEFAULT_COLORS.parallel, theme) : colorFtr;
  ctx.fillText(statusText, width - 14, 12);
  ctx.restore();
}
