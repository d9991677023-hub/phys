import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeIdealGasPressureKpa,
  computeThermoMetrics,
  createInitialIdealGasBoxState,
  drawIdealGasBoxScene,
  stepIdealGasBoxState,
} from './idealGasBox';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  p: { name: 'p', unit: 'кПа', color: '#38bdf8', hint: 'p' },
  T: { name: 'T', unit: 'К', color: '#fb7185', hint: 'T' },
  V: { name: 'V', unit: 'л', color: '#34d399', hint: 'V' },
  Q: { name: 'Q', unit: 'Дж', color: '#fb7185', hint: 'Q' },
  A: { name: 'A', unit: 'Дж', color: '#34d399', hint: 'A' },
  dU: { name: 'dU', unit: 'Дж', color: '#fbbf24', hint: 'dU' },
};

describe('idealGasBox', () => {
  it('computes ideal gas pressure p = nu*R*T/V and scales proportionally with T and 1/V', () => {
    const p1 = computeIdealGasPressureKpa({ V: 5, T: 300, nu: 1 });
    const pDoubleT = computeIdealGasPressureKpa({ V: 5, T: 600, nu: 1 });
    const pHalfV = computeIdealGasPressureKpa({ V: 2.5, T: 300, nu: 1 });

    expect(p1).toBeCloseTo(498.6, 1);
    expect(pDoubleT).toBeCloseTo(p1 * 2, 4);
    expect(pHalfV).toBeCloseTo(p1 * 2, 4);
  });

  it('computes thermodynamic balance deltaU = Q - A and Carnot efficiency', () => {
    const firstLaw = computeThermoMetrics({ V: 5, T: 350, Q: 600, A: 100 });
    expect(firstLaw.deltaU).toBe(500);

    const carnot = computeThermoMetrics({ V: 5, T: 350, T1: 600, T2: 300 });
    expect(carnot.efficiencyPercent).toBeCloseTo(50, 4);
  });

  it('steps particles within cylinder bounds and clamps dt to 0.05', () => {
    const params = { V: 5, T: 600, nu: 1 };
    const init = createInitialIdealGasBoxState(params);
    const next = stepIdealGasBoxState(init, params, 0.5);

    expect(next.t).toBeCloseTo(0.05, 5);
    expect(next.particles.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
  });

  it('draws mkt mode (cylinder, manometer, thermometer) for light and dark themes', () => {
    const params = { V: 5, T: 600, nu: 1, mode: 'mkt' as const };
    const state = createInitialIdealGasBoxState(params);

    const darkMock = createCanvasContextMock();
    drawIdealGasBoxScene(darkMock.ctx, 340, 240, {
      params,
      state,
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts.some((t) => t.includes('кПа'))).toBe(true);
    expect(darkMock.texts.some((t) => t.includes('600 К'))).toBe(true);

    const lightMock = createCanvasContextMock();
    drawIdealGasBoxScene(lightMock.ctx, 340, 240, {
      params,
      state,
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
  });

  it('draws isoprocess mode p(V) curve and thermo mode Q = dU + A / Carnot', () => {
    const state = createInitialIdealGasBoxState({ V: 4, T: 300, nu: 1 });

    const isoMock = createCanvasContextMock();
    drawIdealGasBoxScene(isoMock.ctx, 340, 240, {
      params: { V: 4, T: 300, nu: 1, mode: 'isoprocess', processType: 'isotherm' },
      state,
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(isoMock.texts.some((t) => t.includes('Изотерма'))).toBe(true);
    expect(isoMock.texts.some((t) => t.includes('p, кПа'))).toBe(true);

    const thermoMock = createCanvasContextMock();
    drawIdealGasBoxScene(thermoMock.ctx, 340, 240, {
      params: { V: 5, T: 350, nu: 1, mode: 'thermo', thermoSubmode: 'first_law', Q: 600, A: 100 },
      state,
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(thermoMock.fillStyles).toContain('#f8fafc');
    expect(thermoMock.texts.some((t) => t.includes('Q = ΔU + A'))).toBe(true);
    expect(thermoMock.texts).toContain('ΔU');

    const carnotMock = createCanvasContextMock();
    drawIdealGasBoxScene(carnotMock.ctx, 340, 240, {
      params: { V: 5, T: 350, nu: 1, mode: 'thermo', thermoSubmode: 'carnot', T1: 600, T2: 300 },
      state,
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(carnotMock.texts.some((t) => t.includes('η = 50,0%'))).toBe(true);
  });

  it('is registered in SIM_REGISTRY as ideal_gas_box', () => {
    expect(getSimScene('ideal_gas_box')).not.toBeNull();
  });
});
