import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

export interface OrbitalPhasesParams {
  phase_angle: number; // 0..360 deg (0=New Moon, 90=First Quarter, 180=Full Moon, 270=Last Quarter)
}

export interface LunarPhaseMetrics {
  angleDeg: number; // normalized 0..360
  phaseName: string;
  illuminationFraction: number; // 0..1
  eclipseType: 'solar' | 'lunar' | 'none';
}

export interface DrawOrbitalPhasesOptions {
  params: OrbitalPhasesParams;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function normalizeAngle(deg: number): number {
  const safe = Number.isFinite(deg) ? deg : 0;
  return ((safe % 360) + 360) % 360;
}

export function classifyLunarPhase(phaseAngle: number): LunarPhaseMetrics {
  const angleDeg = normalizeAngle(phaseAngle);
  const rad = (angleDeg * Math.PI) / 180;
  const illuminationFraction = (1 - Math.cos(rad)) / 2;

  const eclipseType: LunarPhaseMetrics['eclipseType'] =
    angleDeg <= 12 || angleDeg >= 348
      ? 'solar'
      : Math.abs(angleDeg - 180) <= 12
        ? 'lunar'
        : 'none';

  let phaseName = 'Новолуние';
  if (angleDeg <= 15 || angleDeg >= 345) phaseName = 'Новолуние';
  else if (angleDeg < 75) phaseName = 'Растущий серп';
  else if (angleDeg <= 105) phaseName = 'Первая четверть';
  else if (angleDeg < 165) phaseName = 'Растущая луна';
  else if (angleDeg <= 195) phaseName = 'Полнолуние';
  else if (angleDeg < 255) phaseName = 'Убывающая луна';
  else if (angleDeg <= 285) phaseName = 'Последняя четверть';
  else phaseName = 'Убывающий серп';

  return { angleDeg, phaseName, illuminationFraction, eclipseType };
}

/**
 * Draws the Moon as seen from Earth using horizontal scanlines (no ellipse/clip needed).
 */
function drawMoonPhaseInset(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  angleDeg: number,
  litColor: string,
  darkColor: string,
  borderColor: string,
): void {
  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad); // +1 new, 0 quarter, -1 full
  const waxing = angleDeg >= 0 && angleDeg <= 180;

  ctx.save();
  // Base dark disc
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Draw illuminated portion scanline by scanline
  ctx.strokeStyle = litColor;
  ctx.lineWidth = 1.6;
  const step = 1.5;
  for (let dy = -r + 0.5; dy <= r - 0.5; dy += step) {
    const halfW = Math.sqrt(Math.max(0, r * r - dy * dy));
    const termX = halfW * cosA; // terminator x-position inside disc
    let x1 = 0;
    let x2 = 0;
    if (waxing) {
      // Waxing: right side is illuminated from terminator to +halfW
      x1 = termX;
      x2 = halfW;
    } else {
      // Waning: left side is illuminated from -halfW to -termX
      x1 = -halfW;
      x2 = -termX;
    }
    if (x2 > x1 + 0.2) {
      ctx.beginPath();
      ctx.moveTo(cx + x1, cy + dy);
      ctx.lineTo(cx + x2, cy + dy);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawOrbitalPhasesScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawOrbitalPhasesOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = classifyLunarPhase(params.phase_angle);

  const sunColor = getReadableColor(symbols.Sun?.color ?? '#fbbf24', theme);
  const earthColor = getReadableColor(symbols.Earth?.color ?? '#38bdf8', theme);
  const moonLitColor = theme === 'light' ? '#fef08a' : '#e2e8f0';
  const moonDarkColor = theme === 'light' ? '#475569' : '#1e293b';
  const eclipseColor = getReadableColor('#fb7185', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = sunColor;
  ctx.fillText(`Угол: ${metrics.angleDeg.toFixed(0)}°`, 12, 9);

  ctx.textAlign = 'center';
  ctx.fillStyle =
    metrics.eclipseType !== 'none' ? eclipseColor : palette.text;
  ctx.fillText(metrics.phaseName, width * 0.44, 9);
  ctx.restore();

  // Main orbital diagram center (shifted slightly left so inset fits cleanly on right)
  const cx = Math.floor(width * 0.39);
  const cy = Math.floor(height * 0.56);
  const orbitR = Math.min(68, width * 0.21, height * 0.32);
  const earthR = 16;
  const moonR = 9;

  // Parallel solar rays from the left
  ctx.save();
  ctx.strokeStyle = sunColor;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.2;
  for (let i = -3; i <= 3; i += 1) {
    const ry = cy + i * 22;
    ctx.beginPath();
    ctx.moveTo(8, ry);
    ctx.lineTo(cx - orbitR - 22, ry);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = sunColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Солнце →', 8, cy - orbitR - 14);
  ctx.restore();

  // Earth shadow cone extending rightward (behind Earth)
  ctx.save();
  ctx.fillStyle =
    metrics.eclipseType === 'lunar'
      ? 'rgba(251, 113, 133, 0.24)'
      : theme === 'light'
        ? 'rgba(15, 23, 42, 0.14)'
        : 'rgba(2, 6, 23, 0.55)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - earthR);
  ctx.lineTo(cx + orbitR + 28, cy - earthR * 0.45);
  ctx.lineTo(cx + orbitR + 28, cy + earthR * 0.45);
  ctx.lineTo(cx, cy + earthR);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Moon orbit circle
  ctx.save();
  ctx.strokeStyle = palette.gridMinor;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, orbitR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Moon position: 0° = left (toward Sun), 90° = top, 180° = right (shadow cone)
  const rad = (metrics.angleDeg * Math.PI) / 180;
  const mx = cx - Math.cos(rad) * orbitR;
  const my = cy - Math.sin(rad) * orbitR;

  // Moon shadow cone pointing rightward during solar eclipse alignment
  if (metrics.eclipseType === 'solar') {
    ctx.save();
    ctx.fillStyle = 'rgba(251, 113, 133, 0.34)';
    ctx.beginPath();
    ctx.moveTo(mx, my - moonR);
    ctx.lineTo(cx, cy - moonR * 0.3);
    ctx.lineTo(cx, cy + moonR * 0.3);
    ctx.lineTo(mx, my + moonR);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Earth disc (dark right half, lit left half)
  ctx.save();
  ctx.fillStyle = moonDarkColor;
  ctx.beginPath();
  ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = earthColor;
  ctx.beginPath();
  ctx.arc(cx, cy, earthR, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Moon on orbit (dark right half, lit left half facing Sun)
  ctx.save();
  ctx.fillStyle = moonDarkColor;
  ctx.beginPath();
  ctx.arc(mx, my, moonR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = moonLitColor;
  ctx.beginPath();
  ctx.arc(mx, my, moonR, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle =
    metrics.eclipseType !== 'none' ? eclipseColor : palette.blockStroke;
  ctx.lineWidth = metrics.eclipseType !== 'none' ? 2 : 1.1;
  ctx.beginPath();
  ctx.arc(mx, my, moonR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Inset panel: Moon phase as seen from Earth
  const insetW = 92;
  const insetH = 112;
  const insetX = width - insetW - 10;
  const insetY = 30;
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle =
    metrics.eclipseType !== 'none' ? eclipseColor : palette.border;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.rect(insetX, insetY, insetW, insetH);
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Вид с Земли', insetX + insetW / 2, insetY + 7);
  ctx.restore();

  drawMoonPhaseInset(
    ctx,
    insetX + insetW / 2,
    insetY + 54,
    25,
    metrics.angleDeg,
    moonLitColor,
    moonDarkColor,
    palette.border,
  );

  ctx.save();
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    `Освещ. ${Math.round(metrics.illuminationFraction * 100)}%`,
    insetX + insetW / 2,
    insetY + insetH - 7,
  );
  ctx.restore();

  // Eclipse alert footer
  if (metrics.eclipseType !== 'none') {
    ctx.save();
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = eclipseColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      metrics.eclipseType === 'solar'
        ? 'Узел солнечного затмения (Луна закрывает Солнце)'
        : 'Узел лунного затмения (Луна в тени Земли)',
      width / 2,
      height - 6,
    );
    ctx.restore();
  }
}