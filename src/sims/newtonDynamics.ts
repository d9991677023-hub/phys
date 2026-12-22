import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export interface NewtonDynamicsParams {
  m: number;
  F1: number;
  F2: number;
  v0?: number;
  trackLength?: number;
}

export interface NewtonDynamicsMetrics {
  F_res: number;
  a: number;
  isBalanced: boolean;
}

export interface NewtonDynamicsState {
  t: number;
  x: number;
  v: number;
  phase: 'idle' | 'running' | 'stopped';
}

export interface DrawNewtonDynamicsOptions {
  params: NewtonDynamicsParams;
  state: NewtonDynamicsState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const DEFAULT_COLORS = {
  F1: '#38bdf8',
  F2: '#fb7185',
  F_res: '#fbbf24',
  a: '#34d399',
  m: '#e2e8f0',
  grid: 'rgba(51, 65, 85, 0.45)',
  track: '#64748b',
  text: '#94a3b8',
};

function sanitizeParams(params: NewtonDynamicsParams): Required<NewtonDynamicsParams> {
  const m = Number.isFinite(params.m) && params.m > 0 ? params.m : 2;
  const F1 = Number.isFinite(params.F1) ? Math.max(0, params.F1) : 0;
  const F2 = Number.isFinite(params.F2) ? Math.max(0, params.F2) : 0;
  const v0 = Number.isFinite(params.v0) ? (params.v0 ?? 0) : 0;
  const trackLength =
    Number.isFinite(params.trackLength) && (params.trackLength ?? 0) > 2
      ? params.trackLength!
      : 20;
  return { m, F1, F2, v0, trackLength };
}

function formatRu(value: number, digits = 1): string {
  const clean = Math.abs(value) < 0.005 ? 0 : value;
  return clean.toFixed(digits).replace('.', ',');
}

export function computeNewtonDynamics(
  params: NewtonDynamicsParams,
): NewtonDynamicsMetrics {
  const safe = sanitizeParams(params);
  const F_res = safe.F1 - safe.F2;
  const a = F_res / safe.m;
  return {
    F_res,
    a,
    isBalanced: Math.abs(F_res) < 1e-6,
  };
}

export function createInitialNewtonDynamicsState(
  params: NewtonDynamicsParams,
): NewtonDynamicsState {
  const safe = sanitizeParams(params);
  return {
    t: 0,
    x: 0,
    v: safe.v0,
    phase: 'idle',
  };
}

export function stepNewtonDynamicsState(
  state: NewtonDynamicsState,
  params: NewtonDynamicsParams,
  rawDt: number,
): NewtonDynamicsState {
  if (state.phase !== 'running') {
    return state;
  }

  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }

  const safe = sanitizeParams(params);
  const { a, isBalanced } = computeNewtonDynamics(safe);
  const halfTrack = safe.trackLength / 2;

  if (isBalanced && Math.abs(state.v) < 1e-6) {
    return {
      ...state,
      t: state.t + dt,
      phase: 'stopped',
    };
  }

  const nextT = state.t + dt;
  const nextV = state.v + a * dt;
  const nextX = state.x + state.v * dt + 0.5 * a * dt * dt;

  if (Math.abs(nextX) >= halfTrack) {
    return {
      t: nextT,
      x: Math.sign(nextX) * halfTrack,
      v: nextV,
      phase: 'stopped',
    };
  }

  return {
    t: nextT,
    x: nextX,
    v: nextV,
    phase: 'running',
  };
}

function drawForceArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  color: string,
  label: string,
  labelOffsetY: number,
  dashed = false,
): void {
  const dx = x2 - x1;
  const len = Math.abs(dx);
  if (len < 6) {
    return;
  }

  const dir = dx >= 0 ? 1 : -1;
  const head = Math.min(8, Math.max(5, len * 0.25));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  if (dashed) {
    ctx.setLineDash([5, 4]);
  }
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y);
  ctx.lineTo(x2 - dir * head, y - 4.5);
  ctx.lineTo(x2 - dir * head, y + 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = labelOffsetY < 0 ? 'bottom' : 'top';
  ctx.fillText(label, (x1 + x2) / 2, y + labelOffsetY);
  ctx.restore();
}

export function drawNewtonDynamicsScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawNewtonDynamicsOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const safe = sanitizeParams(params);
  const { F_res, a, isBalanced } = computeNewtonDynamics(safe);

  const colorF1 = getReadableColor(symbols.F1?.color ?? DEFAULT_COLORS.F1, theme);
  const colorF2 = getReadableColor(symbols.F2?.color ?? DEFAULT_COLORS.F2, theme);
  const colorFres = getReadableColor(symbols.F_res?.color ?? symbols.F?.color ?? DEFAULT_COLORS.F_res, theme);
  const colorA = getReadableColor(symbols.a?.color ?? DEFAULT_COLORS.a, theme);
  const colorM = symbols.m?.color
    ? getReadableColor(symbols.m.color, theme)
    : palette.blockStroke;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const padL = 24;
  const padR = 24;
  const trackY = height - 42;
  const halfTrack = safe.trackLength / 2;
  const usableW = Math.max(100, width - padL - padR - 52);
  const centerOriginX = width / 2;
  const pxPerMeter = usableW / safe.trackLength;

  // Meter grid ticks
  ctx.save();
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const tickStep = safe.trackLength <= 20 ? 5 : 10;
  for (let xm = -halfTrack; xm <= halfTrack + 1e-6; xm += tickStep) {
    const cx = centerOriginX + xm * pxPerMeter;
    ctx.strokeStyle = Math.abs(xm) < 1e-6 ? palette.axis : palette.grid;
    ctx.lineWidth = Math.abs(xm) < 1e-6 ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(cx, 32);
    ctx.lineTo(cx, trackY + 5);
    ctx.stroke();

    ctx.fillStyle = palette.axisText;
    ctx.fillText(`${Math.round(xm)} м`, cx, trackY + 9);
  }
  ctx.restore();

  // Surface
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, trackY, width, height - trackY);
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, trackY);
  ctx.lineTo(width - 10, trackY);
  ctx.stroke();
  ctx.restore();

  // Block
  const blockW = 52;
  const blockH = 34;
  const blockCenterX = centerOriginX + state.x * pxPerMeter;
  const blockLeft = blockCenterX - blockW / 2;
  const blockRight = blockCenterX + blockW / 2;
  const blockTop = trackY - blockH;
  const blockCenterY = blockTop + blockH / 2;

  ctx.save();
  ctx.fillStyle = palette.blockFill;
  ctx.strokeStyle = colorM;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.rect(blockLeft, blockTop, blockW, blockH);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colorM;
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${formatRu(safe.m, Number.isInteger(safe.m) ? 0 : 1)} кг`, blockCenterX, blockCenterY);
  ctx.restore();

  // Force arrow scaling
  const maxForce = Math.max(10, safe.F1, safe.F2, Math.abs(F_res));
  const forceToPx = (f: number) =>
    Math.min(72, Math.max(18, (Math.abs(f) / maxForce) * 68));

  // F1 (right)
  if (safe.F1 > 0.05) {
    const x2 = Math.min(width - 10, blockRight + 4 + forceToPx(safe.F1));
    drawForceArrow(
      ctx,
      blockRight + 3,
      blockCenterY,
      x2,
      colorF1,
      `F₁=${formatRu(safe.F1, 0)} Н`,
      -6,
    );
  }

  // F2 (left)
  if (safe.F2 > 0.05) {
    const x2 = Math.max(10, blockLeft - 4 - forceToPx(safe.F2));
    drawForceArrow(
      ctx,
      blockLeft - 3,
      blockCenterY,
      x2,
      colorF2,
      `F₂=${formatRu(safe.F2, 0)} Н`,
      -6,
    );
  }

  // Resultant force F_res
  if (!isBalanced) {
    const dir = F_res >= 0 ? 1 : -1;
    const x2 = Math.max(12, Math.min(width - 12, blockCenterX + dir * forceToPx(F_res)));
    drawForceArrow(
      ctx,
      blockCenterX,
      blockTop - 22,
      x2,
      colorFres,
      `Fрез=${formatRu(F_res, 0)} Н`,
      -5,
    );

    // Acceleration vector a
    const aLen = Math.min(64, Math.max(18, Math.abs(a) * 10));
    const ax2 = Math.max(12, Math.min(width - 12, blockCenterX + dir * aLen));
    drawForceArrow(
      ctx,
      blockCenterX,
      blockTop - 52,
      ax2,
      colorA,
      `a=${formatRu(a, 1)} м/с²`,
      -5,
      true,
    );
  } else {
    ctx.save();
    ctx.fillStyle = colorA;
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      Math.abs(safe.v0) < 1e-6 ? 'Fрез = 0 • Покой (a = 0)' : 'Fрез = 0 • v = const',
      blockCenterX,
      blockTop - 16,
    );
    ctx.restore();
  }

  // Top telemetry bar
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = colorFres;
  ctx.fillText(`Fрез = ${formatRu(F_res, 1)} Н`, 12, 10);
  ctx.textAlign = 'center';
  ctx.fillStyle = colorA;
  ctx.fillText(`a = ${formatRu(a, 2)} м/с²`, width / 2, 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.text;
  ctx.fillText(`v = ${formatRu(state.v, 1)} м/с`, width - 12, 10);
  ctx.restore();
}
