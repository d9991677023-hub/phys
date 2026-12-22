import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export type KinematicsGraphMode = 'v' | 'x';

export interface Kinematics1DParams {
  v0: number;
  a: number;
  t_max: number;
  x0?: number;
}

export interface Kinematics1DState {
  t: number;
  phase: 'idle' | 'running' | 'stopped';
}

export interface KinematicsSample {
  t: number;
  x: number;
  v: number;
}

export interface KinematicsBounds {
  xMin: number;
  xMax: number;
  vMin: number;
  vMax: number;
}

export interface DrawKinematics1DOptions {
  params: Kinematics1DParams;
  state: Kinematics1DState;
  symbols: Record<string, SymbolDef>;
  graphMode?: KinematicsGraphMode;
  theme?: Theme;
}

const DEFAULT_COLORS = {
  x: '#38bdf8',
  v: '#34d399',
  a: '#fb923c',
  t: '#c084fc',
  grid: 'rgba(51, 65, 85, 0.45)',
  axis: '#64748b',
  text: '#94a3b8',
};

function sanitizeParams(params: Kinematics1DParams): Required<Kinematics1DParams> {
  const v0 = Number.isFinite(params.v0) ? params.v0 : 0;
  const a = Number.isFinite(params.a) ? params.a : 0;
  const t_max =
    Number.isFinite(params.t_max) && params.t_max > 0 ? params.t_max : 4;
  const x0 = Number.isFinite(params.x0) ? (params.x0 ?? 0) : 0;
  return { v0, a, t_max, x0 };
}

function formatRu(value: number, digits = 1): string {
  const clean = Math.abs(value) < 0.005 ? 0 : value;
  return clean.toFixed(digits).replace('.', ',');
}

export function computeKinematicsAt(
  params: Kinematics1DParams,
  t: number,
): KinematicsSample {
  const safe = sanitizeParams(params);
  const clampedT = Math.max(0, Math.min(safe.t_max, t));
  const v = safe.v0 + safe.a * clampedT;
  const x = safe.x0 + safe.v0 * clampedT + 0.5 * safe.a * clampedT * clampedT;
  return { t: clampedT, x, v };
}

export function computeKinematicsBounds(
  params: Kinematics1DParams,
): KinematicsBounds {
  const safe = sanitizeParams(params);
  let xMin = Math.min(0, safe.x0);
  let xMax = Math.max(0, safe.x0);
  let vMin = Math.min(0, safe.v0);
  let vMax = Math.max(0, safe.v0);

  const samplePoints = 24;
  for (let i = 0; i <= samplePoints; i += 1) {
    const sample = computeKinematicsAt(safe, (safe.t_max * i) / samplePoints);
    xMin = Math.min(xMin, sample.x);
    xMax = Math.max(xMax, sample.x);
    vMin = Math.min(vMin, sample.v);
    vMax = Math.max(vMax, sample.v);
  }

  // Include turning point t* = -v0 / a if inside (0, t_max)
  if (Math.abs(safe.a) > 1e-6) {
    const tTurn = -safe.v0 / safe.a;
    if (tTurn > 0 && tTurn < safe.t_max) {
      const turnSample = computeKinematicsAt(safe, tTurn);
      xMin = Math.min(xMin, turnSample.x);
      xMax = Math.max(xMax, turnSample.x);
    }
  }

  if (xMax - xMin < 4) {
    xMax = xMin + 4;
  }
  if (vMax - vMin < 4) {
    vMax = vMin + 4;
  }

  const xPad = (xMax - xMin) * 0.1;
  const vPad = (vMax - vMin) * 0.12;
  return {
    xMin: Math.floor(xMin - xPad),
    xMax: Math.ceil(xMax + xPad),
    vMin: Math.floor(vMin - vPad),
    vMax: Math.ceil(vMax + vPad),
  };
}

export function createInitialKinematics1DState(): Kinematics1DState {
  return { t: 0, phase: 'idle' };
}

export function stepKinematics1DState(
  state: Kinematics1DState,
  params: Kinematics1DParams,
  rawDt: number,
): Kinematics1DState {
  if (state.phase !== 'running') {
    return state;
  }
  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }
  const safe = sanitizeParams(params);
  const nextT = state.t + dt;
  if (nextT >= safe.t_max) {
    return { t: safe.t_max, phase: 'stopped' };
  }
  return { t: nextT, phase: 'running' };
}

function niceStep(span: number, targetTicks: number): number {
  const raw = span / Math.max(1, targetTicks);
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-6))));
  const frac = raw / pow;
  if (frac <= 1.2) return pow;
  if (frac <= 2.5) return 2 * pow;
  if (frac <= 5.5) return 5 * pow;
  return 10 * pow;
}

function drawHorizontalArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  color: string,
  label: string,
  offsetY: number,
  dashed = false,
): void {
  const dx = x2 - x1;
  const len = Math.abs(dx);
  if (len < 6) {
    return;
  }
  const dir = dx >= 0 ? 1 : -1;
  const head = Math.min(7, Math.max(4.5, len * 0.28));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  if (dashed) {
    ctx.setLineDash([4, 3]);
  }
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y);
  ctx.lineTo(x2 - dir * head, y - 4);
  ctx.lineTo(x2 - dir * head, y + 4);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = offsetY < 0 ? 'bottom' : 'top';
  ctx.fillText(label, (x1 + x2) / 2, y + offsetY);
  ctx.restore();
}

export function drawKinematics1DScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawKinematics1DOptions,
): void {
  const { params, state, symbols, graphMode = 'v', theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const safe = sanitizeParams(params);
  const bounds = computeKinematicsBounds(safe);
  const current = computeKinematicsAt(safe, state.t);

  const colorX = getReadableColor(symbols.x?.color ?? DEFAULT_COLORS.x, theme);
  const colorV = getReadableColor(symbols.v?.color ?? symbols.v0?.color ?? DEFAULT_COLORS.v, theme);
  const colorA = getReadableColor(symbols.a?.color ?? DEFAULT_COLORS.a, theme);
  const colorT = getReadableColor(symbols.t?.color ?? DEFAULT_COLORS.t, theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Split canvas: top 1D motion track, bottom live graph
  const splitY = Math.round(height * 0.42);
  const trackPadL = 24;
  const trackPadR = 24;
  const trackW = Math.max(80, width - trackPadL - trackPadR);
  const trackY = splitY - 26;
  const xSpan = Math.max(1, bounds.xMax - bounds.xMin);
  const toTrackX = (x: number) =>
    trackPadL + ((x - bounds.xMin) / xSpan) * trackW;

  // Top telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = colorT;
  ctx.fillText(`t = ${formatRu(current.t, 2)} с`, 12, 8);
  ctx.fillStyle = colorX;
  ctx.fillText(`x = ${formatRu(current.x, 1)} м`, Math.round(width * 0.34), 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = colorV;
  ctx.fillText(`v = ${formatRu(current.v, 1)} м/с`, width - 12, 8);
  ctx.restore();

  // X axis track
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(trackPadL - 6, trackY);
  ctx.lineTo(width - trackPadR + 6, trackY);
  ctx.stroke();

  const xTickStep = niceStep(xSpan, 5);
  const firstXTick = Math.ceil(bounds.xMin / xTickStep) * xTickStep;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let xm = firstXTick; xm <= bounds.xMax + 1e-6; xm += xTickStep) {
    const cx = toTrackX(xm);
    ctx.strokeStyle = Math.abs(xm) < 1e-6 ? palette.textMuted : palette.grid;
    ctx.lineWidth = Math.abs(xm) < 1e-6 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx, trackY - 5);
    ctx.lineTo(cx, trackY + 5);
    ctx.stroke();

    ctx.fillStyle = palette.axisText;
    ctx.fillText(`${Math.round(xm)} м`, cx, trackY + 7);
  }
  ctx.restore();

  // Moving cart / body
  const cartX = toTrackX(current.x);
  const cartW = 30;
  const cartH = 18;
  const cartTop = trackY - cartH - 6;

  ctx.save();
  ctx.fillStyle = palette.blockFill;
  ctx.strokeStyle = colorX;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(cartX - cartW / 2, cartTop, cartW, cartH);
  ctx.fill();
  ctx.stroke();

  // Wheels
  ctx.fillStyle = palette.wheelFill;
  ctx.strokeStyle = palette.wheelStroke;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cartX - 8, trackY - 4, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cartX + 8, trackY - 4, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Velocity vector v on cart
  const maxVAbs = Math.max(1, Math.abs(bounds.vMin), Math.abs(bounds.vMax));
  if (Math.abs(current.v) > 0.05) {
    const vLen = Math.min(54, Math.max(14, (Math.abs(current.v) / maxVAbs) * 52));
    const vDir = current.v >= 0 ? 1 : -1;
    const rawEnd = cartX + vDir * (cartW / 2 + 4 + vLen);
    const clampedEnd = Math.max(8, Math.min(width - 8, rawEnd));
    drawHorizontalArrow(
      ctx,
      cartX + vDir * (cartW / 2 + 3),
      cartTop + cartH / 2,
      clampedEnd,
      colorV,
      'v',
      -5,
    );
  }

  // Acceleration vector a above cart
  if (Math.abs(safe.a) > 0.05) {
    const aLen = Math.min(44, Math.max(16, Math.abs(safe.a) * 6));
    const aDir = safe.a >= 0 ? 1 : -1;
    const aStart = cartX;
    const aEnd = Math.max(10, Math.min(width - 10, aStart + aDir * aLen));
    drawHorizontalArrow(
      ctx,
      aStart,
      cartTop - 12,
      aEnd,
      colorA,
      `a = ${formatRu(safe.a, 1)}`,
      -4,
      true,
    );
  }

  // Divider between track and graph
  ctx.save();
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, splitY);
  ctx.lineTo(width, splitY);
  ctx.stroke();
  ctx.restore();

  // Bottom graph zone
  const gPadL = 38;
  const gPadR = 16;
  const gPadT = splitY + 22;
  const gPadB = 26;
  const gW = Math.max(80, width - gPadL - gPadR);
  const gH = Math.max(50, height - gPadT - gPadB);

  const yMin = graphMode === 'v' ? bounds.vMin : bounds.xMin;
  const yMax = graphMode === 'v' ? bounds.vMax : bounds.xMax;
  const ySpan = Math.max(1, yMax - yMin);
  const curveColor = graphMode === 'v' ? colorV : colorX;
  const valueOf = (sample: KinematicsSample) =>
    graphMode === 'v' ? sample.v : sample.x;

  const toGX = (t: number) => gPadL + (t / safe.t_max) * gW;
  const toGY = (y: number) => gPadT + gH - ((y - yMin) / ySpan) * gH;

  // Graph title
  ctx.save();
  ctx.fillStyle = curveColor;
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    graphMode === 'v' ? 'График v(t), м/с' : 'График x(t), м',
    gPadL,
    splitY + 6,
  );
  ctx.restore();

  // Graph grid lines
  ctx.save();
  const yTickStep = niceStep(ySpan, 3);
  const firstYTick = Math.ceil(yMin / yTickStep) * yTickStep;
  ctx.font = '9.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let yv = firstYTick; yv <= yMax + 1e-6; yv += yTickStep) {
    const gy = toGY(yv);
    const isZero = Math.abs(yv) < 1e-6;
    ctx.strokeStyle = isZero ? palette.axis : palette.grid;
    ctx.lineWidth = isZero ? 1.3 : 1;
    ctx.beginPath();
    ctx.moveTo(gPadL, gy);
    ctx.lineTo(gPadL + gW, gy);
    ctx.stroke();

    ctx.fillStyle = isZero ? palette.text : palette.axisText;
    ctx.fillText(String(Math.round(yv)), gPadL - 5, gy);
  }

  const tTickStep = niceStep(safe.t_max, 4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let tv = 0; tv <= safe.t_max + 1e-6; tv += tTickStep) {
    const gx = toGX(tv);
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, gPadT);
    ctx.lineTo(gx, gPadT + gH);
    ctx.stroke();

    ctx.fillStyle = palette.axisText;
    ctx.fillText(`${formatRu(tv, Number.isInteger(tv) ? 0 : 1)} с`, gx, gPadT + gH + 5);
  }

  // Left axis border
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(gPadL, gPadT);
  ctx.lineTo(gPadL, gPadT + gH);
  ctx.lineTo(gPadL + gW, gPadT + gH);
  ctx.stroke();
  ctx.restore();

  // Ghost full curve (dashed)
  const totalSteps = 40;
  ctx.save();
  ctx.strokeStyle = palette.preview;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i <= totalSteps; i += 1) {
    const sample = computeKinematicsAt(safe, (safe.t_max * i) / totalSteps);
    const gx = toGX(sample.t);
    const gy = toGY(valueOf(sample));
    if (i === 0) ctx.moveTo(gx, gy);
    else ctx.lineTo(gx, gy);
  }
  ctx.stroke();
  ctx.restore();

  // Area fill under v(t) up to current.t
  if (graphMode === 'v' && current.t > 0.001) {
    const zeroY = toGY(Math.max(yMin, Math.min(yMax, 0)));
    const liveSteps = Math.max(2, Math.round((current.t / safe.t_max) * totalSteps));
    ctx.save();
    ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
    ctx.beginPath();
    ctx.moveTo(toGX(0), zeroY);
    for (let i = 0; i <= liveSteps; i += 1) {
      const sample = computeKinematicsAt(safe, (current.t * i) / liveSteps);
      ctx.lineTo(toGX(sample.t), toGY(sample.v));
    }
    ctx.lineTo(toGX(current.t), zeroY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Live curve drawn up to current.t
  if (current.t > 0.001) {
    const liveSteps = Math.max(2, Math.round((current.t / safe.t_max) * totalSteps));
    ctx.save();
    ctx.strokeStyle = curveColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= liveSteps; i += 1) {
      const sample = computeKinematicsAt(safe, (current.t * i) / liveSteps);
      const gx = toGX(sample.t);
      const gy = toGY(valueOf(sample));
      if (i === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Current time marker & dot on curve
  const curGX = toGX(current.t);
  const curGY = toGY(valueOf(current));
  ctx.save();
  ctx.strokeStyle = colorT;
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(curGX, gPadT + gH);
  ctx.lineTo(curGX, curGY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = curveColor;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(curGX, curGY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
