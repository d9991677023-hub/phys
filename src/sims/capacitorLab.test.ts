import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeCapacitorMetrics,
  computeCircuitMetrics,
  drawCapacitorLabScene,
} from './capacitorLab';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  C: { name: 'C', unit: 'пФ', color: '#34d399', hint: 'C' },
  eps: { name: 'eps', unit: 'б/р', color: '#c084fc', hint: 'eps' },
  W: { name: 'W', unit: 'мкДж', color: '#fbbf24', hint: 'W' },
};

describe('capacitorLab', () => {
  it('computes flat capacitor capacitance, charge, and energy accurately', () => {
    const air = computeCapacitorMetrics({ S: 100, d: 2.5, eps: 1, U: 100 });
    expect(air.cPf).toBeCloseTo(35.42, 1);
    expect(air.qNc).toBeCloseTo(3.54, 1);
    expect(air.energyUj).toBeCloseTo(0.18, 2);

    const glass = computeCapacitorMetrics({ S: 100, d: 3.5, eps: 7, U: 100 });
    expect(glass.cPf).toBeCloseTo(177.08, 1);
  });

  it('computes parallel and series equivalent capacitance', () => {
    const par = computeCircuitMetrics({ C1: 6, C2: 3, topology: 'parallel' });
    expect(par.cEq).toBeCloseTo(9, 2);

    const ser = computeCircuitMetrics({ C1: 6, C2: 3, topology: 'series' });
    expect(ser.cEq).toBeCloseTo(2, 2);
  });

  it('renders plate and circuit modes using getCanvasPalette in dark and light themes', () => {
    const darkPlate = createCanvasContextMock();
    drawCapacitorLabScene(darkPlate.ctx, 340, 230, {
      params: { S: 100, d: 3.5, eps: 7, U: 100, mode: 'plate' },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkPlate.fillStyles).toContain('#091020');
    expect(darkPlate.texts).toContain('Ёмкость C');
    expect(darkPlate.texts).toContain('177,1 пФ');

    const lightCircuit = createCanvasContextMock();
    drawCapacitorLabScene(lightCircuit.ctx, 340, 230, {
      params: { C1: 6, C2: 3, topology: 'series', mode: 'circuit' },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightCircuit.fillStyles).toContain('#f8fafc');
    expect(lightCircuit.texts).toContain('Последовательное соединение');
    expect(lightCircuit.texts).toContain('Cобщ = 2,00 мкФ');
  });

  it('is registered in SIM_REGISTRY as capacitor_lab', () => {
    expect(getSimScene('capacitor_lab')).not.toBeNull();
  });
});