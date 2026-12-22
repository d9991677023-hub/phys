import { describe, expect, it } from 'vitest';
import type { SymbolDef } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import { classifyLunarPhase, drawOrbitalPhasesScene } from './orbitalPhases';
import { getSimScene } from './registry';

const SYMBOLS: Record<string, SymbolDef> = {
  Sun: { name: 'Sun', unit: 'источник', color: '#fbbf24', hint: 'Sun' },
  Earth: { name: 'Earth', unit: 'планета', color: '#38bdf8', hint: 'Earth' },
};

describe('orbitalPhases', () => {
  it('classifies lunar phases and solar/lunar eclipse alignments accurately', () => {
    const newMoon = classifyLunarPhase(0);
    expect(newMoon.phaseName).toBe('Новолуние');
    expect(newMoon.illuminationFraction).toBeCloseTo(0, 3);
    expect(newMoon.eclipseType).toBe('solar');

    const firstQ = classifyLunarPhase(90);
    expect(firstQ.phaseName).toBe('Первая четверть');
    expect(firstQ.illuminationFraction).toBeCloseTo(0.5, 3);
    expect(firstQ.eclipseType).toBe('none');

    const fullMoon = classifyLunarPhase(180);
    expect(fullMoon.phaseName).toBe('Полнолуние');
    expect(fullMoon.illuminationFraction).toBeCloseTo(1, 3);
    expect(fullMoon.eclipseType).toBe('lunar');

    const lastQ = classifyLunarPhase(270);
    expect(lastQ.phaseName).toBe('Последняя четверть');
    expect(lastQ.eclipseType).toBe('none');
  });

  it('renders orbital diagram and Earth-view inset in dark and light themes', () => {
    const darkMock = createCanvasContextMock();
    drawOrbitalPhasesScene(darkMock.ctx, 340, 230, {
      params: { phase_angle: 180 },
      symbols: SYMBOLS,
      theme: 'dark',
    });
    expect(darkMock.fillStyles).toContain('#091020');
    expect(darkMock.texts).toContain('Полнолуние');
    expect(darkMock.texts).toContain('Вид с Земли');

    const lightMock = createCanvasContextMock();
    drawOrbitalPhasesScene(lightMock.ctx, 340, 230, {
      params: { phase_angle: 0 },
      symbols: SYMBOLS,
      theme: 'light',
    });
    expect(lightMock.fillStyles).toContain('#f8fafc');
    expect(lightMock.texts).toContain('Новолуние');
  });

  it('is registered in SIM_REGISTRY as orbital_phases', () => {
    expect(getSimScene('orbital_phases')).not.toBeNull();
  });
});