import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export interface CartParams {
  F: number;
  m: number;
  v0?: number;
  trackLength?: number;
}

export interface CartState {
  t: number;
  x: number;
  v: number;
  phase: 'idle' | 'running' | 'stopped';
}

export interface DrawCartOptions {
  params: CartParams;
  state: CartState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const DEFAULT_COLORS = {
  F: '#38bdf8',
  m: '#fbbf24',
  a: '#34d399',
  v: '#a78bfa',
  grid: 'rgba(51, 65, 85, 0.55)',
  track: '#64748b',
  text: '#94a3b8',
};

function sanitizeCartParams(params: CartParams): Required<CartParams> {
  const F = Number.isFinite(params.F) ? params.F : 0;
  const m = Number.isFinite(params.m) && params.m > 0 ? params.m : 2;
  const v0 = Number.isFinite(params.v0) ? Math.max(0, params.v0 ?? 0) : 0;
  const trackLength =
    Number.isFinite(params.trackLength) && (params.trackLength ?? 0) > 2
      ? params.trackLength!
      : 20;
  return { F, m, v0, trackLength };
}

export function computeCartAcceleration(params: CartParams): number {
  const { F, m } = sanitizeCartParams(params);
  return F / m;
}

export function createInitialCartState(params: CartParams): CartState {
  const { v0 } = sanitizeCartParams(params);
  return {
    t: 0,
    x: 0,
    v: v0,
    phase: 'idle',
  };
}

export function stepCartState(
  state: CartState,
  params: CartParams,
  rawDt: number,
): CartState {
  if (state.phase !== 'running') {
    return state;
  }

  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }

  const { trackLength } = sanitizeCartParams(params);
  const a = computeCartAcceleration(params);

  const nextT = state.t + dt;
  const nextV = Math.max(0, state.v + a * dt);
  const nextX = state.x + state.v * dt + 0.5 * a * dt * dt;

  if (nextX >= trackLength) {
    return {
      t: nextT,
      x: trackLength,
      v: nextV,
      phase: 'stopped',
    };
  }

  if (Math.abs(a) < 1e-6 && nextV < 1e-6) {
    return {
      ...state,
      phase: 'stopped',
    };
  }

  return {
    t: nextT,
    x: Math.max(0, nextX),
    v: nextV,
    phase: 'running',
  };
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string,
  offsetY: number,
  dashed = false,
): void {
  const dx = x2 - x1;
  const len = Math.abs(dx);
  if (len < 4) {
    return;
  }

  const dir = dx >= 0 ? 1 : -1;
  const head = Math.min(8, Math.max(5, len * 0.25));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  if (dashed) {
    ctx.setLineDash([5, 4]);
  }
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - dir * head, y2 - 4.5);
  ctx.lineTo(x2 - dir * head, y2 + 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = offsetY < 0 ? 'bottom' : 'top';
  ctx.fillText(label, (x1 + x2) / 2, y1 + offsetY);
  ctx.restore();
}

export function drawCartScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawCartOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const safe = sanitizeCartParams(params);
  const a = computeCartAcceleration(safe);

  const colorF = getReadableColor(symbols.F?.color ?? DEFAULT_COLORS.F, theme);
  const colorM = getReadableColor(symbols.m?.color ?? DEFAULT_COLORS.m, theme);
  const colorA = getReadableColor(symbols.a?.color ?? DEFAULT_COLORS.a, theme);
  const colorV = getReadableColor(symbols.v?.color ?? symbols.v0?.color ?? DEFAULT_COLORS.v, theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const padLeft = 28;
  const padRight = 28;
  const trackY = height - 46;
  const trackPx = Math.max(80, width - padLeft - padRight);
  const cartW = 54;
  const cartH = 30;
  const usablePx = Math.max(20, trackPx - cartW);

  // Metric ticks along track
  ctx.save();
  ctx.strokeStyle = palette.grid;
  ctx.fillStyle = palette.axisText;
  ctx.lineWidth = 1;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const tickStep = safe.trackLength <= 20 ? 5 : 10;
  for (let xm = 0; xm <= safe.trackLength; xm += tickStep) {
    const cx = padLeft + (xm / safe.trackLength) * usablePx + cartW / 2;
    ctx.beginPath();
    ctx.moveTo(cx, 26);
    ctx.lineTo(cx, trackY + 6);
    ctx.stroke();
    ctx.fillText(`${xm} м`, cx, trackY + 10);
  }
  ctx.restore();

  // Track surface
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, trackY, width, height - trackY);
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padLeft - 8, trackY);
  ctx.lineTo(width - padRight + 8, trackY);
  ctx.stroke();
  ctx.restore();

  // Cart position
  const progress = Math.max(0, Math.min(1, state.x / safe.trackLength));
  const cartLeft = padLeft + usablePx * progress;
  const cartTop = trackY - cartH - 8;
  const cartCenterY = cartTop + cartH / 2;
  const cartFrontX = cartLeft + cartW;

  ctx.save();
  ctx.fillStyle = palette.blockFill;
  ctx.strokeStyle = colorM;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.rect(cartLeft, cartTop, cartW, cartH);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colorM;
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${safe.m} кг`, cartLeft + cartW / 2, cartCenterY);

  // Wheels
  ctx.fillStyle = palette.wheelFill;
  ctx.strokeStyle = palette.wheelStroke;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cartLeft + 14, trackY - 5, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cartFrontX - 14, trackY - 5, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Force vector F
  if (Math.abs(safe.F) > 0.01) {
    const fLen = Math.min(68, Math.max(18, Math.abs(safe.F) * 2.8));
    drawArrow(
      ctx,
      cartFrontX + 4,
      cartCenterY,
      cartFrontX + 4 + fLen,
      cartCenterY,
      colorF,
      `F = ${safe.F} Н`,
      -6,
    );
  }

  // Acceleration vector a
  if (Math.abs(a) > 0.01) {
    const aLen = Math.min(64, Math.max(18, Math.abs(a) * 6));
    drawArrow(
      ctx,
      cartLeft + cartW / 2,
      cartTop - 22,
      cartLeft + cartW / 2 + aLen,
      cartTop - 22,
      colorA,
      `a = ${a.toFixed(1).replace('.', ',')} м/с²`,
      -5,
      true,
    );
  } else if (state.v > 0.01) {
    // Uniform motion velocity vector
    const vLen = Math.min(68, Math.max(20, state.v * 6));
    drawArrow(
      ctx,
      cartFrontX + 4,
      cartCenterY,
      cartFrontX + 4 + vLen,
      cartCenterY,
      colorV,
      `v = ${state.v.toFixed(1).replace('.', ',')} м/с`,
      -6,
    );
  }

  // Top telemetry
  ctx.save();
  ctx.fillStyle = palette.text;
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `x = ${state.x.toFixed(1).replace('.', ',')} м • v = ${state.v.toFixed(1).replace('.', ',')} м/с`,
    14,
    10,
  );
  ctx.restore();
}
