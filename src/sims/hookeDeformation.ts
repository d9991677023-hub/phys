import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export interface HookeDeformationParams {
  k: number; // stiffness N/m
  F: number; // applied force N
}

export interface HookeMetrics {
  k: number; // N/m
  F: number; // N
  dxM: number; // m
  dxCm: number; // cm
  elasticForce: number; // -F (N)
  energyJ: number; // 0.5 * k * dx^2 (J)
}

export interface HookeDeformationState {
  currentDxCm: number;
  running: boolean;
}

export interface DrawHookeDeformationOptions {
  params: HookeDeformationParams;
  state: HookeDeformationState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const MAX_DX_CM = 60;
const MAX_F_N = 60;

function formatRu(value: number, digits = 1): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computeHookeMetrics(params: HookeDeformationParams): HookeMetrics {
  const k = Number.isFinite(params.k) ? Math.max(10, params.k) : 100;
  const F = Number.isFinite(params.F) ? Math.max(0, params.F) : 0;
  const dxM = F / k;
  const dxCm = dxM * 100;
  const elasticForce = -F;
  const energyJ = 0.5 * k * dxM * dxM;
  return { k, F, dxM, dxCm, elasticForce, energyJ };
}

export function createInitialHookeDeformationState(
  params: HookeDeformationParams,
): HookeDeformationState {
  return {
    currentDxCm: computeHookeMetrics(params).dxCm,
    running: false,
  };
}

export function stepHookeDeformationState(
  state: HookeDeformationState,
  params: HookeDeformationParams,
  rawDt: number,
): HookeDeformationState {
  const dt = clampSimDt(rawDt);
  const target = computeHookeMetrics(params).dxCm;
  const diff = target - state.currentDxCm;
  if (Math.abs(diff) < 0.05) {
    return state.running || state.currentDxCm !== target
      ? { currentDxCm: target, running: false }
      : state;
  }
  const alpha = 1 - Math.exp(-10 * dt);
  return {
    currentDxCm: state.currentDxCm + diff * alpha,
    running: true,
  };
}

export function drawHookeDeformationScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawHookeDeformationOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeHookeMetrics(params);

  const colorF = getReadableColor(symbols.F?.color ?? '#fb7185', theme);
  const colorFEl = getReadableColor(symbols.F_el?.color ?? '#38bdf8', theme);
  const colorK = getReadableColor(symbols.k?.color ?? '#fbbf24', theme);
  const colorDx = getReadableColor(symbols.dx?.color ?? '#34d399', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Split canvas: Left = vertical spring + ruler, Right = F(Δx) graph
  const splitX = Math.floor(width * 0.44);

  // Vertical divider
  ctx.save();
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(splitX, 12);
  ctx.lineTo(splitX, height - 12);
  ctx.stroke();
  ctx.restore();

  // --- LEFT PANEL: SPRING + RULER ---
  const ceilingY = 26;
  const springX = Math.floor(splitX * 0.52);
  const restLenPx = 56;
  const maxStretchPx = Math.max(58, height - ceilingY - restLenPx - 64);
  const clampedDxCm = Math.max(0, Math.min(MAX_DX_CM, state.currentDxCm));
  const stretchPx = (clampedDxCm / MAX_DX_CM) * maxStretchPx;
  const eqY = ceilingY + restLenPx;
  const blockTopY = eqY + stretchPx;
  const blockW = 34;
  const blockH = 22;

  // Ceiling support bar + hatching
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(springX - 36, ceilingY);
  ctx.lineTo(springX + 36, ceilingY);
  ctx.stroke();
  ctx.lineWidth = 1;
  for (let hx = springX - 32; hx <= springX + 28; hx += 8) {
    ctx.beginPath();
    ctx.moveTo(hx, ceilingY);
    ctx.lineTo(hx + 6, ceilingY - 8);
    ctx.stroke();
  }

  // Ruler along the left side of the spring (0..60 cm)
  const rulerX = 32;
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rulerX, eqY);
  ctx.lineTo(rulerX, eqY + maxStretchPx);
  ctx.stroke();

  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let cm = 0; cm <= MAX_DX_CM; cm += 10) {
    const ty = eqY + (cm / MAX_DX_CM) * maxStretchPx;
    const isMajor = cm % 20 === 0;
    ctx.strokeStyle = cm === 0 ? palette.text : palette.axis;
    ctx.beginPath();
    ctx.moveTo(rulerX - (isMajor ? 6 : 4), ty);
    ctx.lineTo(rulerX, ty);
    ctx.stroke();
    if (isMajor) {
      ctx.fillStyle = cm === 0 ? palette.text : palette.axisText;
      ctx.fillText(`${cm}`, rulerX - 8, ty);
    }
  }
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('см', rulerX - 10, eqY - 6);

  // Equilibrium dashed line (Δx = 0)
  ctx.strokeStyle = palette.gridMinor;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(rulerX, eqY);
  ctx.lineTo(springX + 34, eqY);
  ctx.stroke();

  // Current extension dashed line
  if (stretchPx > 2) {
    ctx.strokeStyle = colorDx;
    ctx.beginPath();
    ctx.moveTo(rulerX, blockTopY);
    ctx.lineTo(springX + 18, blockTopY);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Ruler marker dot
  ctx.fillStyle = colorDx;
  ctx.beginPath();
  ctx.arc(rulerX, blockTopY, 3, 0, Math.PI * 2);
  ctx.fill();

  // Draw coiled spring
  const coils = 8;
  const springTopY = ceilingY + 8;
  const springBottomY = blockTopY - 6;
  const coilSpanY = Math.max(20, springBottomY - springTopY);
  const coilAmp = 10;
  ctx.strokeStyle = colorK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(springX, ceilingY);
  ctx.lineTo(springX, springTopY);
  for (let i = 0; i < coils; i += 1) {
    const yMid = springTopY + ((i + 0.5) / coils) * coilSpanY;
    const yEnd = springTopY + ((i + 1) / coils) * coilSpanY;
    const side = i % 2 === 0 ? -1 : 1;
    ctx.lineTo(springX + side * coilAmp, yMid);
    ctx.lineTo(springX, yEnd);
  }
  ctx.lineTo(springX, blockTopY);
  ctx.stroke();

  // Hanging block
  ctx.fillStyle = palette.blockFill;
  ctx.strokeStyle = palette.blockStroke;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.rect(springX - blockW / 2, blockTopY, blockW, blockH);
  ctx.fill();
  ctx.stroke();

  // Force arrows when F > 0
  if (metrics.F > 0.5) {
    const arrowLen = 14 + (Math.min(MAX_F_N, metrics.F) / MAX_F_N) * 24;
    const drawArrow = (
      x: number,
      y1: number,
      y2: number,
      color: string,
      label: string,
      labelSide: 'left' | 'right',
    ) => {
      const dir = y2 > y1 ? 1 : -1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y2);
      ctx.moveTo(x - 4, y2 - dir * 6);
      ctx.lineTo(x, y2);
      ctx.lineTo(x + 4, y2 - dir * 6);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = labelSide === 'right' ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, labelSide === 'right' ? x + 6 : x - 6, (y1 + y2) / 2);
    };

    // External pulling force F (downward)
    const downEnd = Math.min(height - 10, blockTopY + blockH + arrowLen);
    drawArrow(springX, blockTopY + blockH, downEnd, colorF, 'F', 'right');

    // Elastic restoring force F_el (upward, offset right so it doesn't cover spring)
    const upStart = blockTopY;
    const upEnd = Math.max(ceilingY + 10, upStart - arrowLen);
    drawArrow(springX + blockW / 2 + 10, upStart, upEnd, colorFEl, 'Fупр', 'right');
  }

  // Left panel footer readout
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = colorDx;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`Δx = ${formatRu(metrics.dxCm, 1)} см`, splitX / 2, height - 6);
  ctx.restore();

  // --- RIGHT PANEL: LIVE F(Δx) GRAPH ---
  const pLeft = splitX + 34;
  const pRight = width - 16;
  const pTop = 34;
  const pBottom = height - 34;
  const pW = Math.max(80, pRight - pLeft);
  const pH = Math.max(80, pBottom - pTop);

  const toX = (cm: number) => pLeft + (Math.max(0, Math.min(MAX_DX_CM, cm)) / MAX_DX_CM) * pW;
  const toY = (f: number) => pBottom - (Math.max(0, Math.min(MAX_F_N, f)) / MAX_F_N) * pH;

  ctx.save();
  // Graph title
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('График F(Δx)', pLeft, 10);

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = colorK;
  ctx.textAlign = 'right';
  ctx.fillText(`k = ${formatRu(metrics.k, 0)} Н/м`, pRight, 11);

  // Subtle grid
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  for (let v = 20; v <= 60; v += 20) {
    const gx = toX(v);
    const gy = toY(v);
    ctx.beginPath();
    ctx.moveTo(gx, pTop);
    ctx.lineTo(gx, pBottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pLeft, gy);
    ctx.lineTo(pRight, gy);
    ctx.stroke();
  }

  // Axes
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pLeft, pTop - 4);
  ctx.lineTo(pLeft, pBottom);
  ctx.lineTo(pRight + 4, pBottom);
  ctx.stroke();

  // Axis ticks & labels
  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.axisText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const cm of [0, 20, 40, 60]) {
    ctx.fillText(`${cm}`, toX(cm), pBottom + 4);
  }
  ctx.fillStyle = palette.textMuted;
  ctx.fillText('Δx, см', pLeft + pW / 2, pBottom + 16);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const f of [20, 40, 60]) {
    ctx.fillText(`${f}`, pLeft - 5, toY(f));
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('Н', pLeft + 4, pTop - 2);

  // Shaded area under curve (potential energy)
  const curF = Math.min(MAX_F_N, metrics.F);
  const dotX = toX(clampedDxCm);
  const dotY = toY(curF);
  if (clampedDxCm > 0.2 && curF > 0.2) {
    ctx.fillStyle =
      theme === 'light' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(52, 211, 153, 0.16)';
    ctx.beginPath();
    ctx.moveTo(pLeft, pBottom);
    ctx.lineTo(dotX, dotY);
    ctx.lineTo(dotX, pBottom);
    ctx.closePath();
    ctx.fill();
  }

  // Theoretical Hooke line F = k * (dxCm / 100) clipped to plot box
  const fAtMaxDx = metrics.k * (MAX_DX_CM / 100);
  const endDxCm = fAtMaxDx > MAX_F_N ? (MAX_F_N / metrics.k) * 100 : MAX_DX_CM;
  const endF = Math.min(MAX_F_N, fAtMaxDx);
  ctx.strokeStyle = colorK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(toX(0), toY(0));
  ctx.lineTo(toX(endDxCm), toY(endF));
  ctx.stroke();

  // Crosshairs to active point
  ctx.strokeStyle = colorF;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(pLeft, dotY);
  ctx.lineTo(dotX, dotY);
  ctx.moveTo(dotX, pBottom);
  ctx.lineTo(dotX, dotY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Active point dot
  ctx.fillStyle = colorF;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dotX, dotY, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}