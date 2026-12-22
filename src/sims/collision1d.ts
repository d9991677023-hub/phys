import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export type CollisionType = 'inelastic' | 'elastic';

export interface Collision1DParams {
  m1: number;
  v1: number;
  m2: number;
  v2: number;
  trackLength?: number;
  collisionType?: CollisionType;
}

export interface Collision1DMetrics {
  pBefore: number;
  pAfter: number;
  u: number;
  v1After: number;
  v2After: number;
  ekBefore: number;
  ekAfter: number;
  ekLoss: number;
  willCollide: boolean;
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
  theme?: Theme;
}

const CART_HALF_WIDTH_M = 0.55;
const START_X1 = 1.6;
const START_X2 = 6.2;

function formatRu(value: number, digits = 1): string {
  const clean = Math.abs(value) < 0.005 ? 0 : value;
  return clean.toFixed(digits).replace('.', ',');
}

function sanitizeParams(params: Collision1DParams): Required<Collision1DParams> {
  const m1 = Number.isFinite(params.m1) && params.m1 > 0 ? params.m1 : 2;
  const m2 = Number.isFinite(params.m2) && params.m2 > 0 ? params.m2 : 4;
  const v1 = Number.isFinite(params.v1) ? params.v1 : 6;
  const v2 = Number.isFinite(params.v2) ? params.v2 : 0;
  const trackLength =
    Number.isFinite(params.trackLength) && (params.trackLength ?? 0) > 4
      ? params.trackLength!
      : 10;
  const collisionType: CollisionType =
    params.collisionType === 'elastic' ? 'elastic' : 'inelastic';
  return { m1, v1, m2, v2, trackLength, collisionType };
}

export function computeCollision1DMetrics(
  params: Collision1DParams,
): Collision1DMetrics {
  const { m1, v1, m2, v2, collisionType } = sanitizeParams(params);
  const totalMass = m1 + m2;
  const pBefore = m1 * v1 + m2 * v2;
  const u = pBefore / totalMass;

  const v1After =
    collisionType === 'elastic'
      ? ((m1 - m2) * v1 + 2 * m2 * v2) / totalMass
      : u;
  const v2After =
    collisionType === 'elastic'
      ? ((m2 - m1) * v2 + 2 * m1 * v1) / totalMass
      : u;

  const pAfter = m1 * v1After + m2 * v2After;
  const ekBefore = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;
  const ekAfter = 0.5 * m1 * v1After * v1After + 0.5 * m2 * v2After * v2After;
  const ekLoss = Math.max(0, ekBefore - ekAfter);

  return {
    pBefore,
    pAfter,
    u,
    v1After,
    v2After,
    ekBefore,
    ekAfter,
    ekLoss,
    willCollide: v1 > v2 + 1e-6,
  };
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
  const metrics = computeCollision1DMetrics(safe);
  const nextT = state.t + dt;
  const minDist = CART_HALF_WIDTH_M * 2;

  if (!state.collided) {
    const nextX1 = state.x1 + safe.v1 * dt;
    const nextX2 = state.x2 + safe.v2 * dt;

    if (metrics.willCollide && nextX2 - nextX1 <= minDist) {
      const mid = (nextX1 + nextX2) / 2;
      const contactX1 = mid - CART_HALF_WIDTH_M;
      const contactX2 = mid + CART_HALF_WIDTH_M;
      const stoppedAfter =
        safe.collisionType === 'inelastic'
          ? Math.abs(metrics.u) < 1e-6
          : Math.abs(metrics.v1After) < 1e-6 && Math.abs(metrics.v2After) < 1e-6;

      return {
        t: nextT,
        x1: contactX1,
        x2: contactX2,
        collided: true,
        phase: stoppedAfter ? 'stopped' : 'running',
      };
    }

    const outOfBounds =
      nextX1 - CART_HALF_WIDTH_M <= 0 ||
      nextX2 + CART_HALF_WIDTH_M >= safe.trackLength ||
      nextX1 + CART_HALF_WIDTH_M >= safe.trackLength ||
      nextX2 - CART_HALF_WIDTH_M <= 0;

    return {
      t: nextT,
      x1: Math.max(CART_HALF_WIDTH_M, Math.min(safe.trackLength - CART_HALF_WIDTH_M, nextX1)),
      x2: Math.max(CART_HALF_WIDTH_M, Math.min(safe.trackLength - CART_HALF_WIDTH_M, nextX2)),
      collided: false,
      phase: outOfBounds ? 'stopped' : 'running',
    };
  }

  const nextX1 = state.x1 + metrics.v1After * dt;
  const nextX2 = state.x2 + metrics.v2After * dt;

  const hitWall =
    nextX1 - CART_HALF_WIDTH_M <= 0 ||
    nextX2 + CART_HALF_WIDTH_M >= safe.trackLength ||
    nextX1 + CART_HALF_WIDTH_M >= safe.trackLength ||
    nextX2 - CART_HALF_WIDTH_M <= 0;

  if (hitWall) {
    return {
      t: nextT,
      x1: Math.max(CART_HALF_WIDTH_M, Math.min(safe.trackLength - CART_HALF_WIDTH_M * 3, nextX1)),
      x2: Math.max(CART_HALF_WIDTH_M * 3, Math.min(safe.trackLength - CART_HALF_WIDTH_M, nextX2)),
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
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const safe = sanitizeParams(params);
  const metrics = computeCollision1DMetrics(safe);

  const colorM1 = getReadableColor(symbols.m1?.color ?? '#f59e0b', theme);
  const colorM2 = getReadableColor(symbols.m2?.color ?? '#c084fc', theme);
  const colorV1 = getReadableColor(symbols.v1?.color ?? '#22d3ee', theme);
  const colorV2 = getReadableColor(symbols.v2?.color ?? '#fb7185', theme);
  const colorU = getReadableColor(symbols.u?.color ?? '#4ade80', theme);
  const colorP = getReadableColor(symbols.p?.color ?? '#38bdf8', theme);
  const colorEk = getReadableColor(symbols.Ek?.color ?? '#fbbf24', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const padX = 20;
  const trackY = height - 40;
  const trackPx = Math.max(100, width - padX * 2);
  const toX = (xm: number) => padX + (xm / safe.trackLength) * trackPx;

  // Scale ticks
  ctx.save();
  ctx.strokeStyle = palette.grid;
  ctx.fillStyle = palette.axisText;
  ctx.lineWidth = 1;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let xm = 0; xm <= safe.trackLength; xm += 2) {
    const cx = toX(xm);
    ctx.beginPath();
    ctx.moveTo(cx, 48);
    ctx.lineTo(cx, trackY + 6);
    ctx.stroke();
    ctx.fillText(`${xm}`, cx, trackY + 10);
  }
  ctx.restore();

  // Track
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, trackY, width, height - trackY);
  ctx.strokeStyle = palette.axis;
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
    ctx.fillStyle = palette.blockFill;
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

    ctx.fillStyle = palette.wheelFill;
    ctx.strokeStyle = palette.wheelStroke;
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

  const velToPx = (v: number) => Math.min(54, Math.max(16, Math.abs(v) * 5));

  if (!state.collided) {
    if (Math.abs(safe.v1) > 0.05) {
      drawArrow(
        ctx,
        c1.cx,
        c1.top - 10,
        c1.cx + Math.sign(safe.v1) * velToPx(safe.v1),
        c1.top - 10,
        colorV1,
        `v₁ = ${formatRu(safe.v1, 1)}`,
      );
    }
    if (Math.abs(safe.v2) > 0.05) {
      drawArrow(
        ctx,
        c2.cx,
        c2.top - 10,
        c2.cx + Math.sign(safe.v2) * velToPx(safe.v2),
        c2.top - 10,
        colorV2,
        `v₂ = ${formatRu(safe.v2, 1)}`,
      );
    }
  } else if (safe.collisionType === 'inelastic') {
    const midX = (c1.cx + c2.cx) / 2;
    if (Math.abs(metrics.u) < 0.05) {
      ctx.save();
      ctx.fillStyle = colorU;
      ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Стоп! u = 0', midX, c1.top - 12);
      ctx.restore();
    } else {
      drawArrow(
        ctx,
        midX,
        c1.top - 12,
        midX + Math.sign(metrics.u) * Math.min(60, Math.max(18, Math.abs(metrics.u) * 6)),
        c1.top - 12,
        colorU,
        `u = ${formatRu(metrics.u, 1)} м/с`,
      );
    }
  } else {
    if (Math.abs(metrics.v1After) > 0.05) {
      drawArrow(
        ctx,
        c1.cx,
        c1.top - 10,
        c1.cx + Math.sign(metrics.v1After) * velToPx(metrics.v1After),
        c1.top - 10,
        colorV1,
        `v₁' = ${formatRu(metrics.v1After, 1)}`,
      );
    }
    if (Math.abs(metrics.v2After) > 0.05) {
      drawArrow(
        ctx,
        c2.cx,
        c2.top - 10,
        c2.cx + Math.sign(metrics.v2After) * velToPx(metrics.v2After),
        c2.top - 10,
        colorV2,
        `v₂' = ${formatRu(metrics.v2After, 1)}`,
      );
    }
  }

  // Momentum & Kinetic energy bars at top
  ctx.save();
  ctx.font = 'bold 10.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colorP;
  ctx.fillText(
    `p до = ${formatRu(metrics.pBefore, 1)} • p после = ${formatRu(metrics.pAfter, 1)} кг·м/с`,
    12,
    8,
  );
  ctx.fillStyle = colorEk;
  ctx.fillText(
    safe.collisionType === 'elastic'
      ? `Ek до = ${formatRu(metrics.ekBefore, 1)} • Ek после = ${formatRu(metrics.ekAfter, 1)} Дж`
      : `Ek: ${formatRu(metrics.ekBefore, 1)} → ${formatRu(metrics.ekAfter, 1)} Дж (−${formatRu(metrics.ekLoss, 1)})`,
    12,
    25,
  );
  ctx.restore();
}
