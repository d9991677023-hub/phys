import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeKinematicsAt,
  computeKinematicsBounds,
  createInitialKinematics1DState,
  drawKinematics1DScene,
  stepKinematics1DState,
} from './kinematics1d';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  x: { name: 'Координата', unit: 'м', color: '#38bdf8', hint: 'x' },
  v: { name: 'Скорость', unit: 'м/с', color: '#34d399', hint: 'v' },
  a: { name: 'Ускорение', unit: 'м/с²', color: '#fb923c', hint: 'a' },
  t: { name: 'Время', unit: 'с', color: '#c084fc', hint: 't' },
};

describe('kinematics1d', () => {
  it('computes v(t), x(t), clamps dt to 0.05 and stops at t_max', () => {
    const params = { v0: 2, a: 2, t_max: 4, x0: 0 };
    const end = computeKinematicsAt(params, 4);
    expect(end.v).toBeCloseTo(10, 5);
    expect(end.x).toBeCloseTo(24, 5);

    const started = { ...createInitialKinematics1DState(), phase: 'running' as const };
    const stepped = stepKinematics1DState(started, params, 0.5);
    expect(stepped.t).toBeCloseTo(0.05, 5);
    expect(stepped.phase).toBe('running');

    const finished = stepKinematics1DState({ t: 3.98, phase: 'running' }, params, 0.05);
    expect(finished.t).toBeCloseTo(4, 5);
    expect(finished.phase).toBe('stopped');
  });

  it('computes bounds including turning point for negative acceleration', () => {
    const bounds = computeKinematicsBounds({ v0: 4, a: -2, t_max: 5, x0: 0 });
    // Turning point at t = 2s gives x = 4m; at t = 5s gives x = -5m, v = -6m/s
    expect(bounds.xMax).toBeGreaterThanOrEqual(4);
    expect(bounds.xMin).toBeLessThanOrEqual(-5);
    expect(bounds.vMin).toBeLessThanOrEqual(-6);
  });

  it('draws both v(t) and x(t) graphs with symbol colors', () => {
    const params = { v0: 2, a: 2, t_max: 4, x0: 0 };
    const state = { t: 2.5, phase: 'running' as const };

    const mockV = createCanvasContextMock();
    drawKinematics1DScene(mockV.ctx, 340, 280, {
      params,
      state,
      symbols: SYMBOLS,
      graphMode: 'v',
    });
    expect(mockV.strokeStyles).toContain('#38bdf8');
    expect(mockV.strokeStyles).toContain('#34d399');
    expect(mockV.strokeStyles).toContain('#fb923c');
    expect(mockV.texts.some((t) => t.includes('v(t)'))).toBe(true);

    const mockX = createCanvasContextMock();
    drawKinematics1DScene(mockX.ctx, 340, 280, {
      params,
      state,
      symbols: SYMBOLS,
      graphMode: 'x',
    });
    expect(mockX.texts.some((t) => t.includes('x(t)'))).toBe(true);
  });

  it('is registered in SIM_REGISTRY as kinematics_1d', () => {
    expect(getSimScene('kinematics_1d')).not.toBeNull();
  });
});
