import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export type IdealGasBoxMode = 'mkt' | 'isoprocess' | 'thermo';
export type IsoprocessType = 'isotherm' | 'isobar' | 'isochor';
export type ThermoSubmode = 'first_law' | 'carnot';

export interface IdealGasBoxParams {
  V: number; // Liters (e.g. 2..10)
  T: number; // Kelvin (e.g. 150..900)
  nu?: number; // Moles (default 1)
  mode?: IdealGasBoxMode;
  processType?: IsoprocessType;
  thermoSubmode?: ThermoSubmode;
  Q?: number; // Supplied heat (J) for thermo first_law
  A?: number; // Work done by gas (J) for thermo first_law
  T1?: number; // Heater temperature (K) for Carnot
  T2?: number; // Cooler temperature (K) for Carnot
}

export interface GasParticle {
  id: number;
  x: number; // normalized 0..1 across cylinder width
  y: number; // normalized 0..1 within current piston height
  vx: number;
  vy: number;
}

export interface IdealGasBoxState {
  t: number;
  particles: GasParticle[];
  running: boolean;
}

export interface DrawIdealGasBoxOptions {
  params: IdealGasBoxParams;
  state: IdealGasBoxState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

export interface ThermoMetrics {
  Q: number;
  A: number;
  deltaU: number;
  T1: number;
  T2: number;
  efficiencyPercent: number;
}

const GAS_CONSTANT_R = 8.31; // J/(mol*K) -> kPa*L/(mol*K)
const V_MAX_LITERS = 10;
const MAX_PRESSURE_KPA = 1600;

function formatRu(value: number, digits = 0): string {
  const clean = Math.abs(value) < 0.005 ? 0 : value;
  return clean.toFixed(digits).replace('.', ',');
}

function sanitizeParams(params: IdealGasBoxParams) {
  const V = Number.isFinite(params.V) && params.V > 0.5 ? Math.min(V_MAX_LITERS, params.V) : 5;
  const T = Number.isFinite(params.T) && params.T > 20 ? Math.min(1200, params.T) : 300;
  const nu = Number.isFinite(params.nu) && (params.nu ?? 0) > 0.1 ? Math.min(3, params.nu!) : 1;
  const mode: IdealGasBoxMode =
    params.mode === 'isoprocess' || params.mode === 'thermo' ? params.mode : 'mkt';
  const processType: IsoprocessType =
    params.processType === 'isobar' || params.processType === 'isochor'
      ? params.processType
      : 'isotherm';
  const thermoSubmode: ThermoSubmode =
    params.thermoSubmode === 'carnot' ||
    (params.T1 !== undefined && params.T2 !== undefined)
      ? 'carnot'
      : 'first_law';
  const Q = Number.isFinite(params.Q) ? params.Q! : 0;
  const A = Number.isFinite(params.A) ? params.A! : 0;
  const T1 = Number.isFinite(params.T1) && params.T1! > 0 ? params.T1! : 600;
  const T2 = Number.isFinite(params.T2) && params.T2! >= 0 ? params.T2! : 300;

  return { V, T, nu, mode, processType, thermoSubmode, Q, A, T1, T2 };
}

/** Ideal gas pressure p = nu * R * T / V in kPa (with V in liters). */
export function computeIdealGasPressureKpa(params: IdealGasBoxParams): number {
  const safe = sanitizeParams(params);
  return (safe.nu * GAS_CONSTANT_R * safe.T) / safe.V;
}

export function computeThermoMetrics(params: IdealGasBoxParams): ThermoMetrics {
  const safe = sanitizeParams(params);
  const deltaU = safe.Q - safe.A;
  const efficiencyPercent =
    safe.T1 > 0
      ? Math.max(0, Math.min(100, ((safe.T1 - safe.T2) / safe.T1) * 100))
      : 0;
  return {
    Q: safe.Q,
    A: safe.A,
    deltaU,
    T1: safe.T1,
    T2: safe.T2,
    efficiencyPercent,
  };
}

export function createInitialIdealGasBoxState(
  params: IdealGasBoxParams = { V: 5, T: 300, nu: 1 },
): IdealGasBoxState {
  const safe = sanitizeParams(params);
  const count = Math.max(10, Math.min(40, Math.round(safe.nu * 22)));
  const particles: GasParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    const angle = ((i * 137.508) % 360) * (Math.PI / 180);
    const fx = ((i * 0.6180339) % 1) * 0.84 + 0.08;
    const fy = (((i + 3) * 0.381966) % 1) * 0.82 + 0.09;
    particles.push({
      id: i,
      x: fx,
      y: fy,
      vx: Math.cos(angle),
      vy: Math.sin(angle),
    });
  }

  return { t: 0, particles, running: true };
}

export function stepIdealGasBoxState(
  state: IdealGasBoxState,
  params: IdealGasBoxParams,
  rawDt: number,
): IdealGasBoxState {
  if (!state.running) {
    return state;
  }
  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }

  const safe = sanitizeParams(params);
  const baseSpeed = 0.55 * Math.sqrt(safe.T / 300);
  const heightRatio = Math.max(0.2, safe.V / V_MAX_LITERS);

  const particles = state.particles.map((p) => {
    let nx = p.x + p.vx * baseSpeed * dt;
    let ny = p.y + (p.vy * baseSpeed * dt) / heightRatio;
    let nvx = p.vx;
    let nvy = p.vy;

    if (nx < 0.04) {
      nx = 0.04;
      nvx = Math.abs(nvx);
    } else if (nx > 0.96) {
      nx = 0.96;
      nvx = -Math.abs(nvx);
    }

    if (ny < 0.04) {
      ny = 0.04;
      nvy = Math.abs(nvy);
    } else if (ny > 0.96) {
      ny = 0.96;
      nvy = -Math.abs(nvy);
    }

    return { ...p, x: nx, y: ny, vx: nvx, vy: nvy };
  });

  return { ...state, t: state.t + dt, particles };
}

function drawVerticalArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y1: number,
  y2: number,
  color: string,
  label: string,
  alignRight = false,
): void {
  const dy = y2 - y1;
  if (Math.abs(dy) < 5) {
    return;
  }
  const dir = dy >= 0 ? 1 : -1;
  const head = 6;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, y2);
  ctx.lineTo(x - 4, y2 - dir * head);
  ctx.lineTo(x + 4, y2 - dir * head);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = alignRight ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, alignRight ? x - 7 : x + 7, (y1 + y2) / 2);
  ctx.restore();
}

export function drawIdealGasBoxScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawIdealGasBoxOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const safe = sanitizeParams(params);
  const pressureKpa = computeIdealGasPressureKpa(safe);

  const colorP = getReadableColor(symbols.p?.color ?? '#38bdf8', theme);
  const colorT = getReadableColor(symbols.T?.color ?? '#fb7185', theme);
  const colorV = getReadableColor(symbols.V?.color ?? '#34d399', theme);
  const colorParticle = getReadableColor(
    symbols.particle?.color ?? symbols.v?.color ?? '#fbbf24',
    theme,
  );
  const colorQ = getReadableColor(symbols.Q?.color ?? '#fb7185', theme);
  const colorA = getReadableColor(symbols.A?.color ?? '#34d399', theme);
  const colorDU = getReadableColor(symbols.dU?.color ?? symbols.U?.color ?? '#fbbf24', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Cylinder geometry (slightly narrower in isoprocess/thermo to leave generous room for graph/bars)
  const cylLeft = 22;
  const cylW = Math.round(width * (safe.mode === 'mkt' ? 0.56 : 0.36));
  const cylTop = safe.mode === 'thermo' ? 40 : 34;
  const cylBottom = safe.mode === 'thermo' ? height - 38 : height - 24;
  const cylMaxH = Math.max(70, cylBottom - cylTop);
  const heightRatio = Math.max(0.18, Math.min(1, safe.V / V_MAX_LITERS));
  const gasH = Math.max(24, cylMaxH * heightRatio);
  const pistonY = cylBottom - gasH;

  // Header
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = colorV;
  ctx.fillText(`V = ${formatRu(safe.V, 1)} л`, cylLeft, 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(
    safe.mode === 'mkt' ? `ν = ${formatRu(safe.nu, 1)} моль` : `${formatRu(pressureKpa, 0)} кПа`,
    cylLeft + cylW,
    10,
  );
  ctx.restore();

  // Subtle gas volume tint
  ctx.save();
  ctx.fillStyle =
    theme === 'light'
      ? `rgba(56, 189, 248, ${(0.06 + (safe.T / 900) * 0.08).toFixed(2)})`
      : `rgba(56, 189, 248, ${(0.06 + (safe.T / 900) * 0.1).toFixed(2)})`;
  ctx.fillRect(cylLeft, pistonY, cylW, gasH);

  // Particles inside cylinder
  ctx.fillStyle = colorParticle;
  for (const p of state.particles) {
    const px = cylLeft + p.x * cylW;
    const py = cylBottom - p.y * gasH;
    ctx.beginPath();
    ctx.arc(px, py, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cylinder walls (left, bottom, right)
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cylLeft, cylTop);
  ctx.lineTo(cylLeft, cylBottom);
  ctx.lineTo(cylLeft + cylW, cylBottom);
  ctx.lineTo(cylLeft + cylW, cylTop);
  ctx.stroke();

  // Piston head & rod
  const pistonH = 11;
  ctx.fillStyle = palette.blockFill;
  ctx.strokeStyle = palette.blockStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(cylLeft + 2, pistonY - pistonH, cylW - 4, pistonH);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cylLeft + cylW / 2, pistonY - pistonH);
  ctx.lineTo(cylLeft + cylW / 2, Math.max(cylTop - 4, pistonY - pistonH - 20));
  ctx.stroke();

  // Volume ticks along left wall
  ctx.fillStyle = palette.axisText;
  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let v = 2; v <= V_MAX_LITERS; v += 2) {
    const vy = cylBottom - (v / V_MAX_LITERS) * cylMaxH;
    ctx.fillText(`${v}`, cylLeft - 5, vy);
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cylLeft, vy);
    ctx.lineTo(cylLeft + 4, vy);
    ctx.stroke();
  }
  ctx.restore();

  const panelLeft = cylLeft + cylW + 18;
  const panelW = Math.max(82, width - panelLeft - 12);

  if (safe.mode === 'mkt') {
    // --- MKT MODE (original manometer + thermometer, preserved cleanly for mol-02) ---
    const dialCx = panelLeft + panelW * 0.36;
    const dialCy = cylTop + 42;
    const dialR = Math.min(30, Math.max(22, panelW * 0.28));
    const pRatio = Math.max(0, Math.min(1, pressureKpa / MAX_PRESSURE_KPA));

    ctx.save();
    ctx.fillStyle = palette.surface;
    ctx.strokeStyle = palette.axis;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialCx, dialCy, dialR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = colorP;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(
      dialCx,
      dialCy,
      dialR - 5,
      Math.PI * 0.75,
      Math.PI * 0.75 + pRatio * Math.PI * 1.5,
    );
    ctx.stroke();

    const needleAngle = Math.PI * 0.75 + pRatio * Math.PI * 1.5;
    ctx.strokeStyle = palette.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(dialCx, dialCy);
    ctx.lineTo(
      dialCx + (dialR - 7) * Math.cos(needleAngle),
      dialCy + (dialR - 7) * Math.sin(needleAngle),
    );
    ctx.stroke();
    ctx.fillStyle = colorP;
    ctx.beginPath();
    ctx.arc(dialCx, dialCy, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colorP;
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${formatRu(pressureKpa, 0)} кПа`, dialCx, dialCy + dialR + 6);
    ctx.fillStyle = palette.textMuted;
    ctx.font = '9.5px system-ui, -apple-system, sans-serif';
    ctx.fillText('Манометр (p)', dialCx, dialCy + dialR + 21);
    ctx.restore();

    const thermoX = panelLeft + panelW * 0.8;
    const thermoTop = cylTop + 8;
    const thermoBottom = cylBottom - 24;
    const thermoH = Math.max(60, thermoBottom - thermoTop);
    const tRatio = Math.max(0.05, Math.min(1, (safe.T - 100) / 850));

    ctx.save();
    ctx.fillStyle = palette.surface;
    ctx.strokeStyle = palette.axis;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.rect(thermoX - 5, thermoTop, 10, thermoH);
    ctx.fill();
    ctx.stroke();

    const fillH = thermoH * tRatio;
    ctx.fillStyle = colorT;
    ctx.beginPath();
    ctx.rect(thermoX - 3, thermoBottom - fillH, 6, fillH);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(thermoX, thermoBottom + 6, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = colorT;
    ctx.fillText(`${formatRu(safe.T, 0)} К`, thermoX, thermoBottom + 18);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = palette.textMuted;
    ctx.font = '10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Скорость частиц ∝ √T', cylLeft, height - 5);
    ctx.restore();
    return;
  }

  if (safe.mode === 'isoprocess') {
    // --- ISOPROCESS MODE: live p(V) graph ---
    const gPadL = panelLeft + 26;
    const gPadR = width - 14;
    const gTop = cylTop + 14;
    const gBottom = cylBottom - 10;
    const gW = Math.max(60, gPadR - gPadL);
    const gH = Math.max(70, gBottom - gTop);
    const pGraphMax = Math.max(1200, Math.ceil((pressureKpa * 1.25) / 200) * 200);

    const toGX = (v: number) => gPadL + (v / V_MAX_LITERS) * gW;
    const toGY = (p: number) => gBottom - Math.min(1, Math.max(0, p / pGraphMax)) * gH;

    // Header label
    const procLabel =
      safe.processType === 'isotherm'
        ? `Изотерма (T = ${formatRu(safe.T, 0)} К)`
        : safe.processType === 'isobar'
          ? `Изобара (p = ${formatRu(pressureKpa, 0)} кПа)`
          : `Изохора (V = ${formatRu(safe.V, 1)} л)`;

    ctx.save();
    ctx.fillStyle = colorP;
    ctx.font = 'bold 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(procLabel, width - 12, 10);

    // Grid
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.font = '9px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = palette.axisText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let v = 2; v <= V_MAX_LITERS; v += 2) {
      const gx = toGX(v);
      ctx.beginPath();
      ctx.moveTo(gx, gTop);
      ctx.lineTo(gx, gBottom);
      ctx.stroke();
      ctx.fillText(String(v), gx, gBottom + 4);
    }
    ctx.fillText('V, л', gPadL + gW / 2, gBottom + 16);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const pSteps = 3;
    for (let i = 1; i <= pSteps; i += 1) {
      const pv = Math.round((pGraphMax * i) / pSteps);
      const gy = toGY(pv);
      ctx.beginPath();
      ctx.moveTo(gPadL, gy);
      ctx.lineTo(gPadR, gy);
      ctx.stroke();
      ctx.fillText(String(pv), gPadL - 4, gy);
    }

    // Axes
    ctx.strokeStyle = palette.axis;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(gPadL, gTop);
    ctx.lineTo(gPadL, gBottom);
    ctx.lineTo(gPadR, gBottom);
    ctx.stroke();

    ctx.fillStyle = colorP;
    ctx.font = 'bold 9.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('p, кПа', gPadL + 4, gTop - 2);

    // Process curve
    ctx.strokeStyle =
      safe.processType === 'isotherm'
        ? colorT
        : safe.processType === 'isobar'
          ? colorP
          : colorV;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (safe.processType === 'isotherm') {
      const samples = 48;
      let started = false;
      for (let i = 0; i <= samples; i += 1) {
        const v = 1 + ((V_MAX_LITERS - 1) * i) / samples;
        const p = (safe.nu * GAS_CONSTANT_R * safe.T) / v;
        if (p > pGraphMax) continue;
        const gx = toGX(v);
        const gy = toGY(p);
        if (!started) {
          ctx.moveTo(gx, gy);
          started = true;
        } else {
          ctx.lineTo(gx, gy);
        }
      }
    } else if (safe.processType === 'isobar') {
      const gy = toGY(pressureKpa);
      ctx.moveTo(toGX(1), gy);
      ctx.lineTo(toGX(V_MAX_LITERS), gy);
    } else {
      const gx = toGX(safe.V);
      ctx.moveTo(gx, gBottom);
      ctx.lineTo(gx, gTop);
    }
    ctx.stroke();

    // Dashed drop lines to live point (V, p)
    const curX = toGX(safe.V);
    const curY = toGY(pressureKpa);
    ctx.strokeStyle = palette.gridMinor;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(curX, gBottom);
    ctx.lineTo(curX, curY);
    ctx.lineTo(gPadL, curY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active state dot
    ctx.fillStyle = colorParticle;
    ctx.strokeStyle = palette.bg;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // --- THERMO MODE: Q = dU + A (or Carnot heat engine) ---
  const thermo = computeThermoMetrics(safe);

  if (safe.thermoSubmode === 'first_law') {
    // Heat indicator coil below cylinder
    ctx.save();
    ctx.strokeStyle = thermo.Q > 0 ? colorQ : palette.axis;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const coilY = cylBottom + 12;
    ctx.moveTo(cylLeft + 10, coilY);
    for (let i = 0; i < 6; i += 1) {
      const cx = cylLeft + 14 + ((cylW - 28) * i) / 5;
      ctx.lineTo(cx, i % 2 === 0 ? coilY - 4 : coilY + 4);
    }
    ctx.lineTo(cylLeft + cylW - 10, coilY);
    ctx.stroke();

    if (Math.abs(thermo.Q) > 1) {
      drawVerticalArrow(
        ctx,
        cylLeft + cylW / 2,
        cylBottom + 28,
        cylBottom + 4,
        colorQ,
        `Q=${formatRu(thermo.Q)}`,
      );
    }

    // Work arrow A above piston
    if (Math.abs(thermo.A) > 1) {
      const isExp = thermo.A > 0;
      drawVerticalArrow(
        ctx,
        cylLeft + cylW / 2 + 12,
        isExp ? pistonY - 12 : pistonY - 36,
        isExp ? pistonY - 36 : pistonY - 12,
        colorA,
        `A=${formatRu(thermo.A)}`,
      );
    }
    ctx.restore();

    // Right panel: Q, dU, A vertical balance bars
    ctx.save();
    ctx.fillStyle = palette.text;
    ctx.font = 'bold 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('Q = ΔU + A (Дж)', panelLeft + panelW / 2, 10);

    const chartTop = cylTop + 16;
    const chartBottom = cylBottom;
    const chartH = Math.max(60, chartBottom - chartTop);
    const maxAbs = Math.max(600, Math.abs(thermo.Q), Math.abs(thermo.A), Math.abs(thermo.deltaU));
    const zeroY = chartTop + chartH * 0.68;

    ctx.strokeStyle = palette.axis;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(panelLeft, zeroY);
    ctx.lineTo(width - 10, zeroY);
    ctx.stroke();

    const bars = [
      { label: 'Q', val: thermo.Q, color: colorQ },
      { label: 'ΔU', val: thermo.deltaU, color: colorDU },
      { label: 'A', val: thermo.A, color: colorA },
    ];
    const slotW = (width - 10 - panelLeft) / bars.length;
    const barW = Math.max(16, Math.min(30, slotW * 0.62));
    const posMaxPx = zeroY - chartTop - 16;
    const negMaxPx = chartBottom - zeroY - 14;

    bars.forEach((bar, idx) => {
      const cx = panelLeft + slotW * idx + slotW / 2;
      const ratio = bar.val / maxAbs;
      const bh =
        ratio >= 0
          ? Math.min(posMaxPx, ratio * posMaxPx)
          : -Math.min(negMaxPx, Math.abs(ratio) * negMaxPx);

      ctx.fillStyle = bar.color;
      if (bh >= 0) {
        ctx.fillRect(cx - barW / 2, zeroY - bh, barW, Math.max(2, bh));
      } else {
        ctx.fillRect(cx - barW / 2, zeroY, barW, Math.max(2, -bh));
      }

      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = bar.color;
      ctx.fillText(bar.label, cx, chartBottom + 6);

      ctx.fillStyle = palette.text;
      ctx.font = '9.5px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = bh >= 0 ? 'bottom' : 'top';
      ctx.fillText(
        formatRu(bar.val, 0),
        cx,
        bh >= 0 ? zeroY - bh - 3 : zeroY - bh + 3,
      );
    });
    ctx.restore();
  } else {
    // Carnot efficiency diagram: Heater T1 -> Engine -> Cooler T2
    const cx = panelLeft + panelW / 2;
    const boxW = Math.min(110, panelW - 8);
    ctx.save();
    ctx.fillStyle = colorT;
    ctx.font = 'bold 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`η = ${formatRu(thermo.efficiencyPercent, 1)}%`, cx, 10);

    // T1 box
    ctx.fillStyle = palette.surface;
    ctx.strokeStyle = colorQ;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(cx - boxW / 2, cylTop + 4, boxW, 28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colorQ;
    ctx.textBaseline = 'middle';
    ctx.fillText(`T₁ = ${formatRu(thermo.T1)} К`, cx, cylTop + 18);

    // Engine circle
    const engY = (cylTop + 32 + (cylBottom - 28)) / 2;
    ctx.strokeStyle = colorA;
    ctx.beginPath();
    ctx.arc(cx, engY, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colorA;
    ctx.fillText('A', cx, engY);

    // T2 box
    ctx.strokeStyle = colorP;
    ctx.beginPath();
    ctx.rect(cx - boxW / 2, cylBottom - 28, boxW, 28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colorP;
    ctx.fillText(`T₂ = ${formatRu(thermo.T2)} К`, cx, cylBottom - 14);
    ctx.restore();
  }
}
