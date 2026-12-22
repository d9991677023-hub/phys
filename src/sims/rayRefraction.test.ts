import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import { computeRefractionMetrics, drawRayRefractionScene } from './rayRefraction';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  alpha: { name: 'alpha', unit: '°', color: '#fbbf24', hint: 'a' },
  gamma: { name: 'gamma', unit: '°', color: '#fb7185', hint: 'g' },
  beta: { name: 'beta', unit: '°', color: '#22d3ee', hint: 'b' },
};

describe('rayRefraction', () => {
  it('computes Snell law and total internal reflection accurately', () => {
    const normalRefr = computeRefractionMetrics({ n1: 1.0, n2: 1.5, alpha: 30 });
    expect(normalRefr.isTIR).toBe(false);
    expect(normalRefr.gammaDeg).toBe(30);
    expect(normalRefr.betaDeg).toBeCloseTo(19.47, 1);
    expect(normalRefr.criticalAngleDeg).toBeNull();

    const tir = computeRefractionMetrics({ n1: 1.5, n2: 1.0, alpha: 45 });
    expect(tir.isTIR).toBe(true);
    expect(tir.betaDeg).toBeNull();
    expect(tir.criticalAngleDeg).toBeCloseTo(41.81, 1);
  });

  it('renders refracted and TIR states in dark and light themes', () => {
    const darkMock = createCanvasContextMock();
    drawRayRefractionScene(darkMock.ctx, 340, 225, {
      params: { n1: 1.5, n2: 1.0, alpha: 45 },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('Полное внутреннее отражение!');

    const lightMock = createCanvasContextMock();
    drawRayRefractionScene(lightMock.ctx, 340, 225, {
      params: { n1: 1.0, n2: 1.5, alpha: 30 },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('β = 19,5°');
  });

  it('is registered in SIM_REGISTRY as ray_refraction', () => {
    expect(getSimScene('ray_refraction')).not.toBeNull();
  });
});