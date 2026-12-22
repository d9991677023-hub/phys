import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export interface VectorProjParams {
  A: number;
  alpha: number;
  maxA?: number;
}

export interface VectorProjectionResult {
  A: number;
  alphaDeg: number;
  alphaRad: number;
  Ax: number;
  Ay: number;
}

export interface DrawVectorProjOptions {
  params: VectorProjParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const DEFAULT_COLORS = {
  A: '#38bdf8',
  Ax: '#34d399',
  Ay: '#fbbf24',
  alpha: '#c084fc',
  grid: 'rgba(51, 65, 85, 0.45)',
  axis: '#64748b',
  text: '#94a3b8',
};

function formatRu(value: number, digits = 1): string {
  const fixed = Math.abs(value) < 0.005 ? 0 : value;
  return fixed.toFixed(digits).replace('.', ',');
}

export function computeVectorProjection(
  params: VectorProjParams,
): VectorProjectionResult {
  const A = Number.isFinite(params.A) ? Math.max(0, params.A) : 0;
  const alphaDeg = Number.isFinite(params.alpha) ? params.alpha : 0;
  const alphaRad = (alphaDeg * Math.PI) / 180;
  const Ax = A * Math.cos(alphaRad);
  const Ay = A * Math.sin(alphaRad);

  return { A, alphaDeg, alphaRad, Ax, Ay };
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(
    x - size * Math.cos(angle - Math.PI / 7),
    y - size * Math.sin(angle - Math.PI / 7),
  );
  ctx.lineTo(
    x - size * Math.cos(angle + Math.PI / 7),
    y - size * Math.sin(angle + Math.PI / 7),
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawVectorProjScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawVectorProjOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const proj = computeVectorProjection(params);
  const maxVal =
    Number.isFinite(params.maxA) && (params.maxA ?? 0) > 0
      ? params.maxA!
      : Math.max(10, Math.ceil(proj.A / 2) * 2);

  const colorA = getReadableColor(symbols.A?.color ?? DEFAULT_COLORS.A, theme);
  const colorAx = getReadableColor(symbols.Ax?.color ?? DEFAULT_COLORS.Ax, theme);
  const colorAy = getReadableColor(symbols.Ay?.color ?? DEFAULT_COLORS.Ay, theme);
  const colorAlpha = getReadableColor(symbols.alpha?.color ?? DEFAULT_COLORS.alpha, theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const normAlpha = ((proj.alphaDeg % 360) + 360) % 360;
  const firstQuadrantOnly = normAlpha >= 0 && normAlpha <= 90;

  const padLeft = 36;
  const padRight = 26;
  const padTop = 36;
  const padBottom = 34;
  const plotW = Math.max(80, width - padLeft - padRight);
  const plotH = Math.max(80, height - padTop - padBottom);

  let originX: number;
  let originY: number;
  let unitPx: number;
  let gridMinX: number;
  let gridMaxX: number;
  let gridMinY: number;
  let gridMaxY: number;

  if (firstQuadrantOnly) {
    unitPx = Math.min(plotW / maxVal, plotH / maxVal);
    originX = padLeft + (plotW - maxVal * unitPx) / 2;
    originY = height - padBottom - (plotH - maxVal * unitPx) / 2;
    gridMinX = 0;
    gridMaxX = maxVal;
    gridMinY = 0;
    gridMaxY = maxVal;
  } else {
    unitPx = Math.min(plotW / (maxVal * 2), plotH / (maxVal * 2));
    originX = padLeft + plotW / 2;
    originY = padTop + plotH / 2;
    gridMinX = -maxVal;
    gridMaxX = maxVal;
    gridMinY = -maxVal;
    gridMaxY = maxVal;
  }

  const toCanvasX = (x: number) => originX + x * unitPx;
  const toCanvasY = (y: number) => originY - y * unitPx;

  const gridStep =
    maxVal <= 6 ? 1 : maxVal <= 12 ? 2 : maxVal <= 25 ? 5 : 10;

  // Grid
  ctx.save();
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  for (let gx = gridMinX; gx <= gridMaxX; gx += gridStep) {
    const cx = toCanvasX(gx);
    ctx.beginPath();
    ctx.moveTo(cx, toCanvasY(gridMinY));
    ctx.lineTo(cx, toCanvasY(gridMaxY));
    ctx.stroke();
  }
  for (let gy = gridMinY; gy <= gridMaxY; gy += gridStep) {
    const cy = toCanvasY(gy);
    ctx.beginPath();
    ctx.moveTo(toCanvasX(gridMinX), cy);
    ctx.lineTo(toCanvasX(gridMaxX), cy);
    ctx.stroke();
  }
  ctx.restore();

  // Axes
  const xAxisLeft = toCanvasX(gridMinX) - (firstQuadrantOnly ? 4 : 8);
  const xAxisRight = toCanvasX(gridMaxX) + 12;
  const yAxisBottom = toCanvasY(gridMinY) + (firstQuadrantOnly ? 4 : 8);
  const yAxisTop = toCanvasY(gridMaxY) - 12;

  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(xAxisLeft, originY);
  ctx.lineTo(xAxisRight, originY);
  ctx.moveTo(originX, yAxisBottom);
  ctx.lineTo(originX, yAxisTop);
  ctx.stroke();
  ctx.restore();

  drawArrowHead(ctx, xAxisRight, originY, 0, 7, palette.axis);
  drawArrowHead(ctx, originX, yAxisTop, -Math.PI / 2, 7, palette.axis);

  // Axis labels & ticks
  ctx.save();
  ctx.fillStyle = palette.axisText;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let gx = gridMinX; gx <= gridMaxX; gx += gridStep) {
    if (gx === 0) {
      continue;
    }
    if (!firstQuadrantOnly && Math.abs(gx) % (gridStep * 2) !== 0) {
      continue;
    }
    ctx.fillText(String(gx), toCanvasX(gx), originY + 5);
  }
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let gy = gridMinY; gy <= gridMaxY; gy += gridStep) {
    if (gy === 0) {
      continue;
    }
    if (!firstQuadrantOnly && Math.abs(gy) % (gridStep * 2) !== 0) {
      continue;
    }
    ctx.fillText(String(gy), originX - 6, toCanvasY(gy));
  }
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('x', xAxisRight + 4, originY);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('y', originX, yAxisTop - 3);
  ctx.restore();

  const tipX = toCanvasX(proj.Ax);
  const tipY = toCanvasY(proj.Ay);
  const projXEnd = tipX;
  const projYEnd = tipY;

  // Dashed perpendicular drop lines
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = colorAy;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(projXEnd, originY);
  ctx.stroke();

  ctx.strokeStyle = colorAx;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(originX, projYEnd);
  ctx.stroke();
  ctx.restore();

  // Right-angle markers
  const marker = 6;
  if (Math.abs(tipX - originX) > marker * 2.5 && Math.abs(tipY - originY) > marker * 2.5) {
    const sx = proj.Ax >= 0 ? -1 : 1;
    const sy = proj.Ay >= 0 ? -1 : 1;
    ctx.save();
    ctx.strokeStyle = palette.gridMinor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tipX + sx * marker, originY);
    ctx.lineTo(tipX + sx * marker, originY + sy * marker);
    ctx.lineTo(tipX, originY + sy * marker);
    ctx.moveTo(originX, tipY - sy * marker);
    ctx.lineTo(originX - sx * marker, tipY - sy * marker);
    ctx.lineTo(originX - sx * marker, tipY);
    ctx.stroke();
    ctx.restore();
  }

  // Projection segments on axes
  if (Math.abs(tipX - originX) > 2) {
    ctx.save();
    ctx.strokeStyle = colorAx;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(projXEnd, originY);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = colorAx;
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = proj.Ay >= 0 ? 'top' : 'bottom';
    const labelY = proj.Ay >= 0 ? originY + 18 : originY - 12;
    ctx.fillText(`Ax = ${formatRu(proj.Ax)}`, (originX + projXEnd) / 2, labelY);
    ctx.restore();
  }

  if (Math.abs(tipY - originY) > 2) {
    ctx.save();
    ctx.strokeStyle = colorAy;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX, projYEnd);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = colorAy;
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    const labelOnLeft = firstQuadrantOnly || proj.Ax < 0;
    ctx.textAlign = labelOnLeft ? 'left' : 'right';
    ctx.textBaseline = 'middle';
    const labelX = labelOnLeft ? originX + 7 : originX - 7;
    ctx.fillText(`Ay = ${formatRu(proj.Ay)}`, labelX, (originY + projYEnd) / 2);
    ctx.restore();
  }

  // Angle arc
  const vecLenPx = Math.hypot(tipX - originX, tipY - originY);
  if (vecLenPx > 24 && Math.abs(proj.alphaDeg) > 0.5) {
    const arcRadius = Math.min(34, Math.max(18, vecLenPx * 0.28));
    const endAngle = -proj.alphaRad;
    ctx.save();
    ctx.strokeStyle = colorAlpha;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(originX, originY, arcRadius, 0, endAngle, proj.alphaRad > 0);
    ctx.stroke();

    const midAngle = -proj.alphaRad / 2;
    ctx.fillStyle = colorAlpha;
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `α`,
      originX + (arcRadius + 10) * Math.cos(midAngle),
      originY + (arcRadius + 10) * Math.sin(midAngle),
    );
    ctx.restore();
  }

  // Main vector arrow A
  if (vecLenPx > 2) {
    ctx.save();
    ctx.strokeStyle = colorA;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.restore();

    const canvasAngle = Math.atan2(tipY - originY, tipX - originX);
    drawArrowHead(ctx, tipX, tipY, canvasAngle, 10, colorA);

    // Label A near tip
    ctx.save();
    ctx.fillStyle = colorA;
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    const labelOffsetX = proj.Ax >= 0 ? 8 : -8;
    const labelOffsetY = proj.Ay >= 0 ? -8 : 12;
    const lx = Math.min(width - 42, Math.max(42, tipX + labelOffsetX));
    const ly = Math.min(height - 14, Math.max(26, tipY + labelOffsetY));
    ctx.textAlign = proj.Ax >= 0 ? 'left' : 'right';
    if (tipX + 54 > width) {
      ctx.textAlign = 'right';
    }
    ctx.textBaseline = 'middle';
    ctx.fillText(`A = ${formatRu(proj.A, 1)}`, lx, ly);
    ctx.restore();
  }

  // Top telemetry bar
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = colorAlpha;
  ctx.fillText(`α = ${formatRu(proj.alphaDeg, 0)}°`, 12, 10);

  ctx.textAlign = 'right';
  ctx.fillStyle = colorAx;
  ctx.fillText(`Ax = ${formatRu(proj.Ax)}`, width - 86, 10);
  ctx.fillStyle = colorAy;
  ctx.fillText(`Ay = ${formatRu(proj.Ay)}`, width - 12, 10);
  ctx.restore();
}
