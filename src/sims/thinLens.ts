import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export type ThinLensMode = 'single_lens' | 'telescope';

export interface ThinLensParams {
  F: number; // focal length in cm (>0 converging, <0 diverging)
  d: number; // object distance in cm (>0)
  h_obj?: number; // object height in cm (default 8)
  F2?: number; // eyepiece focal length in cm (legacy telescope mode)
  F_obj?: number; // objective focal length in mm (telescope mode)
  F_eye?: number; // eyepiece focal length in mm (telescope mode)
  mode?: ThinLensMode;
}

export interface TelescopeMetrics {
  fObjMm: number;
  fEyeMm: number;
  magnification: number; // Gamma = F_obj / F_eye
  tubeLengthMm: number; // L = F_obj + F_eye
}

export interface ThinLensMetrics {
  F: number; // cm
  d: number; // cm
  f: number | null; // cm (positive = real, negative = virtual, null = at focus)
  D: number; // diopters (100 / F)
  gamma: number | null; // |f / d|
  imageType: 'at_focus' | 'real_inverted' | 'virtual_upright';
}

export interface DrawThinLensOptions {
  params: ThinLensParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function formatRu(value: number, digits = 1): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computeThinLensMetrics(params: ThinLensParams): ThinLensMetrics {
  const rawF = Number.isFinite(params.F) ? params.F : 15;
  const F = Math.abs(rawF) < 1 ? (rawF < 0 ? -15 : 15) : rawF;
  const d = Number.isFinite(params.d) ? Math.max(2, params.d) : 30;
  const D = 100 / F;

  const denom = d - F;
  if (Math.abs(denom) < 0.2) {
    return { F, d, f: null, D, gamma: null, imageType: 'at_focus' };
  }
  const f = (d * F) / denom;
  const gamma = Math.abs(f / d);
  const imageType: ThinLensMetrics['imageType'] =
    f > 0 ? 'real_inverted' : 'virtual_upright';

  return { F, d, f, D, gamma, imageType };
}

function drawLensSymbol(
  ctx: CanvasRenderingContext2D,
  x: number,
  axisY: number,
  halfH: number,
  converging: boolean,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, axisY - halfH);
  ctx.lineTo(x, axisY + halfH);
  if (converging) {
    ctx.moveTo(x - 6, axisY - halfH + 8);
    ctx.lineTo(x, axisY - halfH);
    ctx.lineTo(x + 6, axisY - halfH + 8);
    ctx.moveTo(x - 6, axisY + halfH - 8);
    ctx.lineTo(x, axisY + halfH);
    ctx.lineTo(x + 6, axisY + halfH - 8);
  } else {
    ctx.moveTo(x - 6, axisY - halfH - 2);
    ctx.lineTo(x, axisY - halfH + 6);
    ctx.lineTo(x + 6, axisY - halfH - 2);
    ctx.moveTo(x - 6, axisY + halfH + 2);
    ctx.lineTo(x, axisY + halfH - 6);
    ctx.lineTo(x + 6, axisY + halfH + 2);
  }
  ctx.stroke();
  ctx.restore();
}

export function computeTelescopeMetrics(
  params: ThinLensParams,
): TelescopeMetrics {
  const fObjMm = Number.isFinite(params.F_obj)
    ? Math.max(100, params.F_obj!)
    : params.F > 100
      ? params.F
      : Math.max(10, Math.abs(params.F || 40)) * 10;
  const fEyeMm = Number.isFinite(params.F_eye)
    ? Math.max(5, params.F_eye!)
    : params.F2 !== undefined
      ? Math.max(5, params.F2 * 10)
      : 100;
  return {
    fObjMm,
    fEyeMm,
    magnification: fObjMm / fEyeMm,
    tubeLengthMm: fObjMm + fEyeMm,
  };
}

function drawTelescopeMode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawThinLensOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeTelescopeMetrics(params);
  const lensColor = getReadableColor(symbols.F_obj?.color ?? symbols.F?.color ?? '#38bdf8', theme);
  const eyeColor = getReadableColor(symbols.F_eye?.color ?? '#c084fc', theme);
  const magColor = getReadableColor(symbols.Gamma?.color ?? '#22d3ee', theme);
  const rayColor = getReadableColor('#fbbf24', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const axisY = Math.floor(height * 0.54);
  const tubeScale = Math.max(0.65, Math.min(1, metrics.tubeLengthMm / 1240));
  const objX = 48;
  const maxSpan = width - 98;
  const span = Math.max(140, maxSpan * tubeScale);
  const eyeX = objX + span;
  // Keep focus marker readable even at large magnifications
  const rawFrac = metrics.fObjMm / metrics.tubeLengthMm;
  const focusFrac = Math.min(0.84, Math.max(0.55, rawFrac));
  const focusX = objX + span * focusFrac;

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.text;
  ctx.fillText('Труба Кеплера', 12, 9);

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(`L = ${formatRu(metrics.tubeLengthMm, 0)} мм`, width * 0.5, 9);

  ctx.textAlign = 'right';
  ctx.fillStyle = magColor;
  ctx.fillText(`Γ = ${formatRu(metrics.magnification, 1)}×`, width - 12, 9);

  // Optical axis
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(10, axisY);
  ctx.lineTo(width - 10, axisY);
  ctx.stroke();

  // Common focal plane marker
  ctx.strokeStyle = palette.gridMinor;
  ctx.beginPath();
  ctx.moveTo(focusX, axisY - 46);
  ctx.lineTo(focusX, axisY + 46);
  ctx.stroke();
  ctx.setLineDash([]);

  // Parallel beam from distant star entering at small angle alpha, exiting at magnified angle beta
  const alphaSlope = 0.08;
  const focusY = axisY + Math.min(18, (focusX - objX) * alphaSlope);
  const exitSlope = Math.max(-0.95, Math.min(-0.18, -(alphaSlope * Math.min(8, Math.sqrt(metrics.magnification)))));

  ctx.strokeStyle = rayColor;
  ctx.lineWidth = 1.45;
  for (const offset of [-24, 0, 24]) {
    const enterY = axisY + offset;
    const hitEyeY = focusY + ((focusY - enterY) / Math.max(12, focusX - objX)) * (eyeX - focusX);
    const clampedEyeY = Math.max(axisY - 34, Math.min(axisY + 34, hitEyeY));
    const exitEndY = Math.max(28, Math.min(height - 28, clampedEyeY + exitSlope * (width - 12 - eyeX)));

    ctx.beginPath();
    ctx.moveTo(10, enterY - alphaSlope * (objX - 10));
    ctx.lineTo(objX, enterY);
    ctx.lineTo(focusX, focusY);
    ctx.lineTo(eyeX, clampedEyeY);
    ctx.lineTo(width - 12, exitEndY);
    ctx.stroke();
  }
  ctx.restore();

  // Objective & Eyepiece converging lenses
  drawLensSymbol(ctx, objX, axisY, 54, true, lensColor);
  drawLensSymbol(ctx, eyeX, axisY, 36, true, eyeColor);

  // Common focus dot
  ctx.save();
  ctx.fillStyle = rayColor;
  ctx.beginPath();
  ctx.arc(focusX, axisY, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('Fоб = Fок', focusX, axisY - 49);

  // Lens labels below
  ctx.textBaseline = 'top';
  ctx.fillStyle = lensColor;
  ctx.fillText(`Fоб = ${formatRu(metrics.fObjMm, 0)}`, objX, axisY + 58);
  ctx.fillStyle = eyeColor;
  ctx.fillText(`Fок = ${formatRu(metrics.fEyeMm, 0)}`, eyeX, axisY + 41);

  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    `L = Fоб + Fок = ${formatRu(metrics.tubeLengthMm, 0)} мм · β = Γ·α`,
    width / 2,
    height - 6,
  );
  ctx.restore();
}

export function drawThinLensScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawThinLensOptions,
): void {
  if (options.params.mode === 'telescope') {
    drawTelescopeMode(ctx, width, height, options);
    return;
  }

  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeThinLensMetrics(params);

  const lensColor = getReadableColor(symbols.F?.color ?? '#38bdf8', theme);
  const objColor = getReadableColor(symbols.d?.color ?? '#34d399', theme);
  const imgColor = getReadableColor(symbols.f?.color ?? '#c084fc', theme);
  const rayColor = getReadableColor('#fbbf24', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = lensColor;
  ctx.fillText(`D = ${formatRu(metrics.D, 1)} дптр`, 12, 9);

  ctx.textAlign = 'center';
  ctx.fillStyle = objColor;
  ctx.fillText(`d = ${formatRu(metrics.d, 0)} см`, width * 0.45, 9);

  ctx.textAlign = 'right';
  ctx.fillStyle = imgColor;
  ctx.fillText(
    metrics.f === null
      ? 'f = ∞ (в фокусе)'
      : `f = ${formatRu(metrics.f, 1)} см · Γ = ${formatRu(metrics.gamma ?? 0, 2)}`,
    width - 12,
    9,
  );
  ctx.restore();

  const cx = Math.floor(width * 0.5);
  const axisY = Math.floor(height * 0.56);
  const maxCm = 65;
  const scaleX = (width - 28) / (2 * maxCm);
  const toX = (cm: number) => cx + cm * scaleX;
  const hObjPx = 38;

  // Optical axis + cm grid ticks
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(10, axisY);
  ctx.lineTo(width - 10, axisY);
  ctx.stroke();

  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.axisText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const cm of [-60, -40, -20, 20, 40, 60]) {
    const tx = toX(cm);
    ctx.beginPath();
    ctx.moveTo(tx, axisY - 3);
    ctx.lineTo(tx, axisY + 3);
    ctx.stroke();
    ctx.fillText(`${Math.abs(cm)}`, tx, axisY + 9);
  }
  ctx.restore();

  // Focus markers F and 2F
  const absF = Math.abs(metrics.F);
  ctx.save();
  ctx.fillStyle = lensColor;
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (const mult of [1, 2]) {
    const cm = absF * mult;
    if (cm > maxCm) continue;
    for (const sign of [-1, 1]) {
      const fx = toX(sign * cm);
      ctx.beginPath();
      ctx.arc(fx, axisY, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(mult === 1 ? 'F' : '2F', fx, axisY - 5);
    }
  }
  ctx.restore();

  // Thin lens symbol at center
  drawLensSymbol(ctx, cx, axisY, Math.min(72, height * 0.34), metrics.F > 0, lensColor);

  // Object arrow at -d
  const objX = toX(-metrics.d);
  const objTopY = axisY - hObjPx;
  ctx.save();
  ctx.strokeStyle = objColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(objX, axisY);
  ctx.lineTo(objX, objTopY);
  ctx.moveTo(objX - 4.5, objTopY + 7);
  ctx.lineTo(objX, objTopY);
  ctx.lineTo(objX + 4.5, objTopY + 7);
  ctx.stroke();
  ctx.restore();

  // Principal rays & image (clipped strictly inside the plot region so rays never overlap captions)
  if (metrics.f !== null && metrics.gamma !== null) {
    const clipTop = 28;
    const clipBottom = height - 22;
    ctx.save();
    ctx.beginPath();
    ctx.rect(8, clipTop, width - 16, Math.max(40, clipBottom - clipTop));
    ctx.clip();

    const imgX = toX(metrics.f);
    const imgH = Math.min(74, hObjPx * metrics.gamma);
    const imgTipY =
      metrics.imageType === 'real_inverted' ? axisY + imgH : axisY - imgH;
    const isVirtual = metrics.imageType === 'virtual_upright';

    // Ray 1: parallel to axis -> refracts through focus F
    ctx.save();
    ctx.strokeStyle = rayColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(objX, objTopY);
    ctx.lineTo(cx, objTopY);
    ctx.stroke();

    if (metrics.F > 0) {
      const fRightX = toX(metrics.F);
      const slope1 = (axisY - objTopY) / Math.max(1, fRightX - cx);
      const endX = width - 10;
      ctx.beginPath();
      ctx.moveTo(cx, objTopY);
      ctx.lineTo(endX, objTopY + slope1 * (endX - cx));
      ctx.stroke();
    } else {
      const fLeftX = toX(metrics.F); // negative
      const slope1 = (objTopY - axisY) / Math.max(1, cx - fLeftX);
      const endX = width - 10;
      ctx.beginPath();
      ctx.moveTo(cx, objTopY);
      ctx.lineTo(endX, objTopY + slope1 * (endX - cx));
      ctx.stroke();
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, objTopY);
      ctx.lineTo(fLeftX, axisY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ray 2: straight through optical center
    const slope2 = (axisY - objTopY) / Math.max(1, cx - objX);
    ctx.beginPath();
    ctx.moveTo(objX, objTopY);
    ctx.lineTo(width - 10, axisY + slope2 * (width - 10 - cx));
    ctx.stroke();

    if (isVirtual && imgX >= 10 && imgX <= width - 10) {
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, objTopY);
      ctx.lineTo(imgX, imgTipY);
      ctx.moveTo(cx, axisY);
      ctx.lineTo(imgX, imgTipY);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Image arrow (clamped inside canvas view)
    if (imgX >= 12 && imgX <= width - 12) {
      ctx.save();
      ctx.strokeStyle = imgColor;
      ctx.lineWidth = 2.6;
      if (isVirtual) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(imgX, axisY);
      ctx.lineTo(imgX, imgTipY);
      ctx.stroke();
      ctx.setLineDash([]);
      const dir = metrics.imageType === 'real_inverted' ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(imgX - 4.5, imgTipY - dir * 7);
      ctx.lineTo(imgX, imgTipY);
      ctx.lineTo(imgX + 4.5, imgTipY - dir * 7);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Footer image description
  ctx.save();
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const desc =
    metrics.imageType === 'at_focus'
      ? 'Предмет в фокусе: лучи идут параллельно, изображение на бесконечности'
      : metrics.imageType === 'real_inverted'
        ? 'Действительное, перевёрнутое изображение'
        : 'Мнимое, прямое изображение (пунктир)';
  ctx.fillText(desc, width / 2, height - 6);
  ctx.restore();
}