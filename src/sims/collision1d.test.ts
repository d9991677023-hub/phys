import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeCollision1DMetrics,
  createInitialCollision1DState,
  drawCollision1DScene,
  stepCollision1DState,
} from './collision1d';

const SYMBOLS: Record<string, SymbolDef> = {
  p: { name: 'Импульс', unit: 'кг·м/с', color: '#38bdf8', hint: 'p' },
  m1: { name: 'm1', unit: 'кг', color: '#f59e0b', hint: 'm1' },
  m2: { name: 'm2', unit: 'кг', color: '#c084fc', hint: 'm2' },
  v1: { name: 'v1', unit: 'м/с', color: '#22d3ee', hint: 'v1' },
  v2: { name: 'v2', unit: 'м/с', color: '#fb7185', hint: 'v2' },
  u: { name: 'u', unit: 'м/с', color: '#4ade80', hint: 'u' },
};

describe('collision1d', () => {
  it('conserves momentum before and after inelastic coupling', () => {
    const params = { m1: 2, v1: 6, m2: 4, v2: 0, trackLength: 10 };
    const metrics = computeCollision1DMetrics(params);

    expect(metrics.pBefore).toBeCloseTo(12, 5);
    expect(metrics.u).toBeCloseTo(2, 5);
    expect(metrics.pAfter).toBeCloseTo(12, 5);

    let state = { ...createInitialCollision1DState(), phase: 'running' as const };
    for (let i = 0; i < 40 && !state.collided; i += 1) {
      state = {
        ...stepCollision1DState(state, params, 0.05),
        phase: 'running',
      };
    }
    expect(state.collided).toBe(true);
  });

  it('draws both carts and momentum telemetry in symbol colors', () => {
    const mock = createCanvasContextMock();
    const params = { m1: 2, v1: 6, m2: 4, v2: 0, trackLength: 10 };
    drawCollision1DScene(mock.ctx, 340, 195, {
      params,
      state: createInitialCollision1DState(),
      symbols: SYMBOLS,
    });

    expect(mock.strokeStyles).toContain('#f59e0b');
    expect(mock.strokeStyles).toContain('#c084fc');
    expect(mock.texts.some((t) => t.includes('p до'))).toBe(true);
  });
});
