import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeCollision1DMetrics,
  createInitialCollision1DState,
  drawCollision1DScene,
  stepCollision1DState,
  type Collision1DState,
} from './collision1d';

const SYMBOLS: Record<string, SymbolDef> = {
  p: { name: 'Импульс', unit: 'кг·м/с', color: '#38bdf8', hint: 'p' },
  m1: { name: 'm1', unit: 'кг', color: '#f59e0b', hint: 'm1' },
  m2: { name: 'm2', unit: 'кг', color: '#c084fc', hint: 'm2' },
  v1: { name: 'v1', unit: 'м/с', color: '#22d3ee', hint: 'v1' },
  v2: { name: 'v2', unit: 'м/с', color: '#fb7185', hint: 'v2' },
  u: { name: 'u', unit: 'м/с', color: '#4ade80', hint: 'u' },
  Ek: { name: 'Ek', unit: 'Дж', color: '#fbbf24', hint: 'Ek' },
};

describe('collision1d', () => {
  it('conserves momentum before and after inelastic coupling and shows energy loss', () => {
    const params = { m1: 2, v1: 6, m2: 4, v2: 0, trackLength: 10, collisionType: 'inelastic' as const };
    const metrics = computeCollision1DMetrics(params);

    expect(metrics.pBefore).toBeCloseTo(12, 5);
    expect(metrics.u).toBeCloseTo(2, 5);
    expect(metrics.pAfter).toBeCloseTo(12, 5);
    expect(metrics.ekBefore).toBeCloseTo(36, 5);
    expect(metrics.ekAfter).toBeCloseTo(12, 5);
    expect(metrics.ekLoss).toBeCloseTo(24, 5);

    let state: Collision1DState = { ...createInitialCollision1DState(), phase: 'running' };
    for (let i = 0; i < 40 && !state.collided; i += 1) {
      state = {
        ...stepCollision1DState(state, params, 0.05),
        phase: 'running',
      };
    }
    expect(state.collided).toBe(true);
  });

  it('conserves both momentum and kinetic energy in elastic collision', () => {
    // Equal masses swap velocities
    const equal = computeCollision1DMetrics({
      m1: 3,
      v1: 5,
      m2: 3,
      v2: -2,
      collisionType: 'elastic',
    });
    expect(equal.v1After).toBeCloseTo(-2, 5);
    expect(equal.v2After).toBeCloseTo(5, 5);
    expect(equal.pAfter).toBeCloseTo(equal.pBefore, 5);
    expect(equal.ekAfter).toBeCloseTo(equal.ekBefore, 5);
    expect(equal.ekLoss).toBeCloseTo(0, 5);

    // Unequal masses still conserve p and Ek
    const unequal = computeCollision1DMetrics({
      m1: 2,
      v1: 6,
      m2: 4,
      v2: -3,
      collisionType: 'elastic',
    });
    expect(unequal.pAfter).toBeCloseTo(unequal.pBefore, 5);
    expect(unequal.ekAfter).toBeCloseTo(unequal.ekBefore, 5);
    expect(unequal.ekLoss).toBeCloseTo(0, 5);
  });

  it('stops cleanly on balanced head-on inelastic collision (u = 0)', () => {
    const params = { m1: 2, v1: 6, m2: 4, v2: -3, collisionType: 'inelastic' as const };
    const metrics = computeCollision1DMetrics(params);
    expect(metrics.u).toBeCloseTo(0, 5);

    let state: Collision1DState = { ...createInitialCollision1DState(), phase: 'running' };
    for (let i = 0; i < 40 && state.phase === 'running'; i += 1) {
      state = stepCollision1DState(state, params, 0.05);
    }
    expect(state.collided).toBe(true);
    expect(state.phase).toBe('stopped');
  });

  it('draws both carts, momentum and kinetic energy telemetry in symbol colors', () => {
    const mock = createCanvasContextMock();
    const params = { m1: 2, v1: 6, m2: 4, v2: 0, trackLength: 10, collisionType: 'inelastic' as const };
    drawCollision1DScene(mock.ctx, 340, 210, {
      params,
      state: createInitialCollision1DState(),
      symbols: SYMBOLS,
    });

    expect(mock.strokeStyles).toContain('#f59e0b');
    expect(mock.strokeStyles).toContain('#c084fc');
    expect(mock.texts.some((t) => t.includes('p до'))).toBe(true);
    expect(mock.texts.some((t) => t.includes('Ek'))).toBe(true);
  });
});
