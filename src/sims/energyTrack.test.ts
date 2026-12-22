import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import {
  computeEnergyTrackEnergies,
  createInitialEnergyTrackState,
  drawEnergyTrackScene,
  stepEnergyTrackState,
  type EnergyTrackState,
} from './energyTrack';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  Ep: { name: 'Ep', unit: 'Дж', color: '#38bdf8', hint: 'Ep' },
  Ek: { name: 'Ek', unit: 'Дж', color: '#34d399', hint: 'Ek' },
  Q: { name: 'Q', unit: 'Дж', color: '#fb7185', hint: 'Q' },
  v: { name: 'v', unit: 'м/с', color: '#22d3ee', hint: 'v' },
  h: { name: 'h', unit: 'м', color: '#c084fc', hint: 'h' },
};

describe('energyTrack', () => {
  it('conserves Ep + Ek + Q === m*g*h both without and with friction', () => {
    const frictionless = { h: 5, m: 2, mu: 0, g: 10 };
    let s1: EnergyTrackState = { ...createInitialEnergyTrackState(), phase: 'running' };
    for (let i = 0; i < 120 && s1.phase === 'running'; i += 1) {
      s1 = stepEnergyTrackState(s1, frictionless, 0.05);
      const e = computeEnergyTrackEnergies(frictionless, s1);
      expect(e.Ep + e.Ek + e.Q).toBeCloseTo(100, 4);
      expect(e.Q).toBeCloseTo(0, 4);
    }
    expect(s1.v).toBeCloseTo(10, 2); // sqrt(2 * 10 * 5) = 10 m/s

    const withFriction = { h: 5, m: 2, mu: 0.2, g: 10 };
    let s2: EnergyTrackState = { ...createInitialEnergyTrackState(), phase: 'running' };
    for (let i = 0; i < 120 && s2.phase === 'running'; i += 1) {
      s2 = stepEnergyTrackState(s2, withFriction, 0.05);
      const e = computeEnergyTrackEnergies(withFriction, s2);
      expect(e.Ep + e.Ek + e.Q).toBeCloseTo(100, 4);
    }
    const endEnergies = computeEnergyTrackEnergies(withFriction, s2);
    expect(endEnergies.Q).toBeGreaterThan(0);
    expect(s2.v).toBeLessThan(10);
  });

  it('draws track and Ep, Ek, Q vertical bars in symbol colors', () => {
    const mock = createCanvasContextMock();
    const params = { h: 5, m: 2, mu: 0.1, g: 10 };
    drawEnergyTrackScene(mock.ctx, 340, 240, {
      params,
      state: { t: 1, u: 4, v: 6, Q: 15, phase: 'running' },
      symbols: SYMBOLS,
    });

    expect(mock.texts).toContain('Ep');
    expect(mock.texts).toContain('Ek');
    expect(mock.texts).toContain('Q');
    expect(mock.texts.some((t) => t.includes('E = 100 Дж'))).toBe(true);
  });

  it('is registered in SIM_REGISTRY as energy_track', () => {
    expect(getSimScene('energy_track')).not.toBeNull();
  });
});
