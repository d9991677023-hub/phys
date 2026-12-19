import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeCartAcceleration,
  createInitialCartState,
  drawCartScene,
  stepCartState,
} from './cartAcceleration';

const SYMBOLS: Record<string, SymbolDef> = {
  F: { name: 'Сила', unit: 'Н', color: '#38bdf8', hint: 'F' },
  m: { name: 'Масса', unit: 'кг', color: '#fbbf24', hint: 'm' },
  a: { name: 'Ускорение', unit: 'м/с²', color: '#34d399', hint: 'a' },
  v: { name: 'Скорость', unit: 'м/с', color: '#a78bfa', hint: 'v' },
};

describe('cartAcceleration', () => {
  it('computes acceleration F/m and handles uniform motion when F = 0', () => {
    expect(computeCartAcceleration({ F: 12, m: 4 })).toBeCloseTo(3, 5);
    expect(computeCartAcceleration({ F: 0, m: 2, v0: 5 })).toBe(0);

    const uniform = stepCartState(
      { ...createInitialCartState({ F: 0, m: 2, v0: 5 }), phase: 'running' },
      { F: 0, m: 2, v0: 5, trackLength: 20 },
      0.5, // clamped to 0.05
    );
    expect(uniform.t).toBeCloseTo(0.05, 5);
    expect(uniform.v).toBeCloseTo(5, 5);
    expect(uniform.x).toBeCloseTo(0.25, 5);
  });

  it('draws cart and force/acceleration vectors in symbol colors', () => {
    const mock = createCanvasContextMock();
    const params = { F: 10, m: 2, v0: 0, trackLength: 20 };
    const state = createInitialCartState(params);
    drawCartScene(mock.ctx, 340, 185, { params, state, symbols: SYMBOLS });

    expect(mock.strokeStyles).toContain('#38bdf8');
    expect(mock.strokeStyles).toContain('#fbbf24');
    expect(mock.strokeStyles).toContain('#34d399');
  });
});
