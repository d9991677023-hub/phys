import type { Theme } from '../engine/theme';
import type { SimMode, SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export interface ProjectileParams {
  v0: number;
  alphaDeg: number;
  g: number;
  y0?: number;
}

export interface ProjectilePoint {
  x: number;
  y: number;
}

export interface ProjectileMetrics {
  vx0: number;
  vy0: number;
  flightTime: number;
  range: number;
  maxHeight: number;
}

export type ProjectilePhase = 'idle' | 'running' | 'landed';

export interface ProjectileState {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: ProjectilePhase;
  trail: ProjectilePoint[];
}

export type ProjectileComparisonStatus = 'hit' | 'undershoot' | 'overshoot';

export interface ProjectileComparison {
  actual: number;
  target: number;
  delta: number;
  status: ProjectileComparisonStatus;
}

export interface DrawProjectileOptions {
  params: ProjectileParams;
  state: ProjectileState;
  symbols: Record<string, SymbolDef>;
  mode?: SimMode;
  targetDistance?: number | null;
  comparisonTolerance?: number;
  theme?: Theme;
}

const DEFAULT_COLORS = {
  v: '#f8fafc',
  vx: '#38bdf8',
  vy: '#34d399',
  trail: '#fbbf24',
  preview: 'rgba(148, 163, 184, 0.5)',
  target: '#fb7185',
  hit: '#34d399',
  grid: 'rgba(51, 65, 85, 0.55)',
  axis: '#64748b',
  axisText: '#94a3b8',
  ground: '#334155',
};

function sanitizeParams(params: ProjectileParams): Required<ProjectileParams> {
  const v0 = Number.isFinite(params.v0) ? Math.max(0, params.v0) : 0;
  const alphaDeg = Number.isFinite(params.alphaDeg)
    ? Math.max(0, Math.min(90, params.alphaDeg))
    : 45;
  const g = Number.isFinite(params.g) && params.g > 0 ? params.g : 9.81;
  const y0 = Number.isFinite(params.y0) ? Math.max(0, params.y0 ?? 0) : 0;
  return { v0, alphaDeg, g, y0 };
}

export function computeProjectileMetrics(
  params: ProjectileParams,
): ProjectileMetrics {
  const { v0, alphaDeg, g, y0 } = sanitizeParams(params);
  const rad = (alphaDeg * Math.PI) / 180;
  const vx0 = v0 * Math.cos(rad);
  const vy0 = v0 * Math.sin(rad);

  const discriminant = vy0 * vy0 + 2 * g * y0;
  const flightTime = (vy0 + Math.sqrt(Math.max(0, discriminant))) / g;
  const range = vx0 * flightTime;
  const maxHeight = y0 + (vy0 * vy0) / (2 * g);

  return { vx0, vy0, flightTime, range, maxHeight };
}

export function createInitialProjectileState(
  params: ProjectileParams,
): ProjectileState {
  const { y0 } = sanitizeParams(params);
  const metrics = computeProjectileMetrics(params);

  return {
    t: 0,
    x: 0,
    y: y0,
    vx: metrics.vx0,
    vy: metrics.vy0,
    phase: 'idle',
    trail: [{ x: 0, y: y0 }],
  };
}

export function stepProjectileState(
  state: ProjectileState,
  params: ProjectileParams,
  rawDt: number,
): ProjectileState {
  if (state.phase === 'landed') {
    return state;
  }

  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }

  const { g, y0 } = sanitizeParams(params);
  const metrics = computeProjectileMetrics(params);
  const nextT = state.t + dt;

  if (metrics.flightTime <= 0 || nextT >= metrics.flightTime) {
    const landingPoint: ProjectilePoint = { x: metrics.range, y: 0 };
    const last = state.trail[state.trail.length - 1];
    const shouldAppend =
      !last ||
      Math.hypot(landingPoint.x - last.x, landingPoint.y - last.y) > 0.05;

    return {
      t: metrics.flightTime,
      x: metrics.range,
      y: 0,
      vx: metrics.vx0,
      vy: metrics.vy0 - g * metrics.flightTime,
      phase: 'landed',
      trail: shouldAppend ? [...state.trail, landingPoint] : state.trail,
    };
  }

  const x = metrics.vx0 * nextT;
  const y = Math.max(0, y0 + metrics.vy0 * nextT - 0.5 * g * nextT * nextT);
  const vy = metrics.vy0 - g * nextT;

  const last = state.trail[state.trail.length - 1];
  const shouldAppend = !last || Math.hypot(x - last.x, y - last.y) >= 0.35;

  return {
    t: nextT,
    x,
    y,
    vx: metrics.vx0,
    vy,
    phase: 'running',
    trail: shouldAppend ? [...state.trail, { x, y }] : state.trail,
  };
}

export function samplePreviewTrajectory(
  params: ProjectileParams,
  steps = 48,
): ProjectilePoint[] {
  const { g, y0 } = sanitizeParams(params);
  const metrics = computeProjectileMetrics(params);
  const safeSteps = Math.max(4, steps);

  if (metrics.flightTime <= 0) {
    return [{ x: 0, y: y0 }];
  }

  const points: ProjectilePoint[] = [];
  for (let i = 0; i <= safeSteps; i += 1) {
    const t = (metrics.flightTime * i) / safeSteps;
    const x = metrics.vx0 * t;
    const y = Math.max(0, y0 + metrics.vy0 * t - 0.5 * g * t * t);
    points.push({ x, y });
  }

  return points;
}

export function compareTargetDistance(
  actualDistance: number,
  targetDistance: number,
  toleranceMeters = 1.5,
): ProjectileComparison {
  const delta = targetDistance - actualDistance;
  let status: ProjectileComparisonStatus = 'hit';

  if (Math.abs(delta) > toleranceMeters) {
    status = delta > 0 ? 'undershoot' : 'overshoot';
  }

  return {
    actual: actualDistance,
    target: targetDistance,
    delta,
    status,
  };
}

export function chooseGridStep(maxMeters: number): number {
  const safeMax = Math.max(1, maxMeters);
  const candidates = [1, 2, 5, 10, 20, 50, 100];
  const targetStep = safeMax / 5;

  for (const step of candidates) {
    if (step >= targetStep) {
      return step;
    }
  }

  return Math.ceil(targetStep / 50) * 50;
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) {
    return;
  }

  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(8, Math.max(5, len * 0.28));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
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
  ctx.restore();
}

export function drawProjectileScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawProjectileOptions,
): void {
  const {
    params,
    state,
    symbols,
    mode = 'explore',
    targetDistance = null,
    comparisonTolerance = 2,
    theme = 'dark',
  } = options;

  const palette = getCanvasPalette(theme);
  const safeParams = sanitizeParams(params);
  const metrics = computeProjectileMetrics(safeParams);

  const colorV = symbols.v0?.color
    ? getReadableColor(symbols.v0.color, theme)
    : symbols.v?.color
      ? getReadableColor(symbols.v.color, theme)
      : palette.text;
  const colorVx = getReadableColor(symbols.vx?.color ?? DEFAULT_COLORS.vx, theme);
  const colorVy = getReadableColor(symbols.vy?.color ?? DEFAULT_COLORS.vy, theme);
  const colorTrail = getReadableColor(symbols.L?.color ?? DEFAULT_COLORS.trail, theme);

  const padLeft = 36;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 34;

  const plotWidth = Math.max(40, width - padLeft - padRight);
  const plotHeight = Math.max(40, height - padTop - padBottom);

  const hasTarget =
    mode === 'compare_target_distance' &&
    typeof targetDistance === 'number' &&
    Number.isFinite(targetDistance) &&
    targetDistance >= 0;

  const maxDataX = Math.max(
    20,
    metrics.range * 1.12,
    hasTarget ? targetDistance * 1.18 : 0,
  );
  const maxDataY = Math.max(12, metrics.maxHeight * 1.28);

  const scale = Math.min(plotWidth / maxDataX, plotHeight / maxDataY);
  const originX = padLeft;
  const originY = height - padBottom;

  const toCanvasX = (xm: number) => originX + xm * scale;
  const toCanvasY = (ym: number) => originY - ym * scale;

  const visibleMaxX = plotWidth / scale;
  const visibleMaxY = plotHeight / scale;
  const gridStep = chooseGridStep(Math.max(visibleMaxX, visibleMaxY));

  ctx.clearRect(0, 0, width, height);

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Metric grid
  ctx.save();
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.fillStyle = palette.axisText;
  ctx.font = '10px system-ui, -apple-system, sans-serif';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let xm = 0; xm <= visibleMaxX; xm += gridStep) {
    const cx = toCanvasX(xm);
    ctx.beginPath();
    ctx.moveTo(cx, padTop);
    ctx.lineTo(cx, originY);
    ctx.stroke();

    if (xm > 0) {
      ctx.fillText(`${xm}`, cx, originY + 6);
    }
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let ym = 0; ym <= visibleMaxY; ym += gridStep) {
    const cy = toCanvasY(ym);
    ctx.beginPath();
    ctx.moveTo(originX, cy);
    ctx.lineTo(width - padRight, cy);
    ctx.stroke();

    ctx.fillText(`${ym}`, originX - 6, cy);
  }
  ctx.restore();

  // Axes and ground
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, originY, width, height - originY);

  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.moveTo(originX, padTop - 4);
  ctx.lineTo(originX, originY);
  ctx.lineTo(width - padRight + 4, originY);
  ctx.stroke();

  ctx.fillStyle = palette.axisText;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('x, м', width - padRight, originY + 18);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('y, м', originX + 5, padTop - 16);
  ctx.restore();

  // Preview dashed trajectory (hidden in compare mode before launch)
  const shouldShowPreview =
    mode !== 'compare_target_distance' || state.phase !== 'idle';

  if (shouldShowPreview) {
    const previewPoints = samplePreviewTrajectory(safeParams, 48);
    if (previewPoints.length > 1) {
      ctx.save();
      ctx.strokeStyle = palette.preview;
      ctx.lineWidth = 1.75;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(
        toCanvasX(previewPoints[0]!.x),
        toCanvasY(previewPoints[0]!.y),
      );
      for (let i = 1; i < previewPoints.length; i += 1) {
        ctx.lineTo(
          toCanvasX(previewPoints[i]!.x),
          toCanvasY(previewPoints[i]!.y),
        );
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // Target distance flag in compare_target_distance mode
  if (hasTarget) {
    const flagX = toCanvasX(targetDistance);
    const flagTopY = originY - 38;
    const comparison =
      state.phase === 'landed'
        ? compareTargetDistance(
            state.x,
            targetDistance,
            comparisonTolerance,
          )
        : null;
    const flagColor =
      comparison?.status === 'hit' ? DEFAULT_COLORS.hit : DEFAULT_COLORS.target;

    // Difference segment after landing
    if (comparison && Math.abs(comparison.delta) > 0.2) {
      const landX = toCanvasX(state.x);
      ctx.save();
      ctx.strokeStyle = flagColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(landX, originY - 2);
      ctx.lineTo(flagX, originY - 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = flagColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(flagX, originY);
    ctx.lineTo(flagX, flagTopY);
    ctx.stroke();

    ctx.fillStyle = flagColor;
    ctx.beginPath();
    ctx.moveTo(flagX, flagTopY);
    ctx.lineTo(flagX + 14, flagTopY + 6);
    ctx.lineTo(flagX, flagTopY + 12);
    ctx.closePath();
    ctx.fill();

    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const label = `${Number(targetDistance.toFixed(1)).toString().replace('.', ',')} м`;
    ctx.fillText(label, flagX, flagTopY - 3);
    ctx.restore();
  }

  // Active flight trail
  if (state.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = colorTrail;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(toCanvasX(state.trail[0]!.x), toCanvasY(state.trail[0]!.y));
    for (let i = 1; i < state.trail.length; i += 1) {
      ctx.lineTo(toCanvasX(state.trail[i]!.x), toCanvasY(state.trail[i]!.y));
    }
    ctx.stroke();
    ctx.restore();
  }

  // Projectile body
  const bodyX = toCanvasX(state.x);
  const bodyY = toCanvasY(state.y);

  // Velocity vector and its projections vx, vy
  const vecScale = 2.2;
  const maxVecPx = 56;
  const rawLen = Math.hypot(state.vx, state.vy) * vecScale;
  const factor = rawLen > maxVecPx && rawLen > 0 ? maxVecPx / rawLen : 1;
  const dvx = state.vx * vecScale * factor;
  const dvy = -state.vy * vecScale * factor;

  if (Math.hypot(dvx, dvy) >= 4) {
    const tipX = bodyX + dvx;
    const tipY = bodyY + dvy;

    // Dashed projection guides
    ctx.save();
    ctx.strokeStyle = palette.gridMinor;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(bodyX + dvx, bodyY);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bodyX, bodyY + dvy);
    ctx.stroke();
    ctx.restore();

    drawArrow(ctx, bodyX, bodyY, bodyX + dvx, bodyY, colorVx, 2);
    drawArrow(ctx, bodyX, bodyY, bodyX, bodyY + dvy, colorVy, 2);
    drawArrow(ctx, bodyX, bodyY, tipX, tipY, colorV, 2.2);

    ctx.save();
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    if (Math.abs(dvx) >= 12) {
      ctx.fillStyle = colorVx;
      ctx.textAlign = 'center';
      ctx.textBaseline = dvy <= 0 ? 'top' : 'bottom';
      ctx.fillText('vx', bodyX + dvx / 2, bodyY + (dvy <= 0 ? 5 : -5));
    }
    if (Math.abs(dvy) >= 12) {
      ctx.fillStyle = colorVy;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('vy', bodyX - 6, bodyY + dvy / 2);
    }
    ctx.restore();
  }

  // Body circle
  ctx.save();
  ctx.fillStyle = colorTrail;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(bodyX, bodyY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Launch range badge after landing in explore mode
  if (mode === 'explore' && state.phase === 'landed') {
    const landX = toCanvasX(state.x);
    ctx.save();
    ctx.fillStyle = colorTrail;
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      `L = ${state.x.toFixed(1).replace('.', ',')} м`,
      Math.min(width - 28, Math.max(originX + 28, landX)),
      originY - 12,
    );
    ctx.restore();
  }
}
