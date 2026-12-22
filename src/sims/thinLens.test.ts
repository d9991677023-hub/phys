import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import { getSimScene } from './registry';
import {
  computeTelescopeMetrics,
  computeThinLensMetrics,
  drawThinLensScene,
} from './thinLens';

const SYMBOLS: Record<string, SymbolDef> = {
  F: { name: 'F', unit: 'см', color: '#38bdf8', hint: 'F' },
  d: { name: 'd', unit: 'см', color: '#34d399', hint: 'd' },
  f: { name: 'f', unit: 'см', color: '#c084fc', hint: 'f' },
};

describe('thinLens', () => {
  it('computes real, virtual, and focal-plane cases accurately', () => {
    const doubleF = computeThinLensMetrics({ F: 15, d: 30 });
    expect(doubleF.f).toBeCloseTo(30, 2);
    expect(doubleF.gamma).toBeCloseTo(1, 2);
    expect(doubleF.D).toBeCloseTo(6.67, 1);
    expect(doubleF.imageType).toBe('real_inverted');

    const magnifier = computeThinLensMetrics({ F: 15, d: 10 });
    expect(magnifier.f).toBeCloseTo(-30, 2);
    expect(magnifier.gamma).toBeCloseTo(3, 2);
    expect(magnifier.imageType).toBe('virtual_upright');

    const atFocus = computeThinLensMetrics({ F: 15, d: 15 });
    expect(atFocus.f).toBeNull();
    expect(atFocus.imageType).toBe('at_focus');
  });

  it('renders single_lens and telescope modes in dark and light themes', () => {
    const darkLens = createCanvasContextMock();
    drawThinLensScene(darkLens.ctx, 340, 230, {
      params: { F: 15, d: 30, mode: 'single_lens' },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkLens.fillStyles).toContain('#091020');
    expect(darkLens.texts).toContain('Действительное, перевёрнутое изображение');

    const telMetrics = computeTelescopeMetrics({
      F: 800,
      d: 100,
      F_obj: 800,
      F_eye: 20,
      mode: 'telescope',
    });
    expect(telMetrics.magnification).toBeCloseTo(40, 2);
    expect(telMetrics.tubeLengthMm).toBe(820);

    const lightTel = createCanvasContextMock();
    drawThinLensScene(lightTel.ctx, 340, 230, {
      params: { F: 800, d: 100, F_obj: 800, F_eye: 20, mode: 'telescope' },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightTel.fillStyles).toContain('#f8fafc');
    expect(lightTel.texts).toContain('Труба Кеплера');
    expect(lightTel.texts).toContain('Γ = 40,0×');
    expect(lightTel.texts).toContain('L = 820 мм');
  });

  it('is registered in SIM_REGISTRY as thin_lens', () => {
    expect(getSimScene('thin_lens')).not.toBeNull();
  });
});