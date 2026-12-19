import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeInclinedPlaneForces,
  createInitialInclinedPlaneState,
  drawInclinedPlaneScene,
  stepInclinedPlaneState,
} from './inclinedPlane';
import { computeProjectileMetrics } from './projectileMotion';

const SYMBOLS: Record<string, SymbolDef> = {
  mg: { name: 'Сила тяжести', unit: 'Н', color: '#fb7185', hint: 'mg' },
  N: { name: 'Реакция опоры', unit: 'Н', color: '#38bdf8', hint: 'N' },
  F_tr: { name: 'Сила трения', unit: 'Н', color: '#fbbf24', hint: 'F_tr' },
  alpha: { name: 'Угол', unit: '°', color: '#c084fc', hint: 'alpha' },
};

describe('inclinedPlane and free fall', () => {
  it('distinguishes equilibrium vs sliding accurately', () => {
    // Low angle, high friction -> stays at rest
    const restForces = computeInclinedPlaneForces({
      angleDeg: 15,
      mu: 0.5,
      m: 2,
      g: 10,
    });
    expect(restForces.isSliding).toBe(false);
    expect(restForces.acceleration).toBe(0);
    expect(restForces.friction).toBeCloseTo(restForces.mgParallel, 4);

    // Steep angle, low friction -> slides down
    const slideForces = computeInclinedPlaneForces({
      angleDeg: 45,
      mu: 0.1,
      m: 2,
      g: 10,
    });
    expect(slideForces.isSliding).toBe(true);
    expect(slideForces.acceleration).toBeGreaterThan(5);
  });

  it('steps inclined plane motion with dt clamping and draws force vectors in symbol colors', () => {
    const params = { angleDeg: 45, mu: 0.1, m: 2, g: 10, planeLength: 6 };
    const next = stepInclinedPlaneState(
      { ...createInitialInclinedPlaneState(), phase: 'running' },
      params,
      0.5, // clamped to 0.05
    );
    expect(next.t).toBeCloseTo(0.05, 5);
    expect(next.s).toBeGreaterThan(0);

    const mock = createCanvasContextMock();
    drawInclinedPlaneScene(mock.ctx, 340, 240, {
      params,
      state: next,
      symbols: SYMBOLS,
    });

    expect(mock.strokeStyles).toContain('#fb7185'); // mg
    expect(mock.strokeStyles).toContain('#38bdf8'); // N
    expect(mock.strokeStyles).toContain('#fbbf24'); // F_tr
    expect(mock.texts).toContain('mg');
    expect(mock.texts).toContain('N');
    expect(mock.texts).toContain('Fтр');
  });

  it('reuses projectileMotion cleanly for vertical free fall (alpha = 90°)', () => {
    const metrics = computeProjectileMetrics({
      v0: 20,
      alphaDeg: 90,
      g: 10,
      y0: 0,
    });
    expect(metrics.range).toBeCloseTo(0, 4);
    expect(metrics.maxHeight).toBeCloseTo(20, 4);
    expect(metrics.flightTime).toBeCloseTo(4, 4);
  });
});
