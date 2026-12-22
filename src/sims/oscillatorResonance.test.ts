import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeOscillatorMetrics,
  createInitialOscillatorState,
  drawOscillatorResonanceScene,
  stepOscillatorState,
} from './oscillatorResonance';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  m: { name: 'm', unit: 'кг', color: '#e2e8f0', hint: 'm' },
  k: { name: 'k', unit: 'Н/м', color: '#38bdf8', hint: 'k' },
  f0: { name: 'f0', unit: 'Гц', color: '#fbbf24', hint: 'f0' },
  f_ext: { name: 'f_ext', unit: 'Гц', color: '#34d399', hint: 'f_ext' },
  A: { name: 'A', unit: 'м', color: '#c084fc', hint: 'A' },
};

describe('oscillatorResonance', () => {
  it('computes natural frequency f0, shows peak near resonance and lowers peak with higher damping', () => {
    const offRes = computeOscillatorMetrics({ m: 1, k: 40, f_ext: 0.4, gamma: 0.25 });
    const atRes = computeOscillatorMetrics({ m: 1, k: 40, f_ext: 1.0, gamma: 0.25 });
    const damped = computeOscillatorMetrics({ m: 1, k: 40, f_ext: 1.0, gamma: 0.9 });

    expect(atRes.f0).toBeCloseTo(Math.sqrt(40) / (2 * Math.PI), 4);
    expect(offRes.isResonance).toBe(false);
    expect(atRes.isResonance).toBe(true);
    expect(atRes.amplitude).toBeGreaterThan(offRes.amplitude * 2);
    expect(damped.amplitude).toBeLessThan(atRes.amplitude);

    // 4x mass doubles period and halves frequency
    const heavy = computeOscillatorMetrics({ m: 4, k: 40, f_ext: 0.5, gamma: 0.25 });
    expect(heavy.T0).toBeCloseTo(atRes.T0 * 2, 4);
    expect(heavy.f0).toBeCloseTo(atRes.f0 / 2, 4);

    // dt clamping
    const s = stepOscillatorState(createInitialOscillatorState(), 0.5);
    expect(s.t).toBeCloseTo(0.05, 5);
  });

  it('draws spring pendulum and resonance curve in symbol colors', () => {
    const mock = createCanvasContextMock();
    drawOscillatorResonanceScene(mock.ctx, 340, 240, {
      params: { m: 1, k: 40, f_ext: 1.0, gamma: 0.25 },
      state: { t: 0.25, running: true },
      symbols: SYMBOLS,
    });

    expect(mock.strokeStyles).toContain('#38bdf8');
    expect(mock.strokeStyles).toContain('#c084fc');
    expect(mock.texts).toContain('f₀');
    expect(mock.texts).toContain('РЕЗОНАНС!');
  });

  it('is registered in SIM_REGISTRY as oscillator_resonance', () => {
    expect(getSimScene('oscillator_resonance')).not.toBeNull();
  });
});
