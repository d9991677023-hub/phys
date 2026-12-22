import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export type ElectrostaticsMode = 'coulomb' | 'field' | 'dielectric';

export const COULOMB_K = 9e9; // N * m^2 / C^2

export interface ElectrostaticsParams {
  q1: number; // microCoulombs (µC)
  q2: number; // microCoulombs (µC)
  r?: number; // distance in m (used in 'coulomb' mode)
  x_p?: number; // probe point coordinate in m (used in 'field' mode, 0 < x_p < d)
  d?: number; // separation in m ('field': between charges; 'dielectric': plate gap)
  eps?: number; // relative permittivity (>= 1, used in 'dielectric' mode)
  U?: number; // voltage between plates in V (used in 'dielectric' mode)
  isConductor?: number; // 1 = metal shielding slab inserted, 0 = medium/dielectric
  mode?: ElectrostaticsMode;
}

export interface DielectricMetrics {
  U: number; // V
  d: number; // m
  eps: number;
  isConductor: boolean;
  e0Kvpm: number; // kV/m in vacuum
  eInsideKvpm: number; // kV/m inside slab
}

export interface CoulombMetrics {
  q1: number; // µC
  q2: number; // µC
  r: number; // m
  eps: number;
  forceN: number; // N
  interaction: 'attract' | 'repel' | 'none';
}

export interface FieldMetrics {
  q1: number; // µC
  q2: number; // µC
  d: number; // m
  xP: number; // m
  eps: number;
  e1Kvpm: number; // signed x-component in kV/m
  e2Kvpm: number; // signed x-component in kV/m
  eNetKvpm: number; // signed resultant x-component in kV/m
}

export interface DrawElectrostaticsOptions {
  params: ElectrostaticsParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function formatRu(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computeCoulombMetrics(params: ElectrostaticsParams): CoulombMetrics {
  const q1 = Number.isFinite(params.q1) ? params.q1 : 4;
  const q2 = Number.isFinite(params.q2) ? params.q2 : -4;
  const r = Number.isFinite(params.r) ? Math.max(0.05, params.r!) : 0.3;
  const eps = Number.isFinite(params.eps) ? Math.max(1, params.eps!) : 1;

  const forceN =
    (COULOMB_K * Math.abs(q1 * 1e-6 * q2 * 1e-6)) / (eps * r * r);
  const product = q1 * q2;
  const interaction: CoulombMetrics['interaction'] =
    product < 0 ? 'attract' : product > 0 ? 'repel' : 'none';

  return { q1, q2, r, eps, forceN, interaction };
}

export function computeFieldMetrics(params: ElectrostaticsParams): FieldMetrics {
  const q1 = Number.isFinite(params.q1) ? params.q1 : 1;
  const q2 = Number.isFinite(params.q2) ? params.q2 : 9;
  const d = Number.isFinite(params.d) ? Math.max(0.4, params.d!) : 1.0;
  const eps = Number.isFinite(params.eps) ? Math.max(1, params.eps!) : 1;
  const rawXp = Number.isFinite(params.x_p) ? params.x_p! : 0.5;
  const xP = Math.max(0.08 * d, Math.min(0.92 * d, rawXp));

  const dx1 = xP;
  const dx2 = xP - d;

  // 9e9 * 1e-6 / 1000 = 9 (gives kV/m directly!)
  const e1Kvpm = (9 * q1) / (eps * dx1 * dx1) * (dx1 >= 0 ? 1 : -1);
  const e2Kvpm = (9 * q2) / (eps * dx2 * dx2) * (dx2 >= 0 ? 1 : -1);
  const eNetKvpm = e1Kvpm + e2Kvpm;

  return { q1, q2, d, xP, eps, e1Kvpm, e2Kvpm, eNetKvpm };
}

export function computeDielectricMetrics(
  params: ElectrostaticsParams,
): DielectricMetrics {
  const U = Number.isFinite(params.U) ? Math.max(0, params.U!) : 600;
  const d = Number.isFinite(params.d) ? Math.max(0.01, params.d!) : 0.05;
  const eps = Number.isFinite(params.eps) ? Math.max(1, params.eps!) : 1;
  const isConductor = params.isConductor === 1;
  const e0Kvpm = U / d / 1000;
  const eInsideKvpm = isConductor ? 0 : e0Kvpm / eps;
  return { U, d, eps, isConductor, e0Kvpm, eInsideKvpm };
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2,
  headSize = 6,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ux = dx / len;
  const uy = dy / len;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.moveTo(x2 - ux * headSize - uy * (headSize * 0.55), y2 - uy * headSize + ux * (headSize * 0.55));
  ctx.lineTo(x2, y2);
  ctx.lineTo(x2 - ux * headSize + uy * (headSize * 0.55), y2 - uy * headSize - ux * (headSize * 0.55));
  ctx.stroke();
  ctx.restore();
}

function drawChargeDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  q: number,
  label: string,
  posColor: string,
  negColor: string,
  neutralColor: string,
  bgColor: string,
  textColor: string,
): void {
  const radius = 14 + Math.min(6, Math.abs(q) * 0.45);
  const fill = q > 0 ? posColor : q < 0 ? negColor : neutralColor;

  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = bgColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = bgColor;
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(q > 0 ? '+' : q < 0 ? '−' : '0', x, y + 0.5);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x, y + radius + 5);
  ctx.restore();
}

function drawCoulombMode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawElectrostaticsOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeCoulombMetrics(params);

  const posColor = getReadableColor(symbols.q1?.color ?? '#fb7185', theme);
  const negColor = getReadableColor(symbols.q2?.color ?? '#38bdf8', theme);
  const forceColor = getReadableColor(symbols.F?.color ?? '#fbbf24', theme);
  const distColor = getReadableColor(symbols.r?.color ?? '#34d399', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = forceColor;
  ctx.fillText(`F = ${formatRu(metrics.forceN, 2)} Н`, 12, 10);

  ctx.textAlign = 'center';
  ctx.fillStyle = distColor;
  ctx.fillText(`r = ${formatRu(metrics.r, 2)} м`, width * 0.5, 10);

  ctx.textAlign = 'right';
  ctx.fillStyle =
    metrics.interaction === 'attract'
      ? posColor
      : metrics.interaction === 'repel'
        ? negColor
        : palette.textMuted;
  const modeLabel =
    metrics.interaction === 'attract'
      ? 'Притяжение'
      : metrics.interaction === 'repel'
        ? 'Отталкивание'
        : 'Сила равна 0';
  ctx.fillText(modeLabel, width - 12, 10);
  ctx.restore();

  // Horizontal axis line
  const axisY = Math.floor(height * 0.52);
  ctx.save();
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16, axisY);
  ctx.lineTo(width - 16, axisY);
  ctx.stroke();
  ctx.restore();

  // Charge positions scaled cleanly with r (0.1..0.6 m)
  const rNorm = Math.max(0, Math.min(1, (metrics.r - 0.1) / 0.5));
  const maxSep = Math.min(width - 140, 210);
  const minSep = Math.max(76, width * 0.24);
  const sepPx = minSep + rNorm * (maxSep - minSep);
  const cx = width / 2;
  const x1 = cx - sepPx / 2;
  const x2 = cx + sepPx / 2;

  // Coulomb force arrows F12 and F21
  if (metrics.interaction !== 'none') {
    const forceLen = Math.max(16, Math.min(54, 14 + Math.sqrt(metrics.forceN) * 16));
    const r1 = 14 + Math.min(6, Math.abs(metrics.q1) * 0.45);
    const r2 = 14 + Math.min(6, Math.abs(metrics.q2) * 0.45);

    if (metrics.interaction === 'attract') {
      // Arrows point inward toward each other
      drawArrow(ctx, x1 + r1 + 2, axisY, Math.min(cx - 4, x1 + r1 + 2 + forceLen), axisY, forceColor, 2.3, 6.5);
      drawArrow(ctx, x2 - r2 - 2, axisY, Math.max(cx + 4, x2 - r2 - 2 - forceLen), axisY, forceColor, 2.3, 6.5);
    } else {
      // Arrows point outward away from each other
      drawArrow(ctx, x1 - r1 - 2, axisY, Math.max(14, x1 - r1 - 2 - forceLen), axisY, forceColor, 2.3, 6.5);
      drawArrow(ctx, x2 + r2 + 2, axisY, Math.min(width - 14, x2 + r2 + 2 + forceLen), axisY, forceColor, 2.3, 6.5);
    }

    ctx.save();
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = forceColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const labelOffset = metrics.interaction === 'attract' ? 1 : -1;
    ctx.fillText('F₁₂', x1 + labelOffset * (r1 + forceLen * 0.5), axisY - 8);
    ctx.fillText('F₂₁', x2 - labelOffset * (r2 + forceLen * 0.5), axisY - 8);
    ctx.restore();
  }

  // Charges
  drawChargeDisc(
    ctx,
    x1,
    axisY,
    metrics.q1,
    `q₁ = ${metrics.q1 > 0 ? '+' : ''}${formatRu(metrics.q1, 0)} мкКл`,
    posColor,
    negColor,
    palette.border,
    palette.bg,
    palette.text,
  );
  drawChargeDisc(
    ctx,
    x2,
    axisY,
    metrics.q2,
    `q₂ = ${metrics.q2 > 0 ? '+' : ''}${formatRu(metrics.q2, 0)} мкКл`,
    posColor,
    negColor,
    palette.border,
    palette.bg,
    palette.text,
  );

  // Distance ruler bracket below charges
  const brY = height - 34;
  ctx.save();
  ctx.strokeStyle = distColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x1, brY - 5);
  ctx.lineTo(x1, brY + 5);
  ctx.moveTo(x2, brY - 5);
  ctx.lineTo(x2, brY + 5);
  ctx.moveTo(x1, brY);
  ctx.lineTo(x2, brY);
  ctx.stroke();

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = distColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`r = ${formatRu(metrics.r, 2)} м`, cx, brY + 6);
  ctx.restore();
}

function drawFieldMode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawElectrostaticsOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeFieldMetrics(params);

  const posColor = getReadableColor(symbols.q1?.color ?? '#fb7185', theme);
  const negColor = getReadableColor('#38bdf8', theme);
  const e1Color = getReadableColor(symbols.E1?.color ?? '#fbbf24', theme);
  const e2Color = getReadableColor(symbols.E2?.color ?? '#c084fc', theme);
  const eNetColor = getReadableColor(symbols.E?.color ?? '#22d3ee', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.text;
  ctx.fillText(`xₚ = ${formatRu(metrics.xP, 2)} м`, 12, 9);

  ctx.textAlign = 'right';
  ctx.fillStyle = eNetColor;
  ctx.fillText(`E = ${formatRu(metrics.eNetKvpm, 1)} кВ/м`, width - 12, 9);
  ctx.restore();

  const padX = 44;
  const fieldTop = 32;
  const fieldBottom = height - 42;
  const axisY = (fieldTop + fieldBottom) / 2;
  const spanW = Math.max(120, width - padX * 2);
  const toX = (m: number) => padX + (m / metrics.d) * spanW;
  const x1 = toX(0);
  const x2 = toX(metrics.d);
  const px = toX(metrics.xP);

  // 2D vector field direction grid (E1 + E2 normalized arrows)
  const cols = 13;
  const rows = 5;
  ctx.save();
  for (let r = 0; r < rows; r += 1) {
    const gy = fieldTop + 14 + (r / (rows - 1)) * (fieldBottom - fieldTop - 28);
    for (let c = 0; c < cols; c += 1) {
      const gx = 20 + (c / (cols - 1)) * (width - 40);
      // Convert pixel distance relative to spanW
      const dx1 = (gx - x1) / spanW;
      const dy1 = (gy - axisY) / spanW;
      const dx2 = (gx - x2) / spanW;
      const dy2 = (gy - axisY) / spanW;
      const r1Sq = dx1 * dx1 + dy1 * dy1;
      const r2Sq = dx2 * dx2 + dy2 * dy2;
      if (r1Sq < 0.012 || r2Sq < 0.012) continue;

      const r1Cube = r1Sq * Math.sqrt(r1Sq);
      const r2Cube = r2Sq * Math.sqrt(r2Sq);
      const ex = (metrics.q1 * dx1) / r1Cube + (metrics.q2 * dx2) / r2Cube;
      const ey = (metrics.q1 * dy1) / r1Cube + (metrics.q2 * dy2) / r2Cube;
      const mag = Math.hypot(ex, ey);
      if (mag < 1e-4) continue;

      const ux = ex / mag;
      const uy = ey / mag;
      const len = 8;
      ctx.strokeStyle = palette.gridMinor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx - ux * len * 0.5, gy - uy * len * 0.5);
      ctx.lineTo(gx + ux * len * 0.5, gy + uy * len * 0.5);
      ctx.stroke();
      ctx.fillStyle = palette.axisText;
      ctx.beginPath();
      ctx.arc(gx + ux * len * 0.5, gy + uy * len * 0.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Horizontal coordinate axis
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(16, axisY);
  ctx.lineTo(width - 16, axisY);
  ctx.stroke();
  ctx.restore();

  // Field vectors at probe point P (E1, E2, resultant E)
  const scaleArrow = (kvpm: number) => {
    const sign = kvpm >= 0 ? 1 : -1;
    const len = Math.min(62, Math.sqrt(Math.abs(kvpm)) * 3.4);
    return sign * len;
  };
  const v1 = scaleArrow(metrics.e1Kvpm);
  const v2 = scaleArrow(metrics.e2Kvpm);
  const vNet = scaleArrow(metrics.eNetKvpm);

  if (Math.abs(v1) > 3) {
    drawArrow(ctx, px, axisY - 22, px + v1, axisY - 22, e1Color, 1.8, 5);
  }
  if (Math.abs(v2) > 3) {
    drawArrow(ctx, px, axisY + 22, px + v2, axisY + 22, e2Color, 1.8, 5);
  }
  if (Math.abs(vNet) > 3) {
    drawArrow(ctx, px, axisY, px + vNet, axisY, eNetColor, 2.8, 7);
  }

  // Probe point marker P
  ctx.save();
  ctx.fillStyle = eNetColor;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(px, axisY, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = eNetColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('P', px, axisY - 30);
  ctx.restore();

  // Charges q1 and q2
  drawChargeDisc(
    ctx,
    x1,
    axisY,
    metrics.q1,
    `q₁ = ${metrics.q1 > 0 ? '+' : ''}${formatRu(metrics.q1, 0)}`,
    posColor,
    negColor,
    palette.border,
    palette.bg,
    palette.text,
  );
  drawChargeDisc(
    ctx,
    x2,
    axisY,
    metrics.q2,
    `q₂ = ${metrics.q2 > 0 ? '+' : ''}${formatRu(metrics.q2, 0)}`,
    posColor,
    negColor,
    palette.border,
    palette.bg,
    palette.text,
  );

  // Footer component readout
  ctx.save();
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillStyle = e1Color;
  ctx.fillText(`E₁ = ${metrics.e1Kvpm >= 0 ? '+' : ''}${formatRu(metrics.e1Kvpm, 1)} кВ/м`, 12, height - 8);

  ctx.textAlign = 'right';
  ctx.fillStyle = e2Color;
  ctx.fillText(`E₂ = ${metrics.e2Kvpm >= 0 ? '+' : ''}${formatRu(metrics.e2Kvpm, 1)} кВ/м`, width - 12, height - 8);
  ctx.restore();
}

function drawDielectricMode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawElectrostaticsOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeDielectricMetrics(params);

  const posColor = getReadableColor(symbols.q1?.color ?? '#fb7185', theme);
  const negColor = getReadableColor('#38bdf8', theme);
  const eColor = getReadableColor(symbols.E?.color ?? '#22d3ee', theme);
  const uColor = getReadableColor(symbols.U?.color ?? '#fbbf24', theme);
  const epsColor = getReadableColor(symbols.eps?.color ?? '#c084fc', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = uColor;
  ctx.fillText(`U = ${formatRu(metrics.U, 0)} В`, 12, 9);

  ctx.textAlign = 'center';
  ctx.fillStyle = epsColor;
  ctx.fillText(
    metrics.isConductor ? 'Проводник (экран)' : `ε = ${formatRu(metrics.eps, 1)}`,
    width * 0.5,
    9,
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = eColor;
  ctx.fillText(
    metrics.isConductor
      ? 'E внутри = 0'
      : `E = ${formatRu(metrics.eInsideKvpm, 1)} кВ/м`,
    width - 12,
    9,
  );
  ctx.restore();

  // Plate geometry (gap scales cleanly with d: 0.02..0.10 m)
  const plateLeft = 42;
  const plateRight = width - 42;
  const plateW = Math.max(140, plateRight - plateLeft);
  const plateH = 12;
  const dNorm = Math.max(0, Math.min(1, (metrics.d - 0.02) / 0.08));
  const gapPx = 86 + dNorm * 52;
  const centerY = Math.floor(height * 0.54);
  const topPlateY = centerY - gapPx / 2 - plateH;
  const bottomPlateY = centerY + gapPx / 2;
  const gapTop = topPlateY + plateH;
  const gapBottom = bottomPlateY;

  // Equipotential dashed lines (horizontal)
  ctx.save();
  ctx.strokeStyle = palette.gridMinor;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  for (let i = 1; i <= 3; i += 1) {
    const ey = gapTop + (i / 4) * gapPx;
    ctx.beginPath();
    ctx.moveTo(plateLeft, ey);
    ctx.lineTo(plateRight, ey);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Electric field lines outside / inside gap
  const lineCount = 6;
  const slabTop = gapTop + gapPx * 0.22;
  const slabBottom = gapBottom - gapPx * 0.22;
  const slabH = slabBottom - slabTop;

  for (let i = 0; i < lineCount; i += 1) {
    const lx = plateLeft + 18 + (i / (lineCount - 1)) * (plateW - 36);
    if (metrics.isConductor) {
      drawArrow(ctx, lx, gapTop + 2, lx, slabTop - 2, eColor, 1.5, 4.5);
      drawArrow(ctx, lx, slabBottom + 2, lx, gapBottom - 2, eColor, 1.5, 4.5);
    } else {
      ctx.save();
      ctx.globalAlpha = metrics.eps > 1.05 ? Math.max(0.28, 1 / Math.sqrt(metrics.eps)) : 0.9;
      drawArrow(ctx, lx, gapTop + 2, lx, gapBottom - 2, eColor, 1.5, 5);
      ctx.restore();
    }
  }

  // Dielectric or conductor slab in the middle of the gap
  if (metrics.isConductor || metrics.eps > 1.02) {
    const slabL = plateLeft + 8;
    const slabW = plateW - 16;

    ctx.save();
    ctx.fillStyle = metrics.isConductor
      ? theme === 'light'
        ? 'rgba(100, 116, 139, 0.36)'
        : 'rgba(148, 163, 184, 0.28)'
      : theme === 'light'
        ? 'rgba(168, 85, 247, 0.16)'
        : 'rgba(192, 132, 252, 0.18)';
    ctx.strokeStyle = metrics.isConductor ? palette.blockStroke : epsColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.rect(slabL, slabTop, slabW, slabH);
    ctx.fill();
    ctx.stroke();

    if (metrics.isConductor) {
      // Induced surface charges (− on top facing + plate, + on bottom facing − plate)
      ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 6; i += 1) {
        const cx = slabL + 22 + (i / 5) * (slabW - 44);
        ctx.fillStyle = negColor;
        ctx.fillText('−', cx, slabTop + 8);
        ctx.fillStyle = posColor;
        ctx.fillText('+', cx, slabBottom - 8);
      }
      ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = palette.text;
      ctx.fillText('E = 0 (экранирование)', width / 2, (slabTop + slabBottom) / 2);
    } else {
      // Polarized electric dipoles (− top, + bottom) inside dielectric
      const cols = 6;
      const rows = 2;
      for (let r = 0; r < rows; r += 1) {
        const dy = slabTop + ((r + 0.5) / rows) * slabH;
        for (let c = 0; c < cols; c += 1) {
          const dx = slabL + 22 + (c / (cols - 1)) * (slabW - 44);
          ctx.strokeStyle = palette.border;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(dx, dy - 7);
          ctx.lineTo(dx, dy + 7);
          ctx.stroke();

          ctx.fillStyle = negColor;
          ctx.beginPath();
          ctx.arc(dx, dy - 7, 3.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = posColor;
          ctx.beginPath();
          ctx.arc(dx, dy + 7, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // Parallel capacitor plates (+ top, − bottom)
  ctx.save();
  ctx.fillStyle = posColor;
  ctx.beginPath();
  ctx.rect(plateLeft, topPlateY, plateW, plateH);
  ctx.fill();

  ctx.fillStyle = negColor;
  ctx.beginPath();
  ctx.rect(plateLeft, bottomPlateY, plateW, plateH);
  ctx.fill();

  ctx.fillStyle = palette.bg;
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 6; i += 1) {
    const cx = plateLeft + 24 + (i / 5) * (plateW - 48);
    ctx.fillText('+', cx, topPlateY + plateH / 2 + 0.5);
    ctx.fillText('−', cx, bottomPlateY + plateH / 2 + 0.5);
  }

  // Distance bracket d on left side
  const brX = plateLeft - 14;
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(brX - 4, gapTop);
  ctx.lineTo(brX + 4, gapTop);
  ctx.moveTo(brX - 4, gapBottom);
  ctx.lineTo(brX + 4, gapBottom);
  ctx.moveTo(brX, gapTop);
  ctx.lineTo(brX, gapBottom);
  ctx.stroke();

  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${formatRu(metrics.d * 100, 0)} см`, brX - 6, centerY);

  // Equipotential labels on right side
  ctx.textAlign = 'left';
  ctx.fillText(`${formatRu(metrics.U, 0)} В`, plateRight + 5, gapTop + 2);
  ctx.fillText('0 В', plateRight + 5, gapBottom - 2);
  ctx.restore();

  // Footer readout
  ctx.save();
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const hint = metrics.isConductor
    ? 'Свободные заряды проводника компенсируют внешнее поле внутри'
    : metrics.eps > 1.02
      ? `E₀ = ${formatRu(metrics.e0Kvpm, 1)} кВ/м → диполи ослабляют поле в ${formatRu(metrics.eps, 1)}×`
      : `Однородное поле: E₀ = U / d = ${formatRu(metrics.e0Kvpm, 1)} кВ/м`;
  ctx.fillText(hint, width / 2, height - 6);
  ctx.restore();
}

export function drawElectrostatics2dScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawElectrostaticsOptions,
): void {
  const mode: ElectrostaticsMode = options.params.mode ?? 'coulomb';
  if (mode === 'dielectric') {
    drawDielectricMode(ctx, width, height, options);
    return;
  }
  if (mode === 'field') {
    drawFieldMode(ctx, width, height, options);
    return;
  }
  drawCoulombMode(ctx, width, height, options);
}