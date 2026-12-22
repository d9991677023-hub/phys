import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export interface CapillaryTubeParams {
  r: number; // capillary inner radius in mm
  sigma?: number; // surface tension in N/m (water = 0.073)
  theta?: number; // contact angle in degrees (0 = wetting, 140 = non-wetting)
  rho?: number; // liquid density in kg/m^3 (water = 1000)
  g?: number; // gravity in m/s^2 (9.81)
}

export interface CapillaryMetrics {
  r: number; // mm
  sigma: number; // N/m
  theta: number; // deg
  rho: number; // kg/m^3
  g: number; // m/s^2
  hMm: number; // signed height in mm (+ rise, - depression)
  wetting: 'wetting' | 'neutral' | 'nonwetting';
  surfaceForceMN: number; // F = 2*pi*r*sigma in mN
}

export interface CapillaryTubeState {
  currentHMm: number;
  running: boolean;
}

export interface DrawCapillaryTubeOptions {
  params: CapillaryTubeParams;
  state: CapillaryTubeState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const RULER_MIN_MM = -35;
const RULER_MAX_MM = 80;

function formatRu(value: number, digits = 1): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computeCapillaryMetrics(
  params: CapillaryTubeParams,
): CapillaryMetrics {
  const r = Number.isFinite(params.r) ? Math.max(0.1, params.r) : 0.5;
  const sigma = Number.isFinite(params.sigma) ? Math.max(0.005, params.sigma!) : 0.073;
  const theta = Number.isFinite(params.theta)
    ? Math.max(0, Math.min(180, params.theta!))
    : 0;
  const rho = Number.isFinite(params.rho) ? Math.max(100, params.rho!) : 1000;
  const g = Number.isFinite(params.g) ? Math.max(0.1, params.g!) : 9.81;

  const rMeters = r * 1e-3;
  const cosTheta = Math.cos((theta * Math.PI) / 180);
  const hMeters = (2 * sigma * cosTheta) / (rho * g * rMeters);
  const hMm = hMeters * 1000;
  const surfaceForceMN = 2 * Math.PI * rMeters * sigma * 1000;

  const wetting: CapillaryMetrics['wetting'] =
    theta < 85 ? 'wetting' : theta > 95 ? 'nonwetting' : 'neutral';

  return { r, sigma, theta, rho, g, hMm, wetting, surfaceForceMN };
}

export function createInitialCapillaryTubeState(
  params: CapillaryTubeParams,
): CapillaryTubeState {
  return {
    currentHMm: computeCapillaryMetrics(params).hMm,
    running: false,
  };
}

export function stepCapillaryTubeState(
  state: CapillaryTubeState,
  params: CapillaryTubeParams,
  rawDt: number,
): CapillaryTubeState {
  const dt = clampSimDt(rawDt);
  const target = computeCapillaryMetrics(params).hMm;
  const diff = target - state.currentHMm;
  if (Math.abs(diff) < 0.05) {
    return state.running || state.currentHMm !== target
      ? { currentHMm: target, running: false }
      : state;
  }
  const alpha = 1 - Math.exp(-8 * dt);
  return {
    currentHMm: state.currentHMm + diff * alpha,
    running: true,
  };
}

export function drawCapillaryTubeScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawCapillaryTubeOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeCapillaryMetrics(params);

  const colorH = getReadableColor(symbols.h?.color ?? '#34d399', theme);
  const colorSigma = getReadableColor(symbols.sigma?.color ?? '#fbbf24', theme);
  const colorForce = getReadableColor(symbols.F?.color ?? '#fb7185', theme);
  const colorR = getReadableColor(symbols.r?.color ?? '#c084fc', theme);
  const liquidStroke =
    metrics.wetting === 'nonwetting'
      ? getReadableColor('#94a3b8', theme)
      : getReadableColor('#38bdf8', theme);
  const liquidFill =
    metrics.wetting === 'nonwetting'
      ? theme === 'light'
        ? 'rgba(100, 116, 139, 0.28)'
        : 'rgba(148, 163, 184, 0.34)'
      : theme === 'light'
        ? 'rgba(14, 165, 233, 0.24)'
        : 'rgba(56, 189, 248, 0.26)';
  const liquidDeepFill =
    metrics.wetting === 'nonwetting'
      ? theme === 'light'
        ? 'rgba(71, 85, 105, 0.36)'
        : 'rgba(148, 163, 184, 0.42)'
      : theme === 'light'
        ? 'rgba(2, 132, 199, 0.32)'
        : 'rgba(56, 189, 248, 0.38)';

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Layout coordinates
  const topY = 24;
  const bottomY = height - 22;
  const mmToY = (mm: number) => {
    const clamped = Math.max(RULER_MIN_MM, Math.min(RULER_MAX_MM, mm));
    const ratio = (clamped - RULER_MIN_MM) / (RULER_MAX_MM - RULER_MIN_MM);
    return bottomY - ratio * (bottomY - topY);
  };

  const zeroY = mmToY(0);
  const vesselLeft = 64;
  const vesselRight = Math.min(width - 118, vesselLeft + 170);
  const vesselW = Math.max(120, vesselRight - vesselLeft);
  const vesselCenterX = vesselLeft + vesselW / 2;

  // Capillary tube width scales clearly with radius r (0.2..2.0 mm -> 16..52 px)
  const rNorm = Math.max(0, Math.min(1, (metrics.r - 0.2) / 1.8));
  const tubeW = 16 + rNorm * 36;
  const tubeLeft = vesselCenterX - tubeW / 2;
  const tubeRight = vesselCenterX + tubeW / 2;
  const tubeTopY = topY - 4;
  const tubeBottomY = bottomY - 10;

  const displayedH = Math.max(RULER_MIN_MM + 4, Math.min(RULER_MAX_MM - 2, state.currentHMm));
  const meniscusCenterY = mmToY(displayedH);

  // Meniscus sagitta: concave (+up at walls) when wetting, convex (-down at walls) when non-wetting
  const cosTheta = Math.cos((metrics.theta * Math.PI) / 180);
  const maxSag = Math.min(10, tubeW * 0.28);
  const wallOffsetY = -cosTheta * maxSag; // negative = higher on screen (upward wall climb)

  // Draw millimeter ruler on the left
  const rulerX = vesselLeft - 14;
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(rulerX, topY);
  ctx.lineTo(rulerX, bottomY);
  ctx.stroke();

  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let mm = -30; mm <= 80; mm += 5) {
    const ty = mmToY(mm);
    const isMajor = mm % 20 === 0 || mm === 0;
    const isMedium = mm % 10 === 0;
    const tickLen = isMajor ? 8 : isMedium ? 5 : 3;
    ctx.strokeStyle = mm === 0 ? palette.text : palette.axis;
    ctx.lineWidth = isMajor ? 1.3 : 0.9;
    ctx.beginPath();
    ctx.moveTo(rulerX - tickLen, ty);
    ctx.lineTo(rulerX, ty);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = mm === 0 ? palette.text : palette.axisText;
      ctx.fillText(`${mm}`, rulerX - tickLen - 3, ty);
    }
  }
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('мм', rulerX - 2, topY - 4);
  ctx.restore();

  // Outer vessel liquid fill (below 0 mm)
  ctx.save();
  ctx.fillStyle = liquidFill;
  ctx.beginPath();
  ctx.rect(vesselLeft, zeroY, vesselW, bottomY - zeroY);
  ctx.fill();

  // Zero baseline dashed across vessel
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(rulerX, zeroY);
  ctx.lineTo(vesselRight, zeroY);
  ctx.stroke();
  ctx.restore();

  // Clear interior of capillary tube above meniscus so tube looks hollow
  ctx.save();
  ctx.fillStyle = palette.bg;
  ctx.beginPath();
  ctx.rect(tubeLeft, tubeTopY, tubeW, Math.max(0, meniscusCenterY - tubeTopY));
  ctx.fill();
  ctx.restore();

  // Liquid column inside capillary tube with curved meniscus (polyline arc)
  const segments = 20;
  const meniscusPoints: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i += 1) {
    const u = (i / segments) * 2 - 1; // -1..+1
    const px = tubeLeft + (i / segments) * tubeW;
    // u^2 = 0 at center, 1 at glass walls
    const py = meniscusCenterY + wallOffsetY * u * u;
    meniscusPoints.push([px, py]);
  }

  ctx.save();
  ctx.fillStyle = liquidDeepFill;
  ctx.beginPath();
  ctx.moveTo(tubeLeft, tubeBottomY);
  for (const [px, py] of meniscusPoints) {
    ctx.lineTo(px, py);
  }
  ctx.lineTo(tubeRight, tubeBottomY);
  ctx.closePath();
  ctx.fill();

  // Bold meniscus surface stroke
  ctx.strokeStyle = liquidStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < meniscusPoints.length; i += 1) {
    const [px, py] = meniscusPoints[i]!;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();

  // Capillary glass walls (open at bottom inside vessel)
  ctx.save();
  ctx.strokeStyle = palette.blockStroke;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(tubeLeft, tubeTopY);
  ctx.lineTo(tubeLeft, tubeBottomY);
  ctx.moveTo(tubeRight, tubeTopY);
  ctx.lineTo(tubeRight, tubeBottomY);
  ctx.stroke();

  // Outer vessel glass outline (open at top)
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(vesselLeft, zeroY - 26);
  ctx.lineTo(vesselLeft, bottomY);
  ctx.lineTo(vesselRight, bottomY);
  ctx.lineTo(vesselRight, zeroY - 26);
  ctx.stroke();
  ctx.restore();

  // Surface tension force arrows F at left & right meniscus contact edges
  if (Math.abs(cosTheta) > 0.08) {
    const arrowLen = 16 + Math.min(10, (metrics.sigma / 0.1) * 10);
    const angleRad = (metrics.theta * Math.PI) / 180;
    const drawForceArrow = (edgeX: number, edgeY: number, side: -1 | 1) => {
      // For wetting (theta < 90): arrow points up & slightly inward toward wall
      // For non-wetting (theta > 90): arrow points down & slightly inward
      const dx = -side * Math.sin(angleRad) * arrowLen * 0.45;
      const dy = -Math.cos(angleRad) * arrowLen;
      const endX = edgeX + dx;
      const endY = edgeY + dy;
      const norm = Math.hypot(dx, dy) || 1;
      const ux = dx / norm;
      const uy = dy / norm;
      const head = 4.5;

      ctx.save();
      ctx.strokeStyle = colorForce;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(edgeX, edgeY);
      ctx.lineTo(endX, endY);
      ctx.moveTo(endX - ux * head - uy * 3.2, endY - uy * head + ux * 3.2);
      ctx.lineTo(endX, endY);
      ctx.lineTo(endX - ux * head + uy * 3.2, endY - uy * head - ux * 3.2);
      ctx.stroke();
      ctx.restore();
    };

    const leftWallPt = meniscusPoints[0]!;
    const rightWallPt = meniscusPoints[meniscusPoints.length - 1]!;
    drawForceArrow(leftWallPt[0] + 1, leftWallPt[1], -1);
    drawForceArrow(rightWallPt[0] - 1, rightWallPt[1], 1);

    ctx.save();
    ctx.fillStyle = colorForce;
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const fLabelY =
      metrics.wetting === 'wetting'
        ? rightWallPt[1] - arrowLen * 0.7
        : rightWallPt[1] + arrowLen * 0.7;
    ctx.fillText('Fσ', rightWallPt[0] + 5, fLabelY);
    ctx.restore();
  }

  // Height indicator line from meniscus center to ruler
  ctx.save();
  ctx.strokeStyle = colorH;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(rulerX, meniscusCenterY);
  ctx.lineTo(vesselCenterX, meniscusCenterY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Highlight marker dot on ruler
  ctx.fillStyle = colorH;
  ctx.beginPath();
  ctx.arc(rulerX, meniscusCenterY, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Vertical double-headed bracket between 0 and h next to capillary
  const brX = tubeLeft - 12;
  if (Math.abs(zeroY - meniscusCenterY) > 6) {
    ctx.strokeStyle = colorH;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(brX, zeroY);
    ctx.lineTo(brX, meniscusCenterY);
    ctx.stroke();
  }
  ctx.restore();

  // Right-side telemetry panel
  const panelX = vesselRight + 10;
  const panelW = Math.max(96, width - panelX - 8);
  const panelY = topY + 6;
  const panelH = Math.min(148, bottomY - topY - 12);

  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(panelX, panelY, panelW, panelH);
  ctx.fill();
  ctx.stroke();

  const rowX = panelX + 8;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText('Высота h', rowX, panelY + 8);
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = colorH;
  ctx.fillText(
    `${metrics.hMm >= 0 ? '+' : ''}${formatRu(metrics.hMm, 1)} мм`,
    rowX,
    panelY + 22,
  );

  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = colorR;
  ctx.fillText(`r = ${formatRu(metrics.r, 2)} мм`, rowX, panelY + 48);

  ctx.fillStyle = colorSigma;
  ctx.fillText(`σ = ${formatRu(metrics.sigma, 3)} Н/м`, rowX, panelY + 66);

  ctx.fillStyle = palette.text;
  ctx.fillText(`θ = ${formatRu(metrics.theta, 0)}°`, rowX, panelY + 84);

  ctx.fillStyle = colorForce;
  ctx.fillText(`F ≈ ${formatRu(metrics.surfaceForceMN, 2)} мН`, rowX, panelY + 102);

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle =
    metrics.wetting === 'wetting'
      ? liquidStroke
      : metrics.wetting === 'nonwetting'
        ? colorForce
        : palette.textMuted;
  const wetLabel =
    metrics.wetting === 'wetting'
      ? 'Смачивание'
      : metrics.wetting === 'nonwetting'
        ? 'Несмачивание'
        : 'Нейтрально';
  ctx.fillText(wetLabel, rowX, panelY + 124);
  ctx.restore();
}