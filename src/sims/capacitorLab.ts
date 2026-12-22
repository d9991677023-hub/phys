import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export const EPSILON_0 = 8.854e-12; // F / m

export type CapacitorMode = 'plate' | 'circuit';
export type CircuitTopology = 'parallel' | 'series';

export interface CapacitorLabParams {
  S?: number; // plate area in cm^2
  d?: number; // plate gap in mm
  eps?: number; // relative permittivity (>= 1)
  U?: number; // voltage in V
  C1?: number; // µF (circuit mode)
  C2?: number; // µF (circuit mode)
  topology?: CircuitTopology;
  mode?: CapacitorMode;
}

export interface CapacitorMetrics {
  S_cm2: number;
  d_mm: number;
  eps: number;
  U: number;
  cPf: number; // capacitance in pF
  qNc: number; // charge in nC
  energyUj: number; // energy in µJ
}

export interface CircuitMetrics {
  C1: number; // µF
  C2: number; // µF
  topology: CircuitTopology;
  cEq: number; // µF
}

export interface DrawCapacitorLabOptions {
  params: CapacitorLabParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function formatRu(value: number, digits = 1): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computeCapacitorMetrics(
  params: CapacitorLabParams,
): CapacitorMetrics {
  const S_cm2 = Number.isFinite(params.S) ? Math.max(10, params.S!) : 100;
  const d_mm = Number.isFinite(params.d) ? Math.max(0.2, params.d!) : 2.5;
  const eps = Number.isFinite(params.eps) ? Math.max(1, params.eps!) : 1;
  const U = Number.isFinite(params.U) ? Math.max(0, params.U!) : 100;

  const sM2 = S_cm2 * 1e-4;
  const dM = d_mm * 1e-3;
  const cFarad = (eps * EPSILON_0 * sM2) / dM;
  const cPf = cFarad * 1e12;
  const qNc = cFarad * U * 1e9;
  const energyUj = 0.5 * cFarad * U * U * 1e6;

  return { S_cm2, d_mm, eps, U, cPf, qNc, energyUj };
}

export function computeCircuitMetrics(params: CapacitorLabParams): CircuitMetrics {
  const C1 = Number.isFinite(params.C1) ? Math.max(0.1, params.C1!) : 6;
  const C2 = Number.isFinite(params.C2) ? Math.max(0.1, params.C2!) : 3;
  const topology: CircuitTopology =
    params.topology === 'series' ? 'series' : 'parallel';
  const cEq = topology === 'parallel' ? C1 + C2 : (C1 * C2) / (C1 + C2);
  return { C1, C2, topology, cEq };
}

function drawPlateMode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawCapacitorLabOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeCapacitorMetrics(params);

  const posColor = getReadableColor('#fb7185', theme);
  const negColor = getReadableColor('#38bdf8', theme);
  const cColor = getReadableColor(symbols.C?.color ?? '#34d399', theme);
  const epsColor = getReadableColor(symbols.eps?.color ?? '#c084fc', theme);
  const wColor = getReadableColor(symbols.W?.color ?? '#fbbf24', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Left region: physical parallel-plate capacitor
  const leftW = Math.floor(width * 0.62);
  const cx = Math.floor(leftW * 0.5);
  const cy = Math.floor(height * 0.52);

  // Scale plate height with area S (20..200 cm^2 -> 56..140 px)
  const sNorm = Math.max(0, Math.min(1, (metrics.S_cm2 - 20) / 180));
  const plateLen = 56 + sNorm * 84;
  const plateThick = 12;

  // Scale gap width with d (0.5..5.0 mm -> 18..76 px)
  const dNorm = Math.max(0, Math.min(1, (metrics.d_mm - 0.5) / 4.5));
  const gapW = 18 + dNorm * 58;

  const leftPlateX = cx - gapW / 2 - plateThick;
  const rightPlateX = cx + gapW / 2;
  const plateTopY = cy - plateLen / 2;

  // Lead wires
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, cy);
  ctx.lineTo(leftPlateX, cy);
  ctx.moveTo(rightPlateX + plateThick, cy);
  ctx.lineTo(leftW - 12, cy);
  ctx.stroke();

  // Dielectric fill between plates
  if (metrics.eps > 1.05) {
    const isGlass = metrics.eps >= 5.5;
    ctx.fillStyle = isGlass
      ? theme === 'light'
        ? 'rgba(14, 165, 233, 0.24)'
        : 'rgba(56, 189, 248, 0.22)'
      : theme === 'light'
        ? 'rgba(245, 158, 11, 0.22)'
        : 'rgba(251, 191, 36, 0.2)';
    ctx.strokeStyle = epsColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.rect(leftPlateX + plateThick, plateTopY + 2, gapW, plateLen - 4);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = palette.gridMinor;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.rect(leftPlateX + plateThick, plateTopY + 2, gapW, plateLen - 4);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Plates (+ left, − right)
  ctx.fillStyle = posColor;
  ctx.beginPath();
  ctx.rect(leftPlateX, plateTopY, plateThick, plateLen);
  ctx.fill();

  ctx.fillStyle = negColor;
  ctx.beginPath();
  ctx.rect(rightPlateX, plateTopY, plateThick, plateLen);
  ctx.fill();

  // Charge indicators (+ / −) scaled with capacitance
  const chargeCount = Math.max(2, Math.min(7, Math.round(metrics.cPf / 28)));
  ctx.fillStyle = palette.bg;
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < chargeCount; i += 1) {
    const qy = plateTopY + 10 + (chargeCount === 1 ? (plateLen - 20) / 2 : (i / (chargeCount - 1)) * (plateLen - 20));
    ctx.fillText('+', leftPlateX + plateThick / 2, qy);
    ctx.fillText('−', rightPlateX + plateThick / 2, qy);
  }

  // Gap bracket d below capacitor
  const brY = plateTopY + plateLen + 14;
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(leftPlateX + plateThick, brY - 4);
  ctx.lineTo(leftPlateX + plateThick, brY + 4);
  ctx.moveTo(rightPlateX, brY - 4);
  ctx.lineTo(rightPlateX, brY + 4);
  ctx.moveTo(leftPlateX + plateThick, brY);
  ctx.lineTo(rightPlateX, brY);
  ctx.stroke();

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`d = ${formatRu(metrics.d_mm, 1)} мм`, cx, brY + 5);

  // Top label: area & dielectric
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = palette.textMuted;
  const matName =
    metrics.eps <= 1.05 ? 'воздух' : metrics.eps < 5.5 ? 'диэлектрик' : 'стекло';
  ctx.fillText(`S = ${formatRu(metrics.S_cm2, 0)} см² · ${matName}`, cx, plateTopY - 6);
  ctx.restore();

  // Right-side telemetry card
  const panelX = leftW + 4;
  const panelW = Math.max(106, width - panelX - 10);
  const panelY = 20;
  const panelH = height - 40;

  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(panelX, panelY, panelW, panelH);
  ctx.fill();
  ctx.stroke();

  const rx = panelX + 10;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText('Ёмкость C', rx, panelY + 12);
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = cColor;
  ctx.fillText(`${formatRu(metrics.cPf, 1)} пФ`, rx, panelY + 26);

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText('Заряд q', rx, panelY + 60);
  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = posColor;
  ctx.fillText(`${formatRu(metrics.qNc, 1)} нКл`, rx, panelY + 74);

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText('Энергия W', rx, panelY + 104);
  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = wColor;
  ctx.fillText(`${formatRu(metrics.energyUj, 2)} мкДж`, rx, panelY + 118);

  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = epsColor;
  ctx.fillText(`ε = ${formatRu(metrics.eps, 1)}`, rx, panelY + 148);
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(`U = ${formatRu(metrics.U, 0)} В`, rx, panelY + 165);
  ctx.restore();
}

function drawCapacitorSymbol(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  color: string,
  textColor: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 16);
  ctx.lineTo(x - 5, y + 16);
  ctx.moveTo(x + 5, y - 16);
  ctx.lineTo(x + 5, y + 16);
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, x, y - 20);
  ctx.restore();
}

function drawCircuitMode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawCapacitorLabOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeCircuitMetrics(params);
  const cColor = getReadableColor(symbols.C?.color ?? '#34d399', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.text;
  ctx.fillText(
    metrics.topology === 'parallel'
      ? 'Параллельное соединение'
      : 'Последовательное соединение',
    14,
    10,
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = cColor;
  ctx.fillText(`Cобщ = ${formatRu(metrics.cEq, 2)} мкФ`, width - 14, 10);

  const cy = Math.floor(height * 0.54);
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;

  if (metrics.topology === 'parallel') {
    const lx = 70;
    const rx = width - 70;
    const topY = cy - 40;
    const botY = cy + 40;
    const midX = width / 2;

    ctx.beginPath();
    ctx.moveTo(24, cy);
    ctx.lineTo(lx, cy);
    ctx.moveTo(lx, topY);
    ctx.lineTo(lx, botY);
    ctx.moveTo(rx, topY);
    ctx.lineTo(rx, botY);
    ctx.moveTo(lx, topY);
    ctx.lineTo(midX - 5, topY);
    ctx.moveTo(midX + 5, topY);
    ctx.lineTo(rx, topY);
    ctx.moveTo(lx, botY);
    ctx.lineTo(midX - 5, botY);
    ctx.moveTo(midX + 5, botY);
    ctx.lineTo(rx, botY);
    ctx.moveTo(rx, cy);
    ctx.lineTo(width - 24, cy);
    ctx.stroke();

    drawCapacitorSymbol(ctx, midX, topY, `C₁ = ${formatRu(metrics.C1, 1)} мкФ`, cColor, palette.text);
    drawCapacitorSymbol(ctx, midX, botY, `C₂ = ${formatRu(metrics.C2, 1)} мкФ`, cColor, palette.text);
  } else {
    const c1x = width * 0.35;
    const c2x = width * 0.65;

    ctx.beginPath();
    ctx.moveTo(24, cy);
    ctx.lineTo(c1x - 5, cy);
    ctx.moveTo(c1x + 5, cy);
    ctx.lineTo(c2x - 5, cy);
    ctx.moveTo(c2x + 5, cy);
    ctx.lineTo(width - 24, cy);
    ctx.stroke();

    drawCapacitorSymbol(ctx, c1x, cy, `C₁ = ${formatRu(metrics.C1, 1)} мкФ`, cColor, palette.text);
    drawCapacitorSymbol(ctx, c2x, cy, `C₂ = ${formatRu(metrics.C2, 1)} мкФ`, cColor, palette.text);
  }

  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    metrics.topology === 'parallel'
      ? 'Cобщ = C₁ + C₂'
      : 'Cобщ = (C₁ · C₂) / (C₁ + C₂)',
    width / 2,
    height - 10,
  );
  ctx.restore();
}

export function drawCapacitorLabScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawCapacitorLabOptions,
): void {
  if (options.params.mode === 'circuit') {
    drawCircuitMode(ctx, width, height, options);
    return;
  }
  drawPlateMode(ctx, width, height, options);
}