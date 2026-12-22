import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  classifySpectralClass,
  computeParallaxMetrics,
  drawHrParallaxScene,
} from './hrParallax';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  D: { name: 'D', unit: 'пк', color: '#c084fc', hint: 'D' },
  p: { name: 'p', unit: '″', color: '#22d3ee', hint: 'p' },
  Sun: { name: 'Sun', unit: 'G2', color: '#fbbf24', hint: 'Sun' },
  Earth: { name: 'Earth', unit: '1 а.е.', color: '#38bdf8', hint: 'Earth' },
};

describe('hrParallax', () => {
  it('computes parallax, light years, and spectral class accurately', () => {
    const m = computeParallaxMetrics({ D: 4, T_star: 5800 });
    expect(m.pArcsec).toBeCloseTo(0.25, 3);
    expect(m.lightYears).toBeCloseTo(13.04, 2);
    expect(m.spectralClass).toBe('G');

    expect(classifySpectralClass(30000)).toBe('O');
    expect(classifySpectralClass(3200)).toBe('M');
  });

  it('renders parallax geometry and HR diagram in dark and light themes', () => {
    const darkMock = createCanvasContextMock();
    drawHrParallaxScene(darkMock.ctx, 340, 240, {
      params: { D: 4, T_star: 5800 },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('p = 0,25″');
    expect(darkMock.texts).toContain('Диаграмма Г–Р (спектр–светимость)');

    const lightMock = createCanvasContextMock();
    drawHrParallaxScene(lightMock.ctx, 340, 240, {
      params: { D: 10, T_star: 26000 },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('p = 0,10″');
  });

  it('is registered in SIM_REGISTRY as hr_parallax', () => {
    expect(getSimScene('hr_parallax')).not.toBeNull();
  });
});