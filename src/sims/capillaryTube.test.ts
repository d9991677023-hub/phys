import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeCapillaryMetrics,
  createInitialCapillaryTubeState,
  drawCapillaryTubeScene,
  stepCapillaryTubeState,
  type CapillaryTubeState,
} from './capillaryTube';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  h: { name: 'Высота', unit: 'мм', color: '#34d399', hint: 'h' },
  r: { name: 'Радиус', unit: 'мм', color: '#c084fc', hint: 'r' },
  sigma: { name: 'Натяжение', unit: 'Н/м', color: '#fbbf24', hint: 'sigma' },
  F: { name: 'Сила', unit: 'мН', color: '#fb7185', hint: 'F' },
};

describe('capillaryTube', () => {
  it('computes Jurin height accurately for wetting, neutral, and non-wetting liquids', () => {
    const m1 = computeCapillaryMetrics({ r: 1.0, sigma: 0.073, theta: 0, rho: 1000, g: 9.81 });
    const m2 = computeCapillaryMetrics({ r: 0.5, sigma: 0.073, theta: 0, rho: 1000, g: 9.81 });
    expect(m1.hMm).toBeCloseTo(14.88, 1);
    expect(m2.hMm).toBeCloseTo(m1.hMm * 2, 2); // Halving radius doubles rise height
    expect(m2.wetting).toBe('wetting');

    const neutral = computeCapillaryMetrics({ r: 0.5, sigma: 0.073, theta: 90, rho: 1000, g: 9.81 });
    expect(neutral.hMm).toBeCloseTo(0, 4);
    expect(neutral.wetting).toBe('neutral');

    const nonWet = computeCapillaryMetrics({ r: 0.5, sigma: 0.073, theta: 140, rho: 1000, g: 9.81 });
    expect(nonWet.hMm).toBeLessThan(0);
    expect(nonWet.wetting).toBe('nonwetting');
  });

  it('smoothly eases liquid height toward target and clamps dt', () => {
    let state: CapillaryTubeState = createInitialCapillaryTubeState({ r: 1.0, theta: 0 });
    expect(state.currentHMm).toBeCloseTo(14.88, 1);

    const target = { r: 0.5, theta: 0 };
    state = stepCapillaryTubeState(state, target, 10); // clamped to 0.05 s
    expect(state.currentHMm).toBeGreaterThan(14.88);
    expect(state.currentHMm).toBeLessThan(29.77);
    expect(state.running).toBe(true);

    for (let i = 0; i < 40; i += 1) {
      state = stepCapillaryTubeState(state, target, 0.05);
    }
    expect(state.currentHMm).toBeCloseTo(29.77, 1);
    expect(state.running).toBe(false);
  });

  it('renders wetting and non-wetting scenes using getCanvasPalette in both themes', () => {
    const wetParams = { r: 0.5, sigma: 0.073, theta: 0, rho: 1000, g: 9.81 };
    const darkMock = createCanvasContextMock();
    drawCapillaryTubeScene(darkMock.ctx, 340, 240, {
      params: wetParams,
      state: createInitialCapillaryTubeState(wetParams),
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('Смачивание');
    expect(darkMock.texts).toContain('Fσ');

    const nonWetParams = { r: 0.5, sigma: 0.073, theta: 140, rho: 1000, g: 9.81 };
    const lightMock = createCanvasContextMock();
    drawCapillaryTubeScene(lightMock.ctx, 340, 240, {
      params: nonWetParams,
      state: createInitialCapillaryTubeState(nonWetParams),
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('Несмачивание');
  });

  it('is registered in SIM_REGISTRY as capillary_tube', () => {
    expect(getSimScene('capillary_tube')).not.toBeNull();
  });
});