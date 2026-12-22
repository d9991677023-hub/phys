import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import { getSimScene } from './registry';
import { computeShadowMetrics, drawShadowOpticsScene } from './shadowOptics';

const SYMBOLS: Record<string, SymbolDef> = {
  L: { name: 'L', unit: 'м', color: '#fbbf24', hint: 'L' },
  h: { name: 'h', unit: 'м', color: '#38bdf8', hint: 'h' },
};

describe('shadowOptics', () => {
  it('eliminates penumbra for point source and computes exact umbra height', () => {
    const point = computeShadowMetrics({
      source_size: 0,
      x_obj: 2.0,
      h_obj: 1.0,
      L: 4.0,
    });
    expect(point.penumbraH).toBe(0);
    expect(point.umbraH).toBeCloseTo(2.0, 4);

    const extended = computeShadowMetrics({
      source_size: 0.4,
      x_obj: 1.5,
      h_obj: 1.0,
      L: 4.0,
    });
    expect(extended.penumbraH).toBeGreaterThan(0);
    expect(extended.umbraH).toBeGreaterThan(0);
  });

  it('renders point and extended source shadows in dark and light themes', () => {
    const darkMock = createCanvasContextMock();
    drawShadowOpticsScene(darkMock.ctx, 340, 225, {
      params: { source_size: 0, x_obj: 2.0, h_obj: 1.0, L: 4.0 },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('Точечный источник');
    expect(darkMock.texts).toContain('Экран');

    const lightMock = createCanvasContextMock();
    drawShadowOpticsScene(lightMock.ctx, 340, 225, {
      params: { source_size: 0.4, x_obj: 1.5, h_obj: 1.0, L: 4.0 },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('Источник d = 0,4 м');
  });

  it('is registered in SIM_REGISTRY as shadow_optics', () => {
    expect(getSimScene('shadow_optics')).not.toBeNull();
  });
});