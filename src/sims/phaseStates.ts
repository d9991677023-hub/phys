import type { Theme } from '../engine/theme';
import type { SymbolDef } from '../schema/lessonSchema';
import { getCanvasPalette, getReadableColor } from './canvasTheme';
import { clampSimDt } from './SimCanvas';

export type PhaseStatesMode = 'states' | 'vapor';
export type MatterState = 'solid' | 'liquid' | 'gas' | 'plasma';

export interface PhaseStatesParams {
  T: number; // Temperature in Kelvin
  p?: number; // Vapor partial pressure in kPa (used in 'vapor' mode)
  mode?: PhaseStatesMode;
}

export interface VaporMetrics {
  tempK: number;
  tempC: number;
  p: number;
  p0: number;
  phi: number; // Relative humidity 0..100%
  isSaturated: boolean;
}

export interface PhaseParticle {
  id: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1 (0 = bottom, 1 = top)
  vx: number;
  vy: number;
  anchorX: number;
  anchorY: number;
  phase: number;
  charge: 'neutral' | 'ion' | 'electron';
}

export interface PhaseStatesState {
  t: number;
  particles: PhaseParticle[];
  running: boolean;
}

export interface DrawPhaseStatesOptions {
  params: PhaseStatesParams;
  state: PhaseStatesState;
  symbols: Record<string, SymbolDef>;
  theme?: Theme;
}

export const STATE_LABELS: Record<MatterState, string> = {
  solid: 'Твёрдое тело',
  liquid: 'Жидкость',
  gas: 'Газ',
  plasma: 'Плазма',
};

const STATE_ACCENTS: Record<MatterState, string> = {
  solid: '#60a5fa',
  liquid: '#38bdf8',
  gas: '#fbbf24',
  plasma: '#fb7185',
};

export function classifyMatterState(tempK: number): MatterState {
  if (tempK < 273) return 'solid';
  if (tempK < 373) return 'liquid';
  if (tempK < 1000) return 'gas';
  return 'plasma';
}

/**
 * Давление насыщенного водяного пара (в кПа) по формуле Магнуса–Тетенса.
 */
export function saturationVaporPressureKpa(tempK: number): number {
  const safeTempK = Number.isFinite(tempK) ? tempK : 298;
  const tempC = Math.max(-20, Math.min(100, safeTempK - 273));
  return 0.6108 * Math.exp((17.27 * tempC) / (tempC + 237.3));
}

export function computeVaporMetrics(params: PhaseStatesParams): VaporMetrics {
  const tempK = Number.isFinite(params.T) ? Math.max(253, Math.min(373, params.T)) : 298;
  const tempC = tempK - 273;
  const p0 = saturationVaporPressureKpa(tempK);
  const p = Number.isFinite(params.p) ? Math.max(0, params.p!) : 1.5;
  const phi = Math.min(100, (p / Math.max(0.01, p0)) * 100);
  return {
    tempK,
    tempC,
    p,
    p0,
    phi,
    isSaturated: phi >= 99.5,
  };
}

function formatRu(value: number, digits = 0): string {
  return value.toFixed(digits).replace('.', ',');
}

export function createInitialPhaseStatesState(): PhaseStatesState {
  const particles: PhaseParticle[] = [];
  const cols = 7;
  const rows = 4; // 28 particles total

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const id = r * cols + c;
      const anchorX = 0.14 + (c / (cols - 1)) * 0.72;
      const anchorY = 0.1 + (r / (rows - 1)) * 0.28;
      // Deterministic pseudo-random velocity direction
      const angle = ((id * 137.508) % 360) * (Math.PI / 180);
      particles.push({
        id,
        x: anchorX,
        y: anchorY,
        vx: Math.cos(angle),
        vy: Math.sin(angle),
        anchorX,
        anchorY,
        phase: (id * 0.9) % (Math.PI * 2),
        charge: id % 2 === 0 ? 'ion' : 'electron',
      });
    }
  }

  return { t: 0, particles, running: true };
}

export function stepPhaseStatesState(
  state: PhaseStatesState,
  params: PhaseStatesParams,
  rawDt: number,
): PhaseStatesState {
  if (!state.running) {
    return state;
  }
  const dt = clampSimDt(rawDt);
  if (dt <= 0) {
    return state;
  }

  const tempK = Number.isFinite(params.T) ? Math.max(20, params.T) : 300;
  const nextT = state.t + dt;

  if (params.mode === 'vapor') {
    const metrics = computeVaporMetrics(params);
    const speedScale = 0.28 + Math.sqrt(Math.max(0.1, metrics.tempK / 293)) * 0.26;
    const activeVaporCount = Math.max(
      3,
      Math.min(16, Math.round((metrics.phi / 100) * 16)),
    );
    const boundaryY = 0.44;

    const particles = state.particles.map((p) => {
      // Lower 12 particles remain inside the liquid layer
      if (p.id < 12) {
        const liqSpeed = speedScale * 0.42;
        let nx = p.x + p.vx * liqSpeed * dt;
        let ny = p.y + p.vy * liqSpeed * dt;
        let nvx = p.vx;
        let nvy = p.vy;
        if (nx < 0.05) {
          nx = 0.05;
          nvx = Math.abs(nvx);
        } else if (nx > 0.95) {
          nx = 0.95;
          nvx = -Math.abs(nvx);
        }
        if (ny < 0.06) {
          ny = 0.06;
          nvy = Math.abs(nvy);
        } else if (ny > boundaryY - 0.03) {
          ny = boundaryY - 0.03;
          nvy = -Math.abs(nvy);
        }
        return { ...p, x: nx, y: ny, vx: nvx, vy: nvy };
      }

      // Upper 16 particles represent vapor / phase-exchange molecules
      const vaporIdx = p.id - 12;
      const isExchange = vaporIdx < 4;
      const isInVapor = vaporIdx < activeVaporCount;

      let nx = p.x + p.vx * (isInVapor ? speedScale : speedScale * 0.4) * dt;
      let ny = p.y + p.vy * (isInVapor ? speedScale : speedScale * 0.4) * dt;
      let nvx = p.vx;
      let nvy = p.vy;

      if (nx < 0.05) {
        nx = 0.05;
        nvx = Math.abs(nvx);
      } else if (nx > 0.95) {
        nx = 0.95;
        nvx = -Math.abs(nvx);
      }

      if (isExchange) {
        // Continuously cross boundary to illustrate evaporation & condensation
        if (ny < 0.14) {
          ny = 0.14;
          nvy = Math.abs(nvy);
        } else if (ny > 0.92) {
          ny = 0.92;
          nvy = -Math.abs(nvy);
        }
      } else if (isInVapor) {
        const minY = boundaryY + 0.04;
        if (ny < minY) {
          ny = minY;
          nvy = Math.abs(nvy);
        } else if (ny > 0.94) {
          ny = 0.94;
          nvy = -Math.abs(nvy);
        }
      } else {
        if (ny < 0.06) {
          ny = 0.06;
          nvy = Math.abs(nvy);
        } else if (ny > boundaryY - 0.04) {
          ny = boundaryY - 0.04;
          nvy = -Math.abs(nvy);
        }
      }

      return { ...p, x: nx, y: ny, vx: nvx, vy: nvy };
    });

    return { ...state, t: nextT, particles };
  }

  const matter = classifyMatterState(tempK);

  const particles = state.particles.map((p) => {
    if (matter === 'solid') {
      const amp = 0.008 + Math.min(1, tempK / 273) * 0.014;
      const freq = 9 + (p.id % 5) * 1.4;
      return {
        ...p,
        x: p.anchorX + amp * Math.sin(nextT * freq + p.phase),
        y: p.anchorY + amp * Math.cos(nextT * (freq * 1.1) + p.phase),
      };
    }

    const speedFactor =
      matter === 'liquid'
        ? 0.22 + ((tempK - 273) / 100) * 0.1
        : matter === 'gas'
          ? 0.45 + Math.sqrt((tempK - 300) / 700) * 0.55
          : (p.charge === 'electron' ? 1.45 : 0.72) *
            (0.9 + Math.sqrt(Math.max(100, tempK - 900) / 600) * 0.35);

    let nx = p.x + p.vx * speedFactor * dt;
    let ny = p.y + p.vy * speedFactor * dt;
    let nvx = p.vx;
    let nvy = p.vy;

    const minX = 0.05;
    const maxX = 0.95;
    const minY = 0.06;
    const maxY = matter === 'liquid' ? 0.46 : 0.94;

    if (nx < minX) {
      nx = minX;
      nvx = Math.abs(nvx);
    } else if (nx > maxX) {
      nx = maxX;
      nvx = -Math.abs(nvx);
    }

    if (ny < minY) {
      ny = minY;
      nvy = Math.abs(nvy);
    } else if (ny > maxY) {
      ny = maxY;
      nvy = -Math.abs(nvy);
    }

    return { ...p, x: nx, y: ny, vx: nvx, vy: nvy };
  });

  return { ...state, t: nextT, particles };
}

function drawVaporScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawPhaseStatesOptions,
): void {
  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const metrics = computeVaporMetrics(params);

  const colorT = getReadableColor(symbols.T?.color ?? '#fb7185', theme);
  const colorP = getReadableColor(symbols.p?.color ?? '#38bdf8', theme);
  const colorPhi = getReadableColor(
    metrics.isSaturated
      ? symbols.phi?.color ?? '#22d3ee'
      : metrics.phi >= 75
        ? '#fbbf24'
        : symbols.phi?.color ?? '#34d399',
    theme,
  );
  const colorLiquid = getReadableColor('#38bdf8', theme);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = colorT;
  ctx.fillText(
    `t = ${formatRu(metrics.tempC, 0)} °C (${formatRu(metrics.tempK, 0)} K)`,
    12,
    10,
  );

  ctx.textAlign = 'center';
  ctx.fillStyle = colorP;
  ctx.fillText(
    `p = ${formatRu(metrics.p, 1)} / p₀ = ${formatRu(metrics.p0, 2)} кПа`,
    width * 0.54,
    10,
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = colorPhi;
  ctx.fillText(`φ = ${formatRu(metrics.phi, 0)}%`, width - 12, 10);
  ctx.restore();

  // Vessel layout (leaves room for humidity bar on the right)
  const gaugeW = 46;
  const padL = 18;
  const padR = gaugeW + 22;
  const boxTop = 34;
  const boxBottom = height - 24;
  const boxW = Math.max(120, width - padL - padR);
  const boxH = Math.max(90, boxBottom - boxTop);
  const boundaryNorm = 0.44;
  const surfaceY = boxBottom - boxH * boundaryNorm;

  // Liquid volume fill
  ctx.save();
  ctx.fillStyle =
    theme === 'light' ? 'rgba(14, 165, 233, 0.14)' : 'rgba(56, 189, 248, 0.16)';
  ctx.fillRect(padL, surfaceY, boxW, boxBottom - surfaceY);

  // Vapor tint stronger as humidity rises
  const vaporAlpha = (metrics.phi / 100) * (theme === 'light' ? 0.12 : 0.14);
  ctx.fillStyle =
    theme === 'light'
      ? `rgba(14, 165, 233, ${vaporAlpha.toFixed(3)})`
      : `rgba(56, 189, 248, ${vaporAlpha.toFixed(3)})`;
  ctx.fillRect(padL, boxTop, boxW, surfaceY - boxTop);

  // Water surface wave line
  ctx.strokeStyle = colorLiquid;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i <= 24; i += 1) {
    const frac = i / 24;
    const wx = padL + frac * boxW;
    const wy = surfaceY + Math.sin(frac * Math.PI * 5 + state.t * 3) * 1.8;
    if (i === 0) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  // Dynamic exchange arrows across liquid surface
  const arrowDrift = (state.t * 16) % 14;
  const drawExchangeArrow = (x: number, dir: 'up' | 'down', color: string) => {
    const yStart = dir === 'up' ? surfaceY + 8 - arrowDrift * 0.4 : surfaceY - 14 + arrowDrift * 0.4;
    const yEnd = dir === 'up' ? yStart - 16 : yStart + 16;
    const head = dir === 'up' ? 4.5 : -4.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, yStart);
    ctx.lineTo(x, yEnd);
    ctx.moveTo(x - 3.5, yEnd + head);
    ctx.lineTo(x, yEnd);
    ctx.lineTo(x + 3.5, yEnd + head);
    ctx.stroke();
  };

  drawExchangeArrow(padL + boxW * 0.3, 'up', colorT);
  drawExchangeArrow(padL + boxW * 0.7, 'down', colorLiquid);
  if (metrics.isSaturated) {
    drawExchangeArrow(padL + boxW * 0.5, 'up', colorT);
    drawExchangeArrow(padL + boxW * 0.5 + 10, 'down', colorLiquid);
  }
  ctx.restore();

  // Dew droplets on inner vessel walls when saturated (phi >= 99.5%)
  if (metrics.isSaturated) {
    ctx.save();
    ctx.fillStyle = colorPhi;
    const dewPositions = [0.16, 0.32, 0.5, 0.68, 0.84];
    for (let i = 0; i < dewPositions.length; i += 1) {
      const f = dewPositions[i]!;
      const dy = boxTop + (surfaceY - boxTop) * f;
      const r = 3.2 + (i % 2) * 1.1;
      ctx.beginPath();
      ctx.arc(padL + r + 0.5, dy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(padL + boxW - r - 0.5, dy + (i % 2 === 0 ? 4 : -4), r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Particles
  const activeVaporCount = Math.max(
    3,
    Math.min(16, Math.round((metrics.phi / 100) * 16)),
  );
  ctx.save();
  for (const p of state.particles) {
    const px = padL + p.x * boxW;
    const py = boxBottom - p.y * boxH;
    const isVaporParticle = p.id >= 12 && p.id - 12 < activeVaporCount;
    const isInUpperHalf = py < surfaceY;

    ctx.fillStyle = isInUpperHalf ? (isVaporParticle ? colorPhi : colorP) : colorLiquid;
    ctx.beginPath();
    ctx.arc(px, py, isInUpperHalf ? 3.8 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Container outline
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(padL, boxTop, boxW, boxH);
  ctx.stroke();

  // Zone labels inside vessel
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(metrics.isSaturated ? 'Насыщенный пар' : 'Ненасыщенный пар', padL + 8, boxTop + 6);
  ctx.textBaseline = 'bottom';
  ctx.fillText('Жидкость', padL + 8, boxBottom - 6);
  ctx.restore();

  // Relative humidity vertical gauge on the right
  const gX = padL + boxW + 14;
  const gW = 16;
  const gTop = boxTop + 14;
  const gH = boxH - 28;
  const fillH = (metrics.phi / 100) * gH;

  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.beginPath();
  ctx.rect(gX, gTop, gW, gH);
  ctx.fill();

  ctx.fillStyle = colorPhi;
  ctx.beginPath();
  ctx.rect(gX + 2, gTop + gH - fillH, gW - 4, fillH);
  ctx.fill();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.rect(gX, gTop, gW, gH);
  ctx.stroke();

  // Gauge ticks
  ctx.font = '9px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const pct of [0, 50, 100]) {
    const ty = gTop + gH - (pct / 100) * gH;
    ctx.beginPath();
    ctx.moveTo(gX + gW, ty);
    ctx.lineTo(gX + gW + 3, ty);
    ctx.stroke();
    ctx.fillText(`${pct}`, gX + gW + 5, ty);
  }

  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = colorPhi;
  ctx.fillText('φ,%', gX + gW / 2, gTop - 3);
  ctx.restore();

  // Footer status hint
  ctx.save();
  ctx.fillStyle = metrics.isSaturated ? colorPhi : palette.textMuted;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const hint = metrics.isSaturated
    ? 'Точка росы: динамическое равновесие, на стенках выпадает роса'
    : 'Испарение преобладает над конденсацией — пар не насыщен';
  ctx.fillText(hint, width / 2, height - 6);
  ctx.restore();
}

export function drawPhaseStatesScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawPhaseStatesOptions,
): void {
  if (options.params.mode === 'vapor') {
    drawVaporScene(ctx, width, height, options);
    return;
  }

  const { params, state, symbols, theme = 'dark' } = options;
  const palette = getCanvasPalette(theme);
  const tempK = Number.isFinite(params.T) ? Math.max(20, params.T) : 300;
  const tempC = tempK - 273;
  const matter = classifyMatterState(tempK);

  const stateColor = getReadableColor(STATE_ACCENTS[matter], theme);
  const colorT = getReadableColor(symbols.T?.color ?? STATE_ACCENTS[matter], theme);
  const colorIon = getReadableColor(symbols.ion?.color ?? '#fb7185', theme);
  const colorElectron = getReadableColor(symbols.electron?.color ?? '#38bdf8', theme);
  const colorDefaultParticle = getReadableColor(
    symbols.particle?.color ?? STATE_ACCENTS[matter],
    theme,
  );

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header telemetry
  ctx.save();
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = colorT;
  ctx.fillText(`T = ${formatRu(tempK)} K (${tempC >= 0 ? '+' : ''}${formatRu(tempC)} °C)`, 14, 10);

  ctx.textAlign = 'right';
  ctx.fillStyle = stateColor;
  ctx.fillText(STATE_LABELS[matter], width - 14, 10);
  ctx.restore();

  // Vessel box
  const padL = 22;
  const padR = 22;
  const boxTop = 34;
  const boxBottom = height - 22;
  const boxW = Math.max(100, width - padL - padR);
  const boxH = Math.max(80, boxBottom - boxTop);

  // Subtle surface tint for liquid zone
  if (matter === 'liquid') {
    const liquidTopY = boxBottom - boxH * 0.48;
    ctx.save();
    ctx.fillStyle = theme === 'light' ? 'rgba(14, 165, 233, 0.1)' : 'rgba(56, 189, 248, 0.12)';
    ctx.fillRect(padL, liquidTopY, boxW, boxBottom - liquidTopY);
    ctx.strokeStyle = colorDefaultParticle;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, liquidTopY);
    ctx.lineTo(padL + boxW, liquidTopY);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle crystal lattice bonds in solid state
  if (matter === 'solid') {
    ctx.save();
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1.1;
    const cols = 7;
    const rows = 4;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = r * cols + c;
        const p = state.particles[idx]!;
        const px = padL + p.x * boxW;
        const py = boxBottom - p.y * boxH;
        if (c < cols - 1) {
          const right = state.particles[idx + 1]!;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(padL + right.x * boxW, boxBottom - right.y * boxH);
          ctx.stroke();
        }
        if (r < rows - 1) {
          const up = state.particles[idx + cols]!;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(padL + up.x * boxW, boxBottom - up.y * boxH);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Container outline
  ctx.save();
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(padL, boxTop, boxW, boxH);
  ctx.stroke();
  ctx.restore();

  // Particles
  ctx.save();
  for (const p of state.particles) {
    const px = padL + p.x * boxW;
    const py = boxBottom - p.y * boxH;

    if (matter === 'plasma') {
      if (p.charge === 'ion') {
        ctx.fillStyle = colorIon;
        ctx.beginPath();
        ctx.arc(px, py, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = palette.bg;
        ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', px, py + 0.5);
      } else {
        ctx.fillStyle = colorElectron;
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = colorDefaultParticle;
      ctx.beginPath();
      ctx.arc(px, py, matter === 'solid' ? 5.5 : 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Footer micro-hint
  ctx.save();
  ctx.fillStyle = palette.textMuted;
  ctx.font = '10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const hint =
    matter === 'solid'
      ? 'Колебания в узлах кристаллической решётки'
      : matter === 'liquid'
        ? 'Ближний порядок: частицы перетекают друг относительно друга'
        : matter === 'gas'
          ? 'Хаотическое движение по всему объёму сосуда'
          : 'Ионизованный газ: положительные ионы (+) и свободные электроны (−)';
  ctx.fillText(hint, width / 2, height - 5);
  ctx.restore();
}
