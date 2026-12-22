import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeNewtonDynamics,
  createInitialNewtonDynamicsState,
  drawNewtonDynamicsScene,
  stepNewtonDynamicsState,
} from './newtonDynamics';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  F1: { name: 'F1', unit: 'Н', color: '#38bdf8', hint: 'F1' },
  F2: { name: 'F2', unit: 'Н', color: '#fb7185', hint: 'F2' },
  F_res: { name: 'F_res', unit: 'Н', color: '#fbbf24', hint: 'F_res' },
  a: { name: 'a', unit: 'м/с²', color: '#34d399', hint: 'a' },
  m: { name: 'm', unit: 'кг', color: '#e2e8f0', hint: 'm' },
};

describe('newtonDynamics', () => {
  it('computes net force, acceleration and handles balanced forces (1st law)', () => {
    const accel = computeNewtonDynamics({ m: 2, F1: 12, F2: 6 });
    expect(accel.F_res).toBe(6);
    expect(accel.a).toBeCloseTo(3, 5);
    expect(accel.isBalanced).toBe(false);

    const leftAccel = computeNewtonDynamics({ m: 4, F1: 4, F2: 12 });
    expect(leftAccel.F_res).toBe(-8);
    expect(leftAccel.a).toBeCloseTo(-2, 5);

    const balanced = computeNewtonDynamics({ m: 3, F1: 10, F2: 10 });
    expect(balanced.F_res).toBe(0);
    expect(balanced.a).toBe(0);
    expect(balanced.isBalanced).toBe(true);

    // At rest with F1 === F2, block stays at x=0 and stops
    const restState = stepNewtonDynamicsState(
      { ...createInitialNewtonDynamicsState({ m: 3, F1: 10, F2: 10 }), phase: 'running' },
      { m: 3, F1: 10, F2: 10 },
      0.5,
    );
    expect(restState.x).toBe(0);
    expect(restState.phase).toBe('stopped');

    // Moving with initial velocity v0 and F1 === F2 continues uniformly (dt clamped to 0.05)
    const uniformState = stepNewtonDynamicsState(
      { ...createInitialNewtonDynamicsState({ m: 3, F1: 10, F2: 10, v0: 4 }), phase: 'running' },
      { m: 3, F1: 10, F2: 10, v0: 4 },
      0.5,
    );
    expect(uniformState.t).toBeCloseTo(0.05, 5);
    expect(uniformState.x).toBeCloseTo(0.2, 5);
    expect(uniformState.v).toBeCloseTo(4, 5);
    expect(uniformState.phase).toBe('running');
  });

  it('draws F1, F2, F_res and a arrows in symbol colors', () => {
    const mock = createCanvasContextMock();
    const params = { m: 2, F1: 14, F2: 6 };
    drawNewtonDynamicsScene(mock.ctx, 340, 210, {
      params,
      state: createInitialNewtonDynamicsState(params),
      symbols: SYMBOLS,
    });

    expect(mock.strokeStyles).toContain('#38bdf8');
    expect(mock.strokeStyles).toContain('#fb7185');
    expect(mock.strokeStyles).toContain('#fbbf24');
    expect(mock.strokeStyles).toContain('#34d399');
  });

  it('is registered in SIM_REGISTRY as newton_dynamics', () => {
    expect(getSimScene('newton_dynamics')).not.toBeNull();
  });
});
