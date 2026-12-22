import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export interface ShadowOpticsParams {
  source_size: number; // light source diameter in m (0 = point source)
  x_obj: number; // distance from source to obstacle in m
  h_obj?: number; // obstacle height in m (default 1.0)
  L?: number; // distance from source to screen in m (default 4.0)
}

export interface ShadowMetrics {
  sourceSize: number;
  xObj: number;
  hObj: number;
  L: number;
  yTT: number; // top-source -> top-obstacle on screen
  yBT: number; // bottom-source -> top-obstacle on screen
  yTB: number; // top-source -> bottom-obstacle on screen
  yBB: number; // bottom-source -> bottom-obstacle on screen
  umbraH: number; // full shadow height on screen (m)
  penumbraH: number; // total penumbra height (top + bottom bands) on screen (m)
  totalShadowH: number; // full outer span on screen (m)
}

export interface DrawShadowOpticsOptions {
  params: ShadowOpticsParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function formatRu(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computeShadowMetrics(params: ShadowOpticsParams): ShadowMetrics {
  const sourceSize = Number.isFinite(params.source_size)
    ? Math.max(0, Math.min(1.5, params.source_size))
    : 0.4;
  const L = Number.isFinite(params.L) ? Math.max(2, params.L!) : 4.0;
  const xObj = Number.isFinite(params.x_obj)
    ? Math.max(0.5, Math.min(L - 0.5, params.x_obj))
    : 1.5;
  const hObj = Number.isFinite(params.h_obj) ? Math.max(0.2, params.h_obj!) : 1.0;

  const sHalf = sourceSize / 2;
  const oHalf = hObj / 2;
  const ratio = L / xObj;

  // Linear projection of extreme rays onto screen x = L
  const yTT = sHalf + (oHalf - sHalf) * ratio;
  const yBT = -sHalf + (oHalf + sHalf) * ratio;
  const yTB = sHalf + (-oHalf - sHalf) * ratio;
  const yBB = -sHalf + (-oHalf + sHalf) * ratio;

  const umbraH = Math.max(0, yTT - yBB);
  const outerTop = Math.max(yTT, yBT);
  const outerBot = Math.min(yTB, yBB);
  const totalShadowH = Math.max(0, outerTop - outerBot);
  const penumbraH = sourceSize <= 0.001 ? 0 : Math.max(0, totalShadowH - umbraH);

  return {
    sourceSize,
    xObj,
    hObj,
    L,
    yTT,
    yBT,
    yTB,
    yBB,
    umbraH,
    penumbraH,
    totalShadowH,
  };
}

export function drawShadowOpticsScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawShadowOpticsOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeShadowMetrics(params);

  const rayColor = getReadableColor(symbols.L?.color ?? '#fbbf24', theme);
  const objColor = getReadableColor(symbols.h?.color ?? '#38bdf8', theme);
  const umbraColor = theme === 'light' ? '#0f172a' : '#020617';
  const umbraBorder = getReadableColor('#c084fc', theme);
  const penumbraFill =
    theme === 'light' ? 'rgba(71, 85, 105, 0.36)' : 'rgba(148, 163, 184, 0.32)';

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = rayColor;
  ctx.fillText(
    metrics.sourceSize <= 0.001
      ? 'Точечный источник'
      : `Источник d = ${formatRu(metrics.sourceSize, 1)} м`,
    12,
    9,
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.text;
  ctx.fillText(
    `Тень: ${formatRu(metrics.umbraH, 2)} м · Полут.: ${formatRu(metrics.penumbraH, 2)} м`,
    width - 12,
    9,
  );
  ctx.restore();

  // Coordinate mapping
  const srcX = 28;
  const scrX = width - 34;
  const spanX = Math.max(140, scrX - srcX);
  const toX = (m: number) => srcX + (m / metrics.L) * spanX;
  const centerY = Math.floor(height * 0.54);
  const maxYWorld = 2.6;
  const scaleY = (height - 72) / (2 * maxYWorld);
  const toY = (m: number) => centerY - m * scaleY;

  const objX = toX(metrics.xObj);
  const sTopY = toY(metrics.sourceSize / 2);
  const sBotY = toY(-metrics.sourceSize / 2);
  const oTopY = toY(metrics.hObj / 2);
  const oBotY = toY(-metrics.hObj / 2);

  const clampedY = (m: number) => Math.max(28, Math.min(height - 26, toY(m)));

  // Optical axis dashed
  ctx.save();
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(srcX, centerY);
  ctx.lineTo(scrX, centerY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Projection screen background (lit area)
  const scrTopY = 30;
  const scrBotY = height - 28;
  ctx.save();
  ctx.fillStyle =
    theme === 'light' ? 'rgba(251, 191, 36, 0.28)' : 'rgba(251, 191, 36, 0.22)';
  ctx.beginPath();
  ctx.rect(scrX - 4, scrTopY, 10, scrBotY - scrTopY);
  ctx.fill();

  // Penumbra band on screen
  if (metrics.penumbraH > 0.01) {
    const outerTopY = clampedY(Math.max(metrics.yTT, metrics.yBT));
    const outerBotY = clampedY(Math.min(metrics.yTB, metrics.yBB));
    ctx.fillStyle = penumbraFill;
    ctx.beginPath();
    ctx.rect(scrX - 4, outerTopY, 10, Math.max(0, outerBotY - outerTopY));
    ctx.fill();
  }

  // Umbra (full shadow) band on screen
  if (metrics.umbraH > 0.01) {
    const uTopY = clampedY(metrics.yTT);
    const uBotY = clampedY(metrics.yBB);
    ctx.fillStyle = umbraColor;
    ctx.strokeStyle = umbraBorder;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.rect(scrX - 4, uTopY, 10, Math.max(0, uBotY - uTopY));
    ctx.fill();
    ctx.stroke();
  }

  // Screen frame outline
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.rect(scrX - 4, scrTopY, 10, scrBotY - scrTopY);
  ctx.stroke();
  ctx.restore();

  // Extreme light rays
  const drawRay = (y0: number, y1: number, dashed = false) => {
    ctx.save();
    ctx.strokeStyle = rayColor;
    ctx.globalAlpha = dashed ? 0.55 : 0.9;
    ctx.lineWidth = dashed ? 1.1 : 1.5;
    if (dashed) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(srcX, y0);
    ctx.lineTo(scrX - 4, y1);
    ctx.stroke();
    ctx.restore();
  };

  drawRay(sTopY, toY(metrics.yTT), false);
  drawRay(sBotY, toY(metrics.yBB), false);
  if (metrics.sourceSize > 0.01) {
    drawRay(sBotY, toY(metrics.yBT), true);
    drawRay(sTopY, toY(metrics.yTB), true);
  }

  // Opaque obstacle bar
  ctx.save();
  ctx.fillStyle = palette.blockStroke;
  ctx.strokeStyle = objColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.rect(objX - 4, oTopY, 8, oBotY - oTopY);
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = objColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`h = ${formatRu(metrics.hObj, 1)} м`, objX, oTopY - 4);
  ctx.restore();

  // Light source (point or glowing vertical disc)
  ctx.save();
  ctx.fillStyle = rayColor;
  if (metrics.sourceSize <= 0.01) {
    ctx.beginPath();
    ctx.arc(srcX, centerY, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.rect(srcX - 5, sTopY, 10, Math.max(8, sBotY - sTopY));
    ctx.fill();
  }
  ctx.restore();

  // Distance labels at bottom
  ctx.save();
  const baseY = height - 10;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`l = ${formatRu(metrics.xObj, 1)} м`, (srcX + objX) / 2, baseY);
  ctx.fillText(`L = ${formatRu(metrics.L, 1)} м`, (srcX + scrX) / 2, baseY + 2);

  // Screen label
  ctx.textAlign = 'right';
  ctx.fillStyle = umbraBorder;
  ctx.fillText('Экран', scrX + 6, scrTopY - 4);
  ctx.restore();
}