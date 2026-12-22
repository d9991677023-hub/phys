import { describe, expect, it } from 'vitest';
import { getCanvasPalette, getReadableColor } from './canvasTheme';

describe('canvasTheme', () => {
  it('returns distinct high-contrast palettes for light and dark themes', () => {
    const dark = getCanvasPalette('dark');
    const light = getCanvasPalette('light');

    expect(dark.bg).toBe('#091020');
    expect(light.bg).toBe('#f8fafc');
    expect(dark.text).not.toBe(light.text);
    expect(dark.grid).not.toBe(light.grid);
    expect(dark.axis).not.toBe(light.axis);
  });

  it('preserves exact colors in dark mode and darkens pastel colors in light mode', () => {
    expect(getReadableColor('#38bdf8', 'dark')).toBe('#38bdf8');
    expect(getReadableColor('#e2e8f0', 'dark')).toBe('#e2e8f0');

    const darkenedCyan = getReadableColor('#38bdf8', 'light');
    expect(darkenedCyan).not.toBe('#38bdf8');
    expect(darkenedCyan).toMatch(/^#[0-9a-f]{6}$/);

    const darkenedWhite = getReadableColor('#e2e8f0', 'light');
    expect(darkenedWhite).not.toBe('#e2e8f0');
    // Verify it is significantly darker than #e2e8f0
    const redByte = Number.parseInt(darkenedWhite.slice(1, 3), 16);
    expect(redByte).toBeLessThan(120);
  });
});
