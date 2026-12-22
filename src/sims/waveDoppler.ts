import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export type WaveDopplerMode = 'sound' | 'redshift';

export interface WaveDopplerParams {
  f0: number; // Emitted frequency (Hz)
  v_wave: number; // Wave speed in medium (m/s, 340 for sound)
  v_s: number; // Source velocity toward front observer (m/s; negative = receding)
  r_mpc?: number; // Galaxy distance in Mpc (used in 'redshift' mode)
  H?: number; // Hubble constant in km/(s*Mpc), default 70
  mode?: WaveDopplerMode;
}

export interface HubbleMetrics {
  rMpc: number;
  H: number;
  vKms: number;
  z: number; // v / c
}

export interface DopplerMetrics {
  f0: number;
  vWave: number;
  vS: number;
  beta: number; // v_s / v_wave
  fFront: number; // Observer ahead of source
  fBack: number; // Observer behind source
  lambda0: number;
  lambdaFront: number;
  lambdaBack: number;
  zRedshift: number; // (lambdaBack - lambda0) / lambda0
}

export interface WaveDopplerState {
  t: number;
  running: boolean;
}

export interface DrawWaveDopplerOptions {
  params: WaveDopplerParams;
  state: WaveDopplerState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

function formatRu(value: number, digits = 0): string {
  return value.toFixed(digits).replace('.', ',');
}

export function computeDopplerMetrics(params: WaveDopplerParams): DopplerMetrics {
  const f0 = Number.isFinite(params.f0) ? Math.max(1, params.f0) : 440;
  const vWave = Number.isFinite(params.v_wave) ? Math.max(1, params.v_wave) : 340;
  const maxVs = 0.85 * vWave;
  const vS = Number.isFinite(params.v_s)
    ? Math.max(-maxVs, Math.min(maxVs, params.v_s))
    : 0;
  const beta = vS / vWave;

  const fFront = f0 * (vWave / Math.max(0.15 * vWave, vWave - vS));
  const fBack = f0 * (vWave / Math.max(0.15 * vWave, vWave + vS));
  const lambda0 = vWave / f0;
  const lambdaFront = vWave / fFront;
  const lambdaBack = vWave / fBack;
  const zRedshift = (lambdaBack - lambda0) / lambda0;

  return {
    f0,
    vWave,
    vS,
    beta,
    fFront,
    fBack,
    lambda0,
    lambdaFront,
    lambdaBack,
    zRedshift,
  };
}

export function computeHubbleMetrics(params: WaveDopplerParams): HubbleMetrics {
  const rMpc = Number.isFinite(params.r_mpc) ? Math.max(0, params.r_mpc!) : 200;
  const H = Number.isFinite(params.H) ? Math.max(1, params.H!) : 70;
  const vKms = H * rMpc;
  const z = vKms / 300000;
  return { rMpc, H, vKms, z };
}

export function createInitialWaveDopplerState(): WaveDopplerState {
  return { t: 0, running: true };
}

export function stepWaveDopplerState(
  state: WaveDopplerState,
  rawDt: number,
): WaveDopplerState {
  if (!state.running) {
    return state;
  }
  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }
  return { ...state, t: state.t + dt };
}

const SPECTRUM_BANDS: ReadonlyArray<{ frac: number; color: string }> = [
  { frac: 0.0, color: '#6d28d9' },
  { frac: 0.14, color: '#2563eb' },
  { frac: 0.28, color: '#06b6d4' },
  { frac: 0.44, color: '#22c55e' },
  { frac: 0.62, color: '#eab308' },
  { frac: 0.78, color: '#f97316' },
  { frac: 0.9, color: '#ef4444' },
];

const HYDROGEN_LINES_NM = [434, 486, 656];

function drawRedshiftMode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawWaveDopplerOptions,
): void {
  const { params, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeHubbleMetrics(params);

  const rColor = getReadableColor(symbols.r?.color ?? '#34d399', theme);
  const vColor = getReadableColor(symbols.v?.color ?? '#fb7185', theme);
  const hColor = getReadableColor(symbols.H?.color ?? '#fbbf24', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = rColor;
  ctx.fillText(`r = ${formatRu(metrics.rMpc, 0)} Мпк`, 12, 8);

  ctx.textAlign = 'center';
  ctx.fillStyle = vColor;
  ctx.fillText(`v = ${formatRu(metrics.vKms, 0)} км/с`, width * 0.52, 8);

  ctx.textAlign = 'right';
  ctx.fillStyle = hColor;
  ctx.fillText(`z ≈ ${formatRu(metrics.z, 3)}`, width - 12, 8);
  ctx.restore();

  // Visible spectrum bars (400..700 nm)
  const specL = 16;
  const specW = width - 32;
  const bandH = 22;
  const refY = 44;
  const galY = 86;
  const nmToX = (nm: number) => specL + ((nm - 400) / 300) * specW;

  const drawSpectrumBar = (y: number, label: string, shiftFactor: number) => {
    ctx.save();
    ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = palette.textMuted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, specL, y - 3);

    // Paint discrete spectrum segments
    const segs = 28;
    const segW = specW / segs;
    for (let i = 0; i < segs; i += 1) {
      const f = i / segs;
      let col = SPECTRUM_BANDS[SPECTRUM_BANDS.length - 1]!.color;
      for (let b = 0; b < SPECTRUM_BANDS.length; b += 1) {
        if (f >= SPECTRUM_BANDS[b]!.frac) col = SPECTRUM_BANDS[b]!.color;
      }
      ctx.fillStyle = col;
      ctx.fillRect(specL + i * segW, y, segW + 0.6, bandH);
    }

    // Hydrogen absorption lines (visually scaled slightly so small z is easy to see)
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2.4;
    for (const nm0 of HYDROGEN_LINES_NM) {
      const nm = nm0 * (1 + shiftFactor);
      if (nm >= 400 && nm <= 700) {
        const lx = nmToX(nm);
        ctx.beginPath();
        ctx.moveTo(lx, y);
        ctx.lineTo(lx, y + bandH);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(specL, y, specW, bandH);
    ctx.stroke();
    ctx.restore();
  };

  drawSpectrumBar(refY, 'Эталонный спектр (лаборатория)', 0);
  // Amplify visual shift modestly (1.0x -> up to ~0.06 shift visible clearly at 500 Mpc)
  drawSpectrumBar(galY, 'Спектр галактики (красное смещение →)', metrics.z * 0.6);

  // Bottom plot: Hubble law v(r)
  const pLeft = 42;
  const pRight = width - 16;
  const pTop = 128;
  const pBottom = height - 22;
  const pW = Math.max(120, pRight - pLeft);
  const pH = Math.max(54, pBottom - pTop);
  const maxR = 500;
  const maxV = 35000;
  const toX = (r: number) => pLeft + (Math.max(0, Math.min(maxR, r)) / maxR) * pW;
  const toY = (v: number) => pBottom - (Math.max(0, Math.min(maxV, v)) / maxV) * pH;

  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(pLeft, pTop);
  ctx.lineTo(pLeft, pBottom);
  ctx.lineTo(pRight, pBottom);
  ctx.stroke();

  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.axisText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const r of [0, 250, 500]) {
    ctx.fillText(`${r}`, toX(r), pBottom + 3);
  }
  ctx.fillStyle = palette.textMuted;
  ctx.fillText('r, Мпк', pLeft + pW / 2, pBottom + 12);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('0', pLeft - 5, toY(0));
  ctx.fillText('35к', pLeft - 5, toY(35000));

  // Hubble straight line
  ctx.strokeStyle = hColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(toX(0), toY(0));
  ctx.lineTo(toX(maxR), toY(metrics.H * maxR));
  ctx.stroke();

  // Crosshairs + galaxy point
  const gx = toX(metrics.rMpc);
  const gy = toY(metrics.vKms);
  ctx.strokeStyle = vColor;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(pLeft, gy);
  ctx.lineTo(gx, gy);
  ctx.moveTo(gx, pBottom);
  ctx.lineTo(gx, gy);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = vColor;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(gx, gy, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawWaveDopplerScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawWaveDopplerOptions,
): void {
  if (options.params.mode === 'redshift') {
    drawRedshiftMode(ctx, width, height, options);
    return;
  }

  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeDopplerMetrics(params);
  const mode: WaveDopplerMode = params.mode === 'redshift' ? 'redshift' : 'sound';

  const colorF0 = getReadableColor(symbols.f0?.color ?? '#fbbf24', theme);
  const colorFPrime = getReadableColor(
    symbols.f_obs?.color ?? (mode === 'redshift' ? '#38bdf8' : '#22d3ee'),
    theme,
  );
  const colorRedshift = getReadableColor('#fb7185', theme);
  const colorVs = getReadableColor(symbols.v_s?.color ?? '#34d399', theme);
  const colorFrontRing =
    mode === 'redshift'
      ? getReadableColor('#38bdf8', theme)
      : getReadableColor('#38bdf8', theme);
  const colorBackRing =
    mode === 'redshift' ? colorRedshift : palette.axis;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = colorF0;
  ctx.fillText(`f₀ = ${formatRu(metrics.f0, 0)} Гц`, 12, 9);

  ctx.textAlign = 'center';
  ctx.fillStyle = colorVs;
  ctx.fillText(`v_s = ${formatRu(metrics.vS, 0)} м/с`, width * 0.48, 9);

  ctx.textAlign = 'right';
  if (mode === 'redshift') {
    ctx.fillStyle = colorRedshift;
    ctx.fillText(`z ≈ ${formatRu(metrics.zRedshift, 2)}`, width - 12, 9);
  } else {
    ctx.fillStyle = colorFPrime;
    ctx.fillText(`f′ = ${formatRu(metrics.fFront, 0)} Гц`, width - 12, 9);
  }
  ctx.restore();

  // Wave field region (top ~70%)
  const fieldTop = 30;
  const fieldBottom = Math.floor(height * 0.7);
  const fieldH = Math.max(80, fieldBottom - fieldTop);
  const sourceX = Math.floor(width * (0.48 + metrics.beta * 0.14));
  const sourceY = fieldTop + fieldH * 0.5;
  const observerX = width - 22;

  // Expanding wavefront circles in steady-state co-moving geometry
  const ringCount = 8;
  const periodVis = 0.46; // visual emission period in seconds
  const waveSpeedVis = 56; // visual wavefront speed in px/s
  const phase = (state.t / periodVis) % 1;

  ctx.save();
  // Clip wavefronts inside wave field box
  ctx.beginPath();
  ctx.rect(6, fieldTop, width - 12, fieldH);
  ctx.fillStyle = palette.surface;
  ctx.fill();

  for (let i = 0; i < ringCount; i += 1) {
    const age = (i + phase) * periodVis;
    const radius = waveSpeedVis * age;
    // Center drifts backward by v_s * age relative to current source position
    const cx = sourceX - metrics.beta * waveSpeedVis * age;
    if (radius > Math.max(width, fieldH) * 0.95) continue;
    const alpha = Math.max(0.14, 0.85 - (i + phase) / ringCount);

    ctx.globalAlpha = alpha;
    ctx.strokeStyle =
      cx < sourceX - 4 && mode === 'redshift'
        ? colorBackRing
        : metrics.beta > 0.05
          ? colorFrontRing
          : colorBackRing;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, sourceY, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Subtle field border
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.rect(6, fieldTop, width - 12, fieldH);
  ctx.stroke();

  // Compression / stretching labels inside field
  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = mode === 'redshift' ? colorRedshift : palette.textMuted;
  ctx.fillText(
    mode === 'redshift' ? '← Красное смещение (λ↑)' : '← Сзади (λ↑, f↓)',
    12,
    fieldTop + 5,
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = colorFPrime;
  ctx.fillText(
    mode === 'redshift' ? 'Синее смещение (λ↓) →' : 'Спереди (λ↓, f↑) →',
    width - 12,
    fieldTop + 5,
  );

  // Source velocity vector arrow v_s
  if (Math.abs(metrics.beta) > 0.04) {
    const arrowLen = Math.max(12, Math.abs(metrics.beta) * 44);
    const dir = metrics.beta >= 0 ? 1 : -1;
    const endX = sourceX + dir * arrowLen;
    ctx.strokeStyle = colorVs;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sourceX, sourceY);
    ctx.lineTo(endX, sourceY);
    ctx.moveTo(endX - dir * 5, sourceY - 3.5);
    ctx.lineTo(endX, sourceY);
    ctx.lineTo(endX - dir * 5, sourceY + 3.5);
    ctx.stroke();
  }

  // Wave source dot
  ctx.fillStyle = colorF0;
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(sourceX, sourceY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Observer icon on the right
  ctx.fillStyle = colorFPrime;
  ctx.beginPath();
  ctx.arc(observerX, sourceY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colorFPrime;
  ctx.fillText('Набл.', observerX - 4, sourceY + 8);
  ctx.restore();

  // --- BOTTOM: RECEIVER OSCILLOGRAM ---
  const oscTop = fieldBottom + 10;
  const oscBottom = height - 8;
  const oscH = Math.max(36, oscBottom - oscTop);
  const oscMidY = oscTop + oscH * 0.56;
  const oscLeft = 10;
  const oscRight = width - 10;
  const oscW = oscRight - oscLeft;

  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(oscLeft, oscTop, oscW, oscH);
  ctx.fill();
  ctx.stroke();

  // Zero centerline
  ctx.strokeStyle = palette.grid;
  ctx.beginPath();
  ctx.moveTo(oscLeft, oscMidY);
  ctx.lineTo(oscRight, oscMidY);
  ctx.stroke();

  // Scrolling sinusoidal waveform proportional to received frequency fFront / f0
  const freqRatio = metrics.fFront / metrics.f0;
  const amp = Math.max(8, oscH * 0.28);
  const samples = 110;
  ctx.strokeStyle = colorFPrime;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= samples; i += 1) {
    const frac = i / samples;
    const x = oscLeft + 4 + frac * (oscW - 8);
    const wavePhase = frac * Math.PI * 2 * 5 * freqRatio - state.t * 9 * freqRatio;
    const y = oscMidY + Math.sin(wavePhase) * amp;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Oscillogram label
  ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(
    `Осциллограмма у наблюдателя: λ ≈ ${formatRu(metrics.lambdaFront, 2)} м`,
    oscLeft + 6,
    oscTop + 3,
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = colorFPrime;
  ctx.fillText(`f′ = ${formatRu(metrics.fFront, 0)} Гц`, oscRight - 6, oscTop + 3);
  ctx.restore();
}