import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeCoulombMetrics,
  computeDielectricMetrics,
  computeFieldMetrics,
  drawElectrostatics2dScene,
} from './electrostatics2d';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  q1: { name: 'q1', unit: 'мкКл', color: '#fb7185', hint: 'q1' },
  q2: { name: 'q2', unit: 'мкКл', color: '#38bdf8', hint: 'q2' },
  F: { name: 'F', unit: 'Н', color: '#fbbf24', hint: 'F' },
  r: { name: 'r', unit: 'м', color: '#34d399', hint: 'r' },
  E: { name: 'E', unit: 'кВ/м', color: '#22d3ee', hint: 'E' },
  E1: { name: 'E1', unit: 'кВ/м', color: '#fbbf24', hint: 'E1' },
  E2: { name: 'E2', unit: 'кВ/м', color: '#c084fc', hint: 'E2' },
};

describe('electrostatics2d', () => {
  it('computes Coulomb force and attraction/repulsion accurately', () => {
    const attract = computeCoulombMetrics({ q1: 4, q2: -4, r: 0.3, mode: 'coulomb' });
    expect(attract.forceN).toBeCloseTo(1.6, 2);
    expect(attract.interaction).toBe('attract');

    const repel = computeCoulombMetrics({ q1: 4, q2: 4, r: 0.6, mode: 'coulomb' });
    expect(repel.forceN).toBeCloseTo(0.4, 2); // 2x distance -> 1/4 force
    expect(repel.interaction).toBe('repel');

    const zero = computeCoulombMetrics({ q1: 4, q2: 0, r: 0.3, mode: 'coulomb' });
    expect(zero.forceN).toBe(0);
    expect(zero.interaction).toBe('none');
  });

  it('computes 1D electric field superposition and exact zero-field point', () => {
    const eq = computeFieldMetrics({ q1: 1, q2: 9, d: 1.0, x_p: 0.25, mode: 'field' });
    expect(eq.e1Kvpm).toBeCloseTo(144, 1);
    expect(eq.e2Kvpm).toBeCloseTo(-144, 1);
    expect(eq.eNetKvpm).toBeCloseTo(0, 2);

    const mid = computeFieldMetrics({ q1: 1, q2: 9, d: 1.0, x_p: 0.5, mode: 'field' });
    expect(mid.eNetKvpm).toBeLessThan(0);
  });

  it('renders both coulomb and field modes using getCanvasPalette in dark and light themes', () => {
    const darkCoulomb = createCanvasContextMock();
    drawElectrostatics2dScene(darkCoulomb.ctx, 340, 230, {
      params: { q1: 4, q2: -4, r: 0.3, mode: 'coulomb' },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkCoulomb.fillStyles).toContain('#091020');
    expect(darkCoulomb.texts).toContain('Притяжение');
    expect(darkCoulomb.texts).toContain('F₁₂');

    const lightCoulomb = createCanvasContextMock();
    drawElectrostatics2dScene(lightCoulomb.ctx, 340, 230, {
      params: { q1: 4, q2: 4, r: 0.3, mode: 'coulomb' },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightCoulomb.fillStyles).toContain('#f8fafc');
    expect(lightCoulomb.texts).toContain('Отталкивание');

    const darkField = createCanvasContextMock();
    drawElectrostatics2dScene(darkField.ctx, 340, 230, {
      params: { q1: 1, q2: 9, d: 1.0, x_p: 0.25, mode: 'field' },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkField.fillStyles).toContain('#091020');
    expect(darkField.texts).toContain('P');
    expect(darkField.texts).toContain('E = 0,0 кВ/м');
  });

  it('is registered in SIM_REGISTRY as electrostatics_2d', () => {
    expect(getSimScene('electrostatics_2d')).not.toBeNull();
  });

  it('computes and renders dielectric polarization and conductor shielding in both themes', () => {
    const diel = computeDielectricMetrics({
      q1: 1,
      q2: -1,
      U: 600,
      d: 0.05,
      eps: 3,
      isConductor: 0,
      mode: 'dielectric',
    });
    expect(diel.e0Kvpm).toBeCloseTo(12, 2);
    expect(diel.eInsideKvpm).toBeCloseTo(4, 2);

    const cond = computeDielectricMetrics({
      q1: 1,
      q2: -1,
      U: 600,
      d: 0.05,
      eps: 3,
      isConductor: 1,
      mode: 'dielectric',
    });
    expect(cond.eInsideKvpm).toBe(0);

    const darkMock = createCanvasContextMock();
    drawElectrostatics2dScene(darkMock.ctx, 340, 230, {
      params: { q1: 1, q2: -1, U: 600, d: 0.05, eps: 3, isConductor: 0, mode: 'dielectric' },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('E = 4,0 кВ/м');

    const lightMock = createCanvasContextMock();
    drawElectrostatics2dScene(lightMock.ctx, 340, 230, {
      params: { q1: 1, q2: -1, U: 600, d: 0.05, eps: 3, isConductor: 1, mode: 'dielectric' },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('E = 0 (экранирование)');
  });
});