import type { SymbolDef } from '../schema/lessonSchema';
import { clampSimDt } from './SimCanvas';

export interface Collision1DParams {
  m1: number;
  v1: number;
  m2: number;
  v2: number;
  trackLength?: number;
}

export interface Collision1DMetrics {
  pBefore: number;
  u: number;
  pAfter: number;
}

export interface Collision1DState {
  t: number;
  x1: number;
  x2: number;
  collided: boolean;
  phase: 'idle' | 'running' | 'stopped';
}

export interface DrawCollision1DOptions {
  params: Collision1DParams;
  state: Collision1DState;
  symbols: Record<string, SymbolDef>;
}

const CART_HALF_WIDTH_M = 0.55;
const START_X1 = 1.2;
const START_X2 = 5.4;

function sanitizeParams(params: Collision1DParams): Required<Collision1DParams> {
  const m1 = Number.isFinite(params.m1) && params.m1 > 0 ? params.m1 : 2;
  const m2 = Number.isFinite(params.m2) && params.m2 > 0 ? params.m2 : 4;
  const v1 = Number.isFinite(params.v1) ? Math.max(0, params.v1) : 6;
  const v2 = Number.isFinite(params.v2) ? params.v2 : 0;
  const trackLength =
    Number.isFinite(params.trackLength) && (params.trackLength ?? 0) > 4
      ? params.trackLength!
      : 10;
  return { m1, v1, m2, v2, trackLength };
}

export function computeCollision1DMetrics(
  params: Collision1DParams,
): Collision1DMetrics {
  const { m1, v1, m2, v2 } = sanitizeParams(params);
  const pBefore = m1 * v1 + m2 * v2;
  const u = pBefore / (m1 + m2);
  const pAfter = (m1 + m2) * u;
  return { pBefore, u, pAfter };
}

export function createInitialCollision1DState(): Collision1DState {
  return {
    t: 0,
    x1: START_X1,
    x2: START_X2,
    collided: false,
    phase: 'idle',
  };
}

export function stepCollision1DState(
  state: Collision1DState,
  params: Collision1DParams,
  rawDt: number,
): Collision1DState {
  if (state.phase !== 'running') {
    return state;
  }

  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }

  const safe = sanitizeParams(params);
  const { u } = computeCollision1DMetrics(safe);
  const nextT = state.t + dt;

  if (!state.collided) {
    const nextX1 = state.x1 + safe.v1 * dt;
    const nextX2 = state.x2 + safe.v2 * dt;
    const minDist = CART_HALF_WIDTH_M * 2;

    if (nextX2 - nextX1 <= minDist) {
      const contactX1 = nextX2 - minDist;
      return {
        t: nextT,
        x1: contactX1,
        x2: nextX2,
        collided: true,
        phase: Math.abs(u) < 1e-6 ? 'stopped' : 'running',
      };
    }

    return {
      t: nextT,
      x1: nextX1,
      x2: nextX2,
      collided: false,
      phase: 'running',
    };
  }

  const nextX1 = state.x1 + u * dt;
  const nextX2 = state.x2 + u * dt;

  if (nextX2 + CART_HALF_WIDTH_M >= safe.trackLength || nextX1 <= 0.2) {
    return {
      t: nextT,
      x1: Math.max(0.2, Math.min(safe.trackLength - CART_HALF_WIDTH_M * 3, nextX1)),
      x2: Math.min(safe.trackLength - CART_HALF_WIDTH_M, nextX2),
      collided: true,
      phase: 'stopped',
    };
  }

  return {
    t: nextT,
    x1: nextX1,
    x2: nextX2,
    collided: true,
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
): void {
  const dx = x2 - x1;
  if (Math.abs(dx) < 4) {
    return;
  }
  const dir = dx >= 0 ? 1 : -1;
  const head = 7;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - dir * head, y2 - 4);
  ctx.lineTo(x2 - dir * head, y2 + 4);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, (x1 + x2) / 2, y1 - 5);
  ctx.restore();
}

export function drawCollision1DScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawCollision1DOptions,
): void {
  const { params, state, symbols } = options;
  const safe = sanitizeParams(params);
  const metrics = computeCollision1DMetrics(safe);

  const colorM1 = symbols.m1?.color ?? '#f59e0b';
  const colorM2 = symbols.m2?.color ?? '#c084fc';
  const colorV1 = symbols.v1?.color ?? '#22d3ee';
  const colorV2 = symbols.v2?.color ?? '#fb7185';
  const colorU = symbols.u?.color ?? '#4ade80';
  const colorP = symbols.p?.color ?? '#38bdf8';

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#091020';
  ctx.fillRect(0, 0, width, height);

  const padX = 20;
  const trackY = height - 42;
  const trackPx = Math.max(100, width - padX * 2);
  const toX = (xm: number) => padX + (xm / safe.trackLength) * trackPx;

  // Scale ticks
  ctx.save();
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.5)';
  ctx.fillStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let xm = 0; xm <= safe.trackLength; xm += 2) {
    const cx = toX(xm);
    ctx.beginPath();
    ctx.moveTo(cx, 34);
    ctx.lineTo(cx, trackY + 6);
    ctx.stroke();
    ctx.fillText(`${xm}`, cx, trackY + 10);
  }
  ctx.restore();

  // Track
  ctx.save();
  ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
  ctx.fillRect(0, trackY, width, height - trackY);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX - 6, trackY);
  ctx.lineTo(width - padX + 6, trackY);
  ctx.stroke();
  ctx.restore();

  const drawCart = (cxMeters: number, mass: number, borderColor: string, label: string) => {
    const cx = toX(cxMeters);
    const w = CART_HALF_WIDTH_M * 2 * (trackPx / safe.trackLength);
    const h = 30;
    const top = trackY - h - 8;

    ctx.save();
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.rect(cx - w / 2, top, w, h);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = borderColor;
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${label}:${mass}`, cx, top + h / 2);

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx - w * 0.26, trackY - 5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + w * 0.26, trackY - 5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    return { cx, top };
  };

  const c1 = drawCart(state.x1, safe.m1, colorM1, 'm₁');
  const c2 = drawCart(state.x2, safe.m2, colorM2, 'm₂');

  if (!state.collided) {
    drawArrow(
      ctx,
      c1.cx,
      c1.top - 10,
      c1.cx + Math.min(54, Math.max(16, safe.v1 * 5)),
      c1.top - 10,
      colorV1,
      `v₁ = ${safe.v1}`,
    );
    if (Math.abs(safe.v2) > 0.05) {
      drawArrow(
        ctx,
        c2.cx,
        c2.top - 10,
        c2.cx + Math.sign(safe.v2) * Math.min(50, Math.max(16, Math.abs(safe.v2) * 5)),
        c2.top - 10,
        colorV2,
        `v₂ = ${safe.v2}`,
      );
    }
  } else {
    const midX = (c1.cx + c2.cx) / 2;
    drawArrow(
      ctx,
      midX,
      c1.top - 12,
      midX + Math.sign(metrics.u || 1) * Math.min(60, Math.max(18, Math.abs(metrics.u) * 6)),
      c1.top - 12,
      colorU,
      `u = ${metrics.u.toFixed(1).replace('.', ',')} м/с`,
    );
  }

  // Momentum conservation bar
  ctx.save();
  ctx.fillStyle = colorP;
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `p до = ${metrics.pBefore.toFixed(1).replace('.', ',')}  •  p после = ${metrics.pAfter.toFixed(1).replace('.', ',')} кг·м/с`,
    14,
    10,
  );
  ctx.restore();
}
