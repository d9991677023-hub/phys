import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computePlanetGravityMetrics,
  createInitialPlanetGravityState,
  drawPlanetGravityScene,
  stepPlanetGravityState,
  type PlanetGravityState,
} from './planetGravity';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  g: { name: 'g', unit: 'м/с²', color: '#38bdf8', hint: 'g' },
  P: { name: 'P', unit: 'Н', color: '#fbbf24', hint: 'P' },
  m: { name: 'm', unit: 'кг', color: '#34d399', hint: 'm' },
};

describe('planetGravity', () => {
  it('computes surface gravity, weight, and 10m fall time accurately', () => {
    const earth = computePlanetGravityMetrics({ M_rel: 1, R_rel: 1, m: 10 });
    expect(earth.g).toBeCloseTo(9.81, 2);
    expect(earth.weightN).toBeCloseTo(98.1, 1);
    expect(earth.fallTimeS).toBeCloseTo(1.43, 2);

    const mars = computePlanetGravityMetrics({ M_rel: 0.107, R_rel: 0.53, m: 10 });
    expect(mars.g).toBeCloseTo(3.74, 1);
    expect(mars.fallTimeS).toBeGreaterThan(earth.fallTimeS);
  });

  it('advances free-fall animation, clamps dt, and lands cleanly at y = 0', () => {
    const params = { M_rel: 1, R_rel: 1, m: 10 };
    let state: PlanetGravityState = { ...createInitialPlanetGravityState(), phase: 'running' };
    state = stepPlanetGravityState(state, params, 10); // clamped to 0.05 s
    expect(state.t).toBeCloseTo(0.05, 5);
    expect(state.y).toBeLessThan(10);

    for (let i = 0; i < 40; i += 1) {
      state = stepPlanetGravityState(state, params, 0.05);
    }
    expect(state.phase).toBe('landed');
    expect(state.y).toBe(0);
  });

  it('renders drop tower and dynamometer in dark and light themes', () => {
    const params = { M_rel: 1, R_rel: 1, m: 10 };
    const state = createInitialPlanetGravityState();

    const darkMock = createCanvasContextMock();
    drawPlanetGravityScene(darkMock.ctx, 340, 230, {
      params,
      state,
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('Масса m = 10 кг (неизменна)');

    const lightMock = createCanvasContextMock();
    drawPlanetGravityScene(lightMock.ctx, 340, 230, {
      params,
      state,
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('Вес на динамометре');
  });

  it('is registered in SIM_REGISTRY as planet_gravity', () => {
    expect(getSimScene('planet_gravity')).not.toBeNull();
  });
});