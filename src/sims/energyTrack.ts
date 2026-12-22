import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export interface EnergyTrackParams {
  h: number;
  m: number;
  mu?: number;
  g?: number;
}

export interface EnergyTrackEnergies {
  Ep: number;
  Ek: number;
  Q: number;
  E_total: number;
}

export interface EnergyTrackState {
  t: number;
  u: number; // horizontal progress 0..TRACK_LENGTH
  v: number;
  Q: number;
  phase: 'idle' | 'running' | 'stopped';
}

export interface DrawEnergyTrackOptions {
  params: EnergyTrackParams;
  state: EnergyTrackState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

const TRACK_LENGTH = 10;
const RAMP_END = 6.5;

const DEFAULT_COLORS = {
  Ep: '#38bdf8',
  Ek: '#34d399',
  Q: '#fb7185',
  m: '#fbbf24',
  v: '#22d3ee',
  h: '#c084fc',
  track: '#64748b',
  text: '#94a3b8',
};

function sanitizeParams(params: EnergyTrackParams): Required<EnergyTrackParams> {
  const h = Number.isFinite(params.h) && params.h > 0 ? params.h : 5;
  const m = Number.isFinite(params.m) && params.m > 0 ? params.m : 2;
  const mu = Number.isFinite(params.mu) ? Math.max(0, Math.min(0.8, params.mu ?? 0)) : 0;
  const g = Number.isFinite(params.g) && (params.g ?? 0) > 0 ? params.g! : 10;
  return { h, m, mu, g };
}

function formatRu(value: number, digits = 0): string {
  const clean = Math.abs(value) < 0.005 ? 0 : value;
  return clean.toFixed(digits).replace('.', ',');
}

/** Height y(u) of the smooth cosine ramp followed by a flat horizontal floor. */
export function getTrackHeight(u: number, h: number): number {
  const clamped = Math.max(0, Math.min(TRACK_LENGTH, u));
  if (clamped >= RAMP_END) {
    return 0;
  }
  return h * 0.5 * (1 + Math.cos((Math.PI * clamped) / RAMP_END));
}

/** Slope dy/du of the track. */
function getTrackSlope(u: number, h: number): number {
  if (u <= 0 || u >= RAMP_END) {
    return 0;
  }
  return -h * 0.5 * (Math.PI / RAMP_END) * Math.sin((Math.PI * u) / RAMP_END);
}

export function computeEnergyTrackEnergies(
  params: EnergyTrackParams,
  state: EnergyTrackState,
): EnergyTrackEnergies {
  const safe = sanitizeParams(params);
  const E_total = safe.m * safe.g * safe.h;
  const Q = Math.max(0, Math.min(E_total, state.Q));
  const Ep = Math.max(0, Math.min(E_total - Q, safe.m * safe.g * getTrackHeight(state.u, safe.h)));
  const Ek = Math.max(0, E_total - Ep - Q);
  return { Ep, Ek, Q, E_total };
}

export function createInitialEnergyTrackState(): EnergyTrackState {
  return {
    t: 0,
    u: 0,
    v: 0,
    Q: 0,
    phase: 'idle',
  };
}

export function stepEnergyTrackState(
  state: EnergyTrackState,
  params: EnergyTrackParams,
  rawDt: number,
): EnergyTrackState {
  if (state.phase !== 'running') {
    return state;
  }
  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }

  const safe = sanitizeParams(params);
  const E_total = safe.m * safe.g * safe.h;

  // Give a tiny nudge at the flat top vertex u = 0 so the cart starts rolling downhill
  const slopeU = state.u < 0.08 ? 0.08 : state.u;
  const dydx = getTrackSlope(slopeU, safe.h);
  const dsdu = Math.hypot(1, dydx);
  const sinTheta = -dydx / dsdu; // >= 0 going downhill
  const cosTheta = 1 / dsdu;

  const gTan = safe.g * sinTheta;
  const aFric = safe.mu * safe.g * cosTheta;

  if (state.v < 0.02 && gTan <= aFric && state.u > 0.2) {
    return { ...state, v: 0, phase: 'stopped' };
  }

  const aTan = gTan - aFric;
  const ds = Math.max(state.v < 0.05 ? 0.02 : 0, state.v * dt + 0.5 * aTan * dt * dt);
  const nextU = Math.min(TRACK_LENGTH, state.u + ds / dsdu);
  const actualDs = (nextU - state.u) * dsdu;

  const nextQ = Math.min(E_total, state.Q + safe.m * aFric * Math.max(0, actualDs));
  const nextEp = safe.m * safe.g * getTrackHeight(nextU, safe.h);
  const nextEk = Math.max(0, E_total - nextEp - nextQ);
  const nextV = Math.sqrt((2 * nextEk) / safe.m);

  if (nextU >= TRACK_LENGTH || (nextEk < 1e-4 && state.u > 0.2 && gTan <= aFric)) {
    return {
      t: state.t + dt,
      u: nextU,
      v: nextV,
      Q: nextQ,
      phase: 'stopped',
    };
  }

  return {
    t: state.t + dt,
    u: nextU,
    v: nextV,
    Q: nextQ,
    phase: 'running',
  };
}

export function drawEnergyTrackScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawEnergyTrackOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const safe = sanitizeParams(params);
  const energies = computeEnergyTrackEnergies(safe, state);

  const colorEp = getReadableColor(symbols.Ep?.color ?? DEFAULT_COLORS.Ep, theme);
  const colorEk = getReadableColor(symbols.Ek?.color ?? DEFAULT_COLORS.Ek, theme);
  const colorQ = getReadableColor(symbols.Q?.color ?? DEFAULT_COLORS.Q, theme);
  const colorV = getReadableColor(symbols.v?.color ?? DEFAULT_COLORS.v, theme);
  const colorH = getReadableColor(symbols.h?.color ?? DEFAULT_COLORS.h, theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Split: left 66% curved track, right 34% energy bar chart
  const dividerX = Math.round(width * 0.65);

  const tPadL = 22;
  const tPadR = 14;
  const floorY = height - 34;
  const maxTrackH = Math.max(70, floorY - 58);
  const trackW = Math.max(90, dividerX - tPadL - tPadR);
  const maxRefH = Math.max(10, Math.ceil(safe.h / 2) * 2);

  const toTrackX = (u: number) => tPadL + (u / TRACK_LENGTH) * trackW;
  const toTrackY = (y: number) => floorY - (y / maxRefH) * maxTrackH;

  // Height reference dashed line h
  const hY = toTrackY(safe.h);
  ctx.save();
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.35)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(tPadL - 6, hY);
  ctx.lineTo(dividerX - 10, hY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = colorH;
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`h = ${formatRu(safe.h, Number.isInteger(safe.h) ? 0 : 1)} м`, tPadL, hY - 3);
  ctx.restore();

  // Ramp fill
  const samples = 36;
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.beginPath();
  ctx.moveTo(toTrackX(0), floorY);
  for (let i = 0; i <= samples; i += 1) {
    const u = (TRACK_LENGTH * i) / samples;
    ctx.lineTo(toTrackX(u), toTrackY(getTrackHeight(u, safe.h)));
  }
  ctx.lineTo(toTrackX(TRACK_LENGTH), floorY);
  ctx.closePath();
  ctx.fill();

  // Track rail stroke
  ctx.strokeStyle = safe.mu > 0.01 ? getReadableColor('#fbbf24', theme) : palette.axis;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let i = 0; i <= samples; i += 1) {
    const u = (TRACK_LENGTH * i) / samples;
    const x = toTrackX(u);
    const y = toTrackY(getTrackHeight(u, safe.h));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Floor baseline
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(tPadL - 6, floorY);
  ctx.lineTo(dividerX - 6, floorY);
  ctx.stroke();
  ctx.restore();

  // Cart on track
  const cartX = toTrackX(state.u);
  const cartTrackY = toTrackY(getTrackHeight(state.u, safe.h));
  const dydxPx =
    (getTrackSlope(state.u, safe.h) * (maxTrackH / maxRefH)) /
    (trackW / TRACK_LENGTH);
  const angle = Math.atan(-dydxPx);

  ctx.save();
  ctx.translate(cartX, cartTrackY);
  ctx.rotate(angle);
  ctx.fillStyle = palette.blockFill;
  ctx.strokeStyle = colorV;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.rect(-12, -16, 24, 13);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.text;
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${formatRu(safe.m, 0)}кг`, 0, -9.5);

  ctx.fillStyle = colorV;
  ctx.beginPath();
  ctx.arc(-6, -2, 2.5, 0, Math.PI * 2);
  ctx.arc(6, -2, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Top left telemetry
  ctx.save();
  ctx.fillStyle = colorV;
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`v = ${formatRu(state.v, 1)} м/с`, 12, 10);
  ctx.fillStyle = palette.textMuted;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    safe.mu > 0.005 ? `μ = ${formatRu(safe.mu, 2)}` : 'Без трения',
    12,
    25,
  );
  ctx.restore();

  // Divider line
  ctx.save();
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(dividerX, 8);
  ctx.lineTo(dividerX, height - 8);
  ctx.stroke();
  ctx.restore();

  // Right energy bars panel: Ep, Ek, Q
  const chartPadL = dividerX + 10;
  const chartPadR = 10;
  const chartTop = 44;
  const chartBottom = floorY;
  const chartW = Math.max(60, width - chartPadL - chartPadR);
  const chartH = Math.max(50, chartBottom - chartTop);

  ctx.save();
  ctx.fillStyle = palette.text;
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`E = ${formatRu(energies.E_total, 0)} Дж`, chartPadL + chartW / 2, 10);

  // Dashed E_total reference line
  ctx.strokeStyle = palette.gridMinor;
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(chartPadL, chartTop);
  ctx.lineTo(chartPadL + chartW, chartTop);
  ctx.stroke();
  ctx.setLineDash([]);

  // Baseline
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(chartPadL, chartBottom);
  ctx.lineTo(chartPadL + chartW, chartBottom);
  ctx.stroke();

  const bars: Array<{ label: string; value: number; color: string }> = [
    { label: 'Ep', value: energies.Ep, color: colorEp },
    { label: 'Ek', value: energies.Ek, color: colorEk },
    { label: 'Q', value: energies.Q, color: colorQ },
  ];

  const slotW = chartW / bars.length;
  const barW = Math.max(12, Math.min(24, slotW * 0.62));
  bars.forEach((bar, index) => {
    const cx = chartPadL + slotW * index + slotW / 2;
    const ratio = energies.E_total > 0 ? bar.value / energies.E_total : 0;
    const bh = Math.max(0, Math.min(chartH, ratio * chartH));

    ctx.fillStyle = palette.surface;
    ctx.fillRect(cx - barW / 2, chartTop, barW, chartH);

    if (bh > 0.5) {
      ctx.fillStyle = bar.color;
      ctx.fillRect(cx - barW / 2, chartBottom - bh, barW, bh);
    }

    ctx.fillStyle = bar.color;
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(bar.label, cx, chartBottom + 6);

    ctx.fillStyle = palette.text;
    ctx.font = '9px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      formatRu(bar.value, 0),
      cx,
      Math.max(chartTop - 3, chartBottom - bh - 3),
    );
  });
  ctx.restore();
}
