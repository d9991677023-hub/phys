import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export interface OscillatorParams {
  m: number;
  k: number;
  f_ext: number;
  gamma: number;
}

export interface OscillatorMetrics {
  omega0: number;
  f0: number;
  T0: number;
  amplitude: number;
  normalizedAmp: number;
  isResonance: boolean;
}

export interface OscillatorState {
  t: number;
  running: boolean;
}

export interface DrawOscillatorOptions {
  params: OscillatorParams;
  state: OscillatorState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const DEFAULT_COLORS = {
  m: '#e2e8f0',
  k: '#38bdf8',
  f0: '#fbbf24',
  f_ext: '#34d399',
  gamma: '#fb7185',
  A: '#c084fc',
  grid: 'rgba(51, 65, 85, 0.45)',
  axis: '#64748b',
  text: '#94a3b8',
};

function sanitizeParams(params: OscillatorParams): Required<OscillatorParams> {
  const m = Number.isFinite(params.m) && params.m > 0.05 ? params.m : 1;
  const k = Number.isFinite(params.k) && params.k > 0.5 ? params.k : 40;
  const f_ext = Number.isFinite(params.f_ext) && params.f_ext >= 0 ? params.f_ext : 0.4;
  const gamma = Number.isFinite(params.gamma) ? Math.max(0.05, Math.min(2.0, params.gamma)) : 0.25;
  return { m, k, f_ext, gamma };
}

function formatRu(value: number, digits = 2): string {
  const clean = Math.abs(value) < 0.005 ? 0 : value;
  return clean.toFixed(digits).replace('.', ',');
}

/** Amplitude response A(f_ext) for a driven damped harmonic oscillator (unit F0/m). */
export function computeSteadyAmplitude(
  omega0: number,
  fExt: number,
  gamma: number,
): number {
  const omega = 2 * Math.PI * Math.max(0, fExt);
  const diff = omega0 * omega0 - omega * omega;
  const damp = 2 * gamma * omega;
  const denom = Math.hypot(diff, damp);
  return 1 / Math.max(denom, 1e-4);
}

export function computeOscillatorMetrics(params: OscillatorParams): OscillatorMetrics {
  const safe = sanitizeParams(params);
  const omega0 = Math.sqrt(safe.k / safe.m);
  const f0 = omega0 / (2 * Math.PI);
  const T0 = 1 / f0;

  // Scale relative to a lightly damped reference peak so raising gamma visibly flattens the peak
  const refPeak = computeSteadyAmplitude(omega0, f0, 0.2);
  const amplitude = computeSteadyAmplitude(omega0, safe.f_ext, safe.gamma);
  const normalizedAmp = Math.max(0.02, Math.min(1, amplitude / Math.max(refPeak, 1e-4)));
  const isResonance = Math.abs(safe.f_ext - f0) / Math.max(f0, 1e-4) <= 0.09;

  return { omega0, f0, T0, amplitude, normalizedAmp, isResonance };
}

export function createInitialOscillatorState(): OscillatorState {
  return { t: 0, running: true };
}

export function stepOscillatorState(
  state: OscillatorState,
  rawDt: number,
): OscillatorState {
  if (!state.running) {
    return state;
  }
  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }
  return {
    ...state,
    t: state.t + dt,
  };
}

export function drawOscillatorResonanceScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawOscillatorOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const safe = sanitizeParams(params);
  const metrics = computeOscillatorMetrics(safe);

  const colorK = getReadableColor(symbols.k?.color ?? DEFAULT_COLORS.k, theme);
  const colorM = symbols.m?.color
    ? getReadableColor(symbols.m.color, theme)
    : palette.blockStroke;
  const colorF0 = getReadableColor(symbols.f0?.color ?? DEFAULT_COLORS.f0, theme);
  const colorFext = getReadableColor(symbols.f_ext?.color ?? DEFAULT_COLORS.f_ext, theme);
  const colorA = getReadableColor(symbols.A?.color ?? DEFAULT_COLORS.A, theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Split: left 36% spring pendulum, right 64% resonance curve
  const dividerX = Math.round(width * 0.36);

  // --- LEFT: Spring oscillator ---
  const anchorX = Math.round(dividerX / 2);
  const ceilingY = 38;
  const eqY = Math.round(height * 0.54);
  const maxSwingPx = Math.min(46, Math.round(height * 0.2));
  const dispPx =
    metrics.normalizedAmp *
    maxSwingPx *
    Math.sin(2 * Math.PI * safe.f_ext * state.t);
  const massY = eqY + dispPx;
  const massW = 40;
  const massH = 26;

  // Ceiling hatch
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(anchorX - 30, ceilingY);
  ctx.lineTo(anchorX + 30, ceilingY);
  ctx.stroke();

  ctx.lineWidth = 1.2;
  for (let hx = anchorX - 24; hx <= anchorX + 24; hx += 8) {
    ctx.beginPath();
    ctx.moveTo(hx, ceilingY);
    ctx.lineTo(hx + 5, ceilingY - 7);
    ctx.stroke();
  }

  // Equilibrium dashed line
  ctx.strokeStyle = palette.gridMinor;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(12, eqY);
  ctx.lineTo(dividerX - 10, eqY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Zig-zag spring
  const coils = 8;
  const springTop = ceilingY;
  const springBottom = massY - massH / 2;
  const springLen = Math.max(16, springBottom - springTop);
  ctx.strokeStyle = colorK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(anchorX, springTop);
  ctx.lineTo(anchorX, springTop + 6);
  const coilSpan = Math.max(6, springLen - 12);
  for (let i = 0; i < coils; i += 1) {
    const t = (i + 0.5) / coils;
    const y = springTop + 6 + coilSpan * t;
    const x = anchorX + (i % 2 === 0 ? -9 : 9);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(anchorX, springBottom - 6);
  ctx.lineTo(anchorX, springBottom);
  ctx.stroke();

  // Mass block
  ctx.fillStyle = palette.blockFill;
  ctx.strokeStyle = metrics.isResonance ? colorF0 : colorM;
  ctx.lineWidth = metrics.isResonance ? 2.6 : 2;
  ctx.beginPath();
  ctx.rect(anchorX - massW / 2, massY - massH / 2, massW, massH);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = metrics.isResonance ? colorF0 : colorM;
  ctx.font = 'bold 10.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${formatRu(safe.m, Number.isInteger(safe.m) ? 0 : 1)} кг`, anchorX, massY);

  // Label under pendulum
  ctx.fillStyle = metrics.isResonance ? colorF0 : palette.textMuted;
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    metrics.isResonance ? 'РЕЗОНАНС!' : 'Пружинный маятник',
    anchorX,
    height - 10,
  );
  ctx.restore();

  // Divider
  ctx.save();
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(dividerX, 8);
  ctx.lineTo(dividerX, height - 8);
  ctx.stroke();
  ctx.restore();

  // --- RIGHT: Resonance curve A(f_ext) ---
  const gPadL = dividerX + 22;
  const gPadR = 14;
  const gPadT = 40;
  const gPadB = 34;
  const gW = Math.max(80, width - gPadL - gPadR);
  const gH = Math.max(60, height - gPadT - gPadB);

  const fMax = Math.max(2.0, Math.ceil(metrics.f0 * 2.2 * 2) / 2);
  const toGX = (f: number) => gPadL + (Math.max(0, Math.min(fMax, f)) / fMax) * gW;
  const refPeak = computeSteadyAmplitude(metrics.omega0, metrics.f0, 0.2);
  const toGY = (ampVal: number) => {
    const norm = Math.max(0, Math.min(1, ampVal / Math.max(refPeak, 1e-4)));
    return gPadT + gH - norm * gH;
  };

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 10.5px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = colorF0;
  ctx.fillText(`f₀ = ${formatRu(metrics.f0, 2)} Гц`, dividerX + 10, 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = colorFext;
  ctx.fillText(`fвн = ${formatRu(safe.f_ext, 2)} Гц`, width - 10, 10);
  ctx.restore();

  // Grid & Axes
  ctx.save();
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.font = '9.5px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.axisText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const tickCount = 4;
  for (let i = 0; i <= tickCount; i += 1) {
    const fv = (fMax * i) / tickCount;
    const gx = toGX(fv);
    ctx.beginPath();
    ctx.moveTo(gx, gPadT);
    ctx.lineTo(gx, gPadT + gH);
    ctx.stroke();
    ctx.fillText(formatRu(fv, 1), gx, gPadT + gH + 5);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.text;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillText('fвн, Гц', gPadL + gW / 2, gPadT + gH + 18);

  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(gPadL, gPadT);
  ctx.lineTo(gPadL, gPadT + gH);
  ctx.lineTo(gPadL + gW, gPadT + gH);
  ctx.stroke();

  ctx.fillStyle = colorA;
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('A', gPadL - 5, gPadT + 8);
  ctx.restore();

  // Natural frequency f0 vertical dashed line
  const f0X = toGX(metrics.f0);
  ctx.save();
  ctx.strokeStyle = colorF0;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(f0X, gPadT);
  ctx.lineTo(f0X, gPadT + gH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = colorF0;
  ctx.font = 'bold 9.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('f₀', f0X, gPadT - 2);
  ctx.restore();

  // Resonance curve fill + stroke
  const steps = 60;
  ctx.save();
  ctx.fillStyle = 'rgba(192, 132, 252, 0.14)';
  ctx.beginPath();
  ctx.moveTo(toGX(0), gPadT + gH);
  for (let i = 0; i <= steps; i += 1) {
    const f = (fMax * i) / steps;
    const amp = computeSteadyAmplitude(metrics.omega0, f, safe.gamma);
    ctx.lineTo(toGX(f), toGY(amp));
  }
  ctx.lineTo(toGX(fMax), gPadT + gH);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = colorA;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const f = (fMax * i) / steps;
    const amp = computeSteadyAmplitude(metrics.omega0, f, safe.gamma);
    const gx = toGX(f);
    const gy = toGY(amp);
    if (i === 0) ctx.moveTo(gx, gy);
    else ctx.lineTo(gx, gy);
  }
  ctx.stroke();
  ctx.restore();

  // Current operating point dot
  const curX = toGX(safe.f_ext);
  const curY = toGY(metrics.amplitude);
  ctx.save();
  ctx.strokeStyle = colorFext;
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(curX, gPadT + gH);
  ctx.lineTo(curX, curY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = metrics.isResonance ? colorF0 : colorFext;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
