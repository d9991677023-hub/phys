import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeHookeMetrics,
  createInitialHookeDeformationState,
  drawHookeDeformationScene,
  stepHookeDeformationState,
  type HookeDeformationState,
} from './hookeDeformation';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  F: { name: 'Сила', unit: 'Н', color: '#fb7185', hint: 'F' },
  F_el: { name: 'Сила упругости', unit: 'Н', color: '#38bdf8', hint: 'F_el' },
  k: { name: 'Жёсткость', unit: 'Н/м', color: '#fbbf24', hint: 'k' },
  dx: { name: 'Удлинение', unit: 'см', color: '#34d399', hint: 'dx' },
};

describe('hookeDeformation', () => {
  it('computes extension, elastic force, and potential energy accurately', () => {
    const m = computeHookeMetrics({ k: 200, F: 40 });
    expect(m.dxM).toBeCloseTo(0.2, 4);
    expect(m.dxCm).toBeCloseTo(20, 4);
    expect(m.elasticForce).toBeCloseTo(-40, 4);
    expect(m.energyJ).toBeCloseTo(4, 4);
  });

  it('smoothly eases spring extension toward target and clamps dt', () => {
    let state: HookeDeformationState = createInitialHookeDeformationState({ k: 200, F: 10 });
    expect(state.currentDxCm).toBeCloseTo(5, 2);

    const target = { k: 200, F: 40 };
    state = stepHookeDeformationState(state, target, 10); // clamped to 0.05 s
    expect(state.currentDxCm).toBeGreaterThan(5);
    expect(state.currentDxCm).toBeLessThan(20);
    expect(state.running).toBe(true);

    for (let i = 0; i < 40; i += 1) {
      state = stepHookeDeformationState(state, target, 0.05);
    }
    expect(state.currentDxCm).toBeCloseTo(20, 1);
    expect(state.running).toBe(false);
  });

  it('renders spring and F(Δx) graph with getCanvasPalette in both themes', () => {
    const params = { k: 200, F: 40 };
    const darkMock = createCanvasContextMock();
    drawHookeDeformationScene(darkMock.ctx, 340, 230, {
      params,
      state: createInitialHookeDeformationState(params),
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('График F(Δx)');
    expect(darkMock.texts).toContain('Fупр');

    const lightMock = createCanvasContextMock();
    drawHookeDeformationScene(lightMock.ctx, 340, 230, {
      params,
      state: createInitialHookeDeformationState(params),
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('Δx = 20,0 см');
  });

  it('is registered in SIM_REGISTRY as hooke_deformation', () => {
    expect(getSimScene('hooke_deformation')).not.toBeNull();
  });
});