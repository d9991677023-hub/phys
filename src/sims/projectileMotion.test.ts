import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  chooseGridStep,
  compareTargetDistance,
  computeProjectileMetrics,
  createInitialProjectileState,
  drawProjectileScene,
  samplePreviewTrajectory,
  stepProjectileState,
} from './projectileMotion';

const SYMBOLS: Record<string, SymbolDef> = {
  v0: { name: 'Скорость', unit: 'м/с', color: '#f8fafc', hint: 'v0' },
  vx: { name: 'vx', unit: 'м/с', color: '#38bdf8', hint: 'vx' },
  vy: { name: 'vy', unit: 'м/с', color: '#34d399', hint: 'vy' },
  L: { name: 'L', unit: 'м', color: '#fbbf24', hint: 'L' },
};

describe('projectileMotion', () => {
  it('computes analytical metrics accurately for 45 degrees', () => {
    const params = { v0: 20, alphaDeg: 45, g: 10, y0: 0 };
    const metrics = computeProjectileMetrics(params);

    expect(metrics.vx0).toBeCloseTo(14.142, 2);
    expect(metrics.vy0).toBeCloseTo(14.142, 2);
    expect(metrics.range).toBeCloseTo(40, 2);
    expect(metrics.maxHeight).toBeCloseTo(10, 2);
    expect(metrics.flightTime).toBeCloseTo(2.828, 2);
  });

  it('steps physics with dt clamping and lands accurately on the ground', () => {
    const params = { v0: 20, alphaDeg: 30, g: 10, y0: 0 };
    const metrics = computeProjectileMetrics(params);

    let state = stepProjectileState(
      { ...createInitialProjectileState(params), phase: 'running' },
      params,
      0.5, // clamped to 0.05
    );
    expect(state.t).toBeCloseTo(0.05, 5);
    expect(state.phase).toBe('running');
    expect(state.y).toBeGreaterThan(0);

    for (let i = 0; i < 60 && state.phase !== 'landed'; i += 1) {
      state = stepProjectileState(state, params, 0.05);
    }

    expect(state.phase).toBe('landed');
    expect(state.y).toBe(0);
    expect(state.x).toBeCloseTo(metrics.range, 3);
    expect(state.trail.length).toBeGreaterThan(2);
  });

  it('samples preview trajectory and compares target distances', () => {
    const points = samplePreviewTrajectory({ v0: 20, alphaDeg: 45, g: 10 }, 20);
    expect(points.length).toBe(21);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[points.length - 1]?.x).toBeCloseTo(40, 2);

    expect(compareTargetDistance(35.3, 35, 2).status).toBe('hit');
    expect(compareTargetDistance(35.3, 45, 2).status).toBe('undershoot');
    expect(compareTargetDistance(35.3, 20, 2).status).toBe('overshoot');
    expect(chooseGridStep(45)).toBe(10);
  });

  it('draws axes, vectors in symbol colors, dashed preview, and target flag', () => {
    const mock = createCanvasContextMock();
    const params = { v0: 20, alphaDeg: 30, g: 9.81 };
    const state = {
      ...createInitialProjectileState(params),
      phase: 'landed' as const,
      x: 35.3,
      y: 0,
      trail: [
        { x: 0, y: 0 },
        { x: 17.6, y: 5.1 },
        { x: 35.3, y: 0 },
      ],
    };

    drawProjectileScene(mock.ctx, 340, 220, {
      params,
      state,
      symbols: SYMBOLS,
      mode: 'compare_target_distance',
      targetDistance: 25,
      comparisonTolerance: 2,
    });

    expect(mock.setLineDash).toHaveBeenCalledWith([5, 5]);
    expect(mock.strokeStyles).toContain('#38bdf8'); // vx
    expect(mock.strokeStyles).toContain('#34d399'); // vy
    expect(mock.strokeStyles).toContain('#fbbf24'); // trail / L
    expect(mock.texts.some((text) => text.includes('25 м'))).toBe(true);
    expect(mock.texts).toContain('vx');
    expect(mock.texts).toContain('vy');
  });
});
