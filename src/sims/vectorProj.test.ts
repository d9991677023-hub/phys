import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import { getSimScene } from './registry';
import { computeVectorProjection, drawVectorProjScene } from './vectorProj';

const SYMBOLS: Record<string, SymbolDef> = {
  A: { name: 'Модуль', unit: 'Н', color: '#38bdf8', hint: 'A' },
  Ax: { name: 'Ax', unit: 'Н', color: '#34d399', hint: 'Ax' },
  Ay: { name: 'Ay', unit: 'Н', color: '#fbbf24', hint: 'Ay' },
  alpha: { name: 'Угол', unit: '°', color: '#c084fc', hint: 'alpha' },
};

describe('vectorProj', () => {
  it('computes Ax and Ay projections accurately for key angles', () => {
    const at0 = computeVectorProjection({ A: 10, alpha: 0 });
    expect(at0.Ax).toBeCloseTo(10, 5);
    expect(at0.Ay).toBeCloseTo(0, 5);

    const at45 = computeVectorProjection({ A: 10, alpha: 45 });
    expect(at45.Ax).toBeCloseTo(at45.Ay, 5);
    expect(at45.Ax).toBeCloseTo(10 * Math.SQRT1_2, 5);

    const at60 = computeVectorProjection({ A: 12, alpha: 60 });
    expect(at60.Ax).toBeCloseTo(6, 5);
    expect(at60.Ay).toBeCloseTo(12 * Math.sin(Math.PI / 3), 5);

    const at90 = computeVectorProjection({ A: 8, alpha: 90 });
    expect(at90.Ax).toBeCloseTo(0, 5);
    expect(at90.Ay).toBeCloseTo(8, 5);
  });

  it('draws vector and projections using lesson symbol colors', () => {
    const mock = createCanvasContextMock();
    drawVectorProjScene(mock.ctx, 340, 250, {
      params: { A: 10, alpha: 30, maxA: 12 },
      symbols: SYMBOLS,
    });

    expect(mock.strokeStyles).toContain('#38bdf8');
    expect(mock.strokeStyles).toContain('#34d399');
    expect(mock.strokeStyles).toContain('#fbbf24');
    expect(mock.texts.some((t) => t.startsWith('Ax ='))).toBe(true);
    expect(mock.texts.some((t) => t.startsWith('Ay ='))).toBe(true);
  });

  it('is registered in SIM_REGISTRY as vector_proj', () => {
    expect(getSimScene('vector_proj')).not.toBeNull();
  });
});
