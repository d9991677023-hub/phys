import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import { getSimScene } from './registry';
import {
  computeDopplerMetrics,
  computeHubbleMetrics,
  createInitialWaveDopplerState,
  drawWaveDopplerScene,
  stepWaveDopplerState,
} from './waveDoppler';

const SYMBOLS: Record<string, SymbolDef> = {
  f0: { name: 'Частота источника', unit: 'Гц', color: '#fbbf24', hint: 'f0' },
  f_obs: { name: 'Воспринимаемая частота', unit: 'Гц', color: '#22d3ee', hint: 'f_obs' },
  v_s: { name: 'Скорость источника', unit: 'м/с', color: '#34d399', hint: 'v_s' },
};

describe('waveDoppler', () => {
  it('computes Doppler frequencies, wavelengths, and redshift accurately', () => {
    const rest = computeDopplerMetrics({ f0: 440, v_wave: 340, v_s: 0 });
    expect(rest.fFront).toBeCloseTo(440, 2);
    expect(rest.fBack).toBeCloseTo(440, 2);
    expect(rest.zRedshift).toBeCloseTo(0, 4);

    const moving = computeDopplerMetrics({ f0: 440, v_wave: 340, v_s: 68 });
    expect(moving.fFront).toBeCloseTo(550, 1); // 440 * 340 / (340 - 68)
    expect(moving.fBack).toBeCloseTo(366.67, 1);
    expect(moving.lambdaFront).toBeLessThan(moving.lambda0);
    expect(moving.lambdaBack).toBeGreaterThan(moving.lambda0);
    expect(moving.zRedshift).toBeCloseTo(0.2, 3);
  });

  it('clamps dt when advancing simulation time', () => {
    let state = createInitialWaveDopplerState();
    for (let i = 0; i < 10; i += 1) {
      state = stepWaveDopplerState(state, 0.5);
    }
    expect(state.t).toBeCloseTo(0.5, 5); // 10 * 0.05 clamped
  });

  it('renders both sound and redshift modes using getCanvasPalette in light and dark themes', () => {
    const state = createInitialWaveDopplerState();

    const darkMock = createCanvasContextMock();
    drawWaveDopplerScene(darkMock.ctx, 340, 240, {
      params: { f0: 440, v_wave: 340, v_s: 68, mode: 'sound' },
      state,
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('f′ = 550 Гц');
    expect(darkMock.texts).toContain('Набл.');

    const lightMock = createCanvasContextMock();
    drawWaveDopplerScene(lightMock.ctx, 340, 240, {
      params: { f0: 440, v_wave: 340, v_s: 68, r_mpc: 300, H: 70, mode: 'redshift' },
      state,
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('v = 21000 км/с');
    expect(lightMock.texts).toContain('Эталонный спектр (лаборатория)');

    const hubble = computeHubbleMetrics({ f0: 440, v_wave: 340, v_s: 0, r_mpc: 300, H: 70 });
    expect(hubble.vKms).toBe(21000);
    expect(hubble.z).toBeCloseTo(0.07, 3);
  });

  it('is registered in SIM_REGISTRY as wave_doppler', () => {
    expect(getSimScene('wave_doppler')).not.toBeNull();
  });
});