import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  classifyMatterState,
  computeVaporMetrics,
  createInitialPhaseStatesState,
  drawPhaseStatesScene,
  saturationVaporPressureKpa,
  stepPhaseStatesState,
} from './phaseStates';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  T: { name: 'T', unit: 'К', color: '#fb7185', hint: 'T' },
  ion: { name: 'Ион', unit: '+', color: '#fb7185', hint: 'ion' },
  electron: { name: 'Электрон', unit: '−', color: '#38bdf8', hint: 'e' },
};

describe('phaseStates', () => {
  it('classifies all 4 states of matter by temperature', () => {
    expect(classifyMatterState(150)).toBe('solid');
    expect(classifyMatterState(300)).toBe('liquid');
    expect(classifyMatterState(500)).toBe('gas');
    expect(classifyMatterState(1200)).toBe('plasma');
  });

  it('keeps liquid particles in lower half, lets gas fill vessel, and clamps dt', () => {
    const init = createInitialPhaseStatesState();
    expect(init.particles.length).toBe(28);

    let liq = init;
    for (let i = 0; i < 40; i += 1) {
      liq = stepPhaseStatesState(liq, { T: 320 }, 0.5);
    }
    expect(liq.t).toBeCloseTo(2.0, 5); // 40 * 0.05 clamped
    expect(liq.particles.every((p) => p.y <= 0.47)).toBe(true);

    let gas = init;
    for (let i = 0; i < 60; i += 1) {
      gas = stepPhaseStatesState(gas, { T: 700 }, 0.05);
    }
    expect(gas.particles.some((p) => p.y > 0.5)).toBe(true);
  });

  it('renders plasma ions and electrons using getCanvasPalette colors for both themes', () => {
    const init = createInitialPhaseStatesState();

    const darkMock = createCanvasContextMock();
    drawPhaseStatesScene(darkMock.ctx, 340, 220, {
      params: { T: 1200 },
      state: init,
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('Плазма');
    expect(darkMock.texts).toContain('+');

    const lightMock = createCanvasContextMock();
    drawPhaseStatesScene(lightMock.ctx, 340, 220, {
      params: { T: 1200 },
      state: init,
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('Плазма');
  });

  it('is registered in SIM_REGISTRY as phase_states', () => {
    expect(getSimScene('phase_states')).not.toBeNull();
  });

  it('computes saturation pressure, relative humidity, and renders vapor/dew mode in both themes', () => {
    expect(saturationVaporPressureKpa(273)).toBeCloseTo(0.6108, 2);
    expect(saturationVaporPressureKpa(293)).toBeCloseTo(2.34, 1);

    const unsat = computeVaporMetrics({ T: 303, p: 1.5, mode: 'vapor' });
    expect(unsat.isSaturated).toBe(false);
    expect(unsat.phi).toBeGreaterThan(20);
    expect(unsat.phi).toBeLessThan(60);

    const sat = computeVaporMetrics({ T: 293, p: 3.0, mode: 'vapor' });
    expect(sat.phi).toBe(100);
    expect(sat.isSaturated).toBe(true);

    let vaporState = createInitialPhaseStatesState();
    for (let i = 0; i < 20; i += 1) {
      vaporState = stepPhaseStatesState(vaporState, { T: 293, p: 3.0, mode: 'vapor' }, 0.5);
    }
    expect(vaporState.t).toBeCloseTo(1.0, 5); // 20 * 0.05 clamped

    const darkMock = createCanvasContextMock();
    drawPhaseStatesScene(darkMock.ctx, 340, 220, {
      params: { T: 293, p: 3.0, mode: 'vapor' },
      state: vaporState,
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('Насыщенный пар');
    expect(darkMock.texts).toContain('φ = 100%');

    const lightMock = createCanvasContextMock();
    drawPhaseStatesScene(lightMock.ctx, 340, 220, {
      params: { T: 303, p: 1.5, mode: 'vapor' },
      state: vaporState,
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('Ненасыщенный пар');
  });
});
