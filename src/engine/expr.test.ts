import { describe, expect, it } from 'vitest';
import {
  computeLiveOutputs,
  evaluateBooleanExpr,
  evaluateNumberExpr,
  parseLocalizedNumber,
} from './expr';

describe('expr engine', () => {
  it('evaluates numeric expressions safely via expr-eval', () => {
    const range = evaluateNumberExpr('v0^2 * sin(2 * alpha * PI / 180) / g', {
      v0: 20,
      alpha: 45,
      g: 9.81,
    });
    expect(range).toBeCloseTo(40.77, 2);

    expect(Number.isNaN(evaluateNumberExpr('unknownVar + 1', {}))).toBe(true);
    expect(Number.isNaN(evaluateNumberExpr('1 + (', {}))).toBe(true);
  });

  it('evaluates boolean goal expressions', () => {
    expect(evaluateBooleanExpr('L >= 40', { L: 40.8 })).toBe(true);
    expect(evaluateBooleanExpr('L >= 40', { L: 31.2 })).toBe(false);
    expect(
      evaluateBooleanExpr('abs(L - L_guess) <= 2', { L: 35.3, L_guess: 34 }),
    ).toBe(true);
    expect(
      evaluateBooleanExpr('abs(L - L_guess) <= 2', { L: 35.3, L_guess: 20 }),
    ).toBe(false);
    expect(evaluateBooleanExpr('bad(', {})).toBe(false);
  });

  it('computes chained liveOutputs in order', () => {
    const { scope, items } = computeLiveOutputs(
      [
        {
          id: 'vx',
          label: 'vx',
          unit: 'м/с',
          expr: 'v0 * cos(alpha * PI / 180)',
          precision: 1,
        },
        {
          id: 'L',
          label: 'L',
          unit: 'м',
          expr: 'vx * 2',
          precision: 1,
        },
      ],
      { v0: 20, alpha: 60 },
    );

    expect(scope.vx).toBeCloseTo(10, 5);
    expect(scope.L).toBeCloseTo(20, 5);
    expect(items[0]?.formatted).toBe('10,0');
    expect(items[1]?.formatted).toBe('20,0');
  });

  it('parses localized decimal numbers with comma or dot', () => {
    expect(parseLocalizedNumber('35,3')).toBeCloseTo(35.3, 5);
    expect(parseLocalizedNumber('  12.75 ')).toBeCloseTo(12.75, 5);
    expect(parseLocalizedNumber('')).toBeNull();
    expect(parseLocalizedNumber('abc')).toBeNull();
  });
});
