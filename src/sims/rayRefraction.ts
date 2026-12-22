import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export interface RayRefractionParams {
  n1: number; // upper medium refractive index
  n2: number; // lower medium refractive index
  alpha: number; // incidence angle in degrees (0..85)
}

export interface RefractionMetrics {
  n1: number;
  n2: number;
  alphaDeg: number;
  gammaDeg: number; // reflection angle == alpha
  betaDeg: number | null; // refraction angle, null on TIR
  isTIR: boolean;
  criticalAngleDeg: number | null; // defined only when n1 > n2
}

export interface DrawRayRefractionOptions {
  params: RayRefractionParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function formatRu(value: number, digits = 1): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computeRefractionMetrics(
  params: RayRefractionParams,
): RefractionMetrics {
  const n1 = Number.isFinite(params.n1) ? Math.max(1, params.n1) : 1.5;
  const n2 = Number.isFinite(params.n2) ? Math.max(1, params.n2) : 1.0;
  const alphaDeg = Number.isFinite(params.alpha)
    ? Math.max(0, Math.min(85, params.alpha))
    : 30;
  const alphaRad = (alphaDeg * Math.PI) / 180;
  const sinBeta = (n1 / n2) * Math.sin(alphaRad);
  const isTIR = n1 > n2 && sinBeta >= 1 - 1e-6;
  const betaDeg = isTIR
    ? null
    : (Math.asin(Math.max(-1, Math.min(1, sinBeta))) * 180) / Math.PI;
  const criticalAngleDeg =
    n1 > n2 ? (Math.asin(Math.min(1, n2 / n1)) * 180) / Math.PI : null;

  return {
    n1,
    n2,
    alphaDeg,
    gammaDeg: alphaDeg,
    betaDeg,
    isTIR,
    criticalAngleDeg,
  };
}

function drawRayWithArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2.2,
): void {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.moveTo(mx - ux * 6 - uy * 3.8, my - uy * 6 + ux * 3.8);
  ctx.lineTo(mx, my);
  ctx.lineTo(mx - ux * 6 + uy * 3.8, my - uy * 6 - ux * 3.8);
  ctx.stroke();
  ctx.restore();
}

function drawAngleArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startRad: number,
  endRad: number,
  color: string,
): void {
  const steps = 16;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const a = startRad + ((endRad - startRad) * i) / steps;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawRayRefractionScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawRayRefractionOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeRefractionMetrics(params);

  const incColor = getReadableColor(symbols.alpha?.color ?? '#fbbf24', theme);
  const refColor = getReadableColor(symbols.gamma?.color ?? '#fb7185', theme);
  const refrColor = getReadableColor(symbols.beta?.color ?? '#22d3ee', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const cx = Math.floor(width * 0.5);
  const cy = Math.floor(height * 0.52);

  // Medium background tints proportional to refractive index n
  const tintFor = (n: number) => {
    const alpha = Math.max(0.03, Math.min(0.24, (n - 1) * 0.18));
    return theme === 'light'
      ? `rgba(14, 165, 233, ${alpha.toFixed(3)})`
      : `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
  };

  ctx.save();
  ctx.fillStyle = tintFor(metrics.n1);
  ctx.fillRect(0, 26, width, cy - 26);
  ctx.fillStyle = tintFor(metrics.n2);
  ctx.fillRect(0, cy, width, height - cy);

  // Interface line (glows amber/rose on TIR)
  ctx.strokeStyle = metrics.isTIR ? refColor : palette.axis;
  ctx.lineWidth = metrics.isTIR ? 2.6 : 1.6;
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(width, cy);
  ctx.stroke();

  // Normal dashed line
  ctx.strokeStyle = palette.gridMinor;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(cx, 28);
  ctx.lineTo(cx, height - 18);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Rays
  const rayLen = Math.min(width * 0.44, height * 0.42);
  const aRad = (metrics.alphaDeg * Math.PI) / 180;
  const incX = cx - Math.sin(aRad) * rayLen;
  const incY = cy - Math.cos(aRad) * rayLen;
  const reflX = cx + Math.sin(aRad) * rayLen;
  const reflY = cy - Math.cos(aRad) * rayLen;

  drawRayWithArrow(ctx, incX, incY, cx, cy, incColor, 2.3);
  drawRayWithArrow(ctx, cx, cy, reflX, reflY, refColor, metrics.isTIR ? 2.8 : 1.7);

  // Angle arcs for incidence (α) and reflection (γ)
  if (metrics.alphaDeg >= 4) {
    drawAngleArc(ctx, cx, cy, 28, -Math.PI / 2 - aRad, -Math.PI / 2, incColor);
    drawAngleArc(ctx, cx, cy, 24, -Math.PI / 2, -Math.PI / 2 + aRad, refColor);
  }

  // Refracted ray (if not TIR)
  if (!metrics.isTIR && metrics.betaDeg !== null) {
    const bRad = (metrics.betaDeg * Math.PI) / 180;
    const refrX = cx + Math.sin(bRad) * rayLen;
    const refrY = cy + Math.cos(bRad) * rayLen;
    drawRayWithArrow(ctx, cx, cy, refrX, refrY, refrColor, 2.3);
    if (metrics.betaDeg >= 4) {
      drawAngleArc(ctx, cx, cy, 28, Math.PI / 2 - bRad, Math.PI / 2, refrColor);
    }
  }

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = incColor;
  ctx.fillText(`α = ${formatRu(metrics.alphaDeg, 0)}°`, 12, 8);

  ctx.textAlign = 'center';
  if (metrics.criticalAngleDeg !== null) {
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(`α₀ = ${formatRu(metrics.criticalAngleDeg, 1)}°`, width * 0.5, 8);
  }

  ctx.textAlign = 'right';
  if (metrics.isTIR) {
    ctx.fillStyle = refColor;
    ctx.fillText('ПВО (100% отр.)', width - 12, 8);
  } else {
    ctx.fillStyle = refrColor;
    ctx.fillText(`β = ${formatRu(metrics.betaDeg ?? 0, 1)}°`, width - 12, 8);
  }

  // Medium labels
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`Среда 1: n₁ = ${formatRu(metrics.n1, 2)}`, 10, 32);
  ctx.textBaseline = 'bottom';
  ctx.fillText(`Среда 2: n₂ = ${formatRu(metrics.n2, 2)}`, 10, height - 8);

  if (metrics.isTIR) {
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = refColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('Полное внутреннее отражение!', cx, cy + 20);
  }
  ctx.restore();
}