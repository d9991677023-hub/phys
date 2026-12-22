import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import { computePhotometryMetrics, drawPhotometryLawScene } from './photometryLaw';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  I: { name: 'I', unit: 'кд', color: '#fbbf24', hint: 'I' },
  E: { name: 'E', unit: 'лк', color: '#22d3ee', hint: 'E' },
  r: { name: 'r', unit: 'м', color: '#34d399', hint: 'r' },
  alpha: { name: 'alpha', unit: '°', color: '#c084fc', hint: 'alpha' },
};

describe('photometryLaw', () => {
  it('computes inverse-square law and cosine incidence factor', () => {
    const m1 = computePhotometryMetrics({ I: 400, r: 2, alpha: 0 });
    expect(m1.E).toBeCloseTo(100, 2);
    expect(m1.spotAreaFactor).toBeCloseTo(4, 2);

    const m2 = computePhotometryMetrics({ I: 400, r: 4, alpha: 0 });
    expect(m2.E).toBeCloseTo(25, 2); // 2x distance -> 1/4 illuminance

    const mTilted = computePhotometryMetrics({ I: 400, r: 2, alpha: 60 });
    expect(mTilted.E).toBeCloseTo(50, 2); // cos(60°) = 0.5
  });

  it('renders light cone and tilted plate in dark and light themes', () => {
    const darkMock = createCanvasContextMock();
    drawPhotometryLawScene(darkMock.ctx, 340, 225, {
      params: { I: 400, r: 2, alpha: 60 },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('E = 50 лк');
    expect(darkMock.texts).toContain('n');

    const lightMock = createCanvasContextMock();
    drawPhotometryLawScene(lightMock.ctx, 340, 225, {
      params: { I: 400, r: 2, alpha: 0 },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('E = 100 лк');
  });

  it('is registered in SIM_REGISTRY as photometry_law', () => {
    expect(getSimScene('photometry_law')).not.toBeNull();
  });
});