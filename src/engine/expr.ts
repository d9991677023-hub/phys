import { Parser } from 'expr-eval';
import type { SimLiveOutput } from '../schema/lessonSchema';

const safeParser = new Parser({
  allowMemberAccess: false,
  operators: {
    assignment: false,
    fndef: false,
  },
});

export interface ComputedLiveOutput extends SimLiveOutput {
  value: number;
  formatted: string;
}

export function evaluateNumberExpr(
  expr: string,
  scope: Record<string, number>,
): number {
  try {
    const result: unknown = safeParser.parse(expr).evaluate(scope);
    if (typeof result === 'number' && Number.isFinite(result)) {
      return result;
    }
    return Number.NaN;
  } catch {
    return Number.NaN;
  }
}

export function evaluateBooleanExpr(
  expr: string,
  scope: Record<string, number>,
): boolean {
  try {
    const result: unknown = safeParser.parse(expr).evaluate(scope);
    if (typeof result === 'boolean') {
      return result;
    }
    if (typeof result === 'number') {
      return Number.isFinite(result) && result !== 0;
    }
    return false;
  } catch {
    return false;
  }
}

export function computeLiveOutputs(
  outputs: SimLiveOutput[],
  baseScope: Record<string, number>,
): { scope: Record<string, number>; items: ComputedLiveOutput[] } {
  const scope: Record<string, number> = { ...baseScope };
  const items: ComputedLiveOutput[] = [];

  for (const output of outputs) {
    const value = evaluateNumberExpr(output.expr, scope);
    if (Number.isFinite(value)) {
      scope[output.id] = value;
    }

    const precision = output.precision ?? 1;
    const formatted = Number.isFinite(value)
      ? value.toFixed(precision).replace('.', ',')
      : '—';

    items.push({
      ...output,
      value,
      formatted,
    });
  }

  return { scope, items };
}

export function parseLocalizedNumber(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (normalized.length === 0) {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}
