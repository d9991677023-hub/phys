import { Parser } from 'expr-eval';
import type { SimLiveOutput } from '../schema/lessonSchema';

const safeParser = new Parser({
  allowMemberAccess: false,
  operators: {
    assignment: false,
    fndef: false,
  },
});

export const RESERVED_EXPR_NAMES: ReadonlySet<string> = new Set([
  ...Object.keys((safeParser as unknown as { unaryOps: Record<string, unknown> }).unaryOps),
  ...Object.keys((safeParser as unknown as { functions: Record<string, unknown> }).functions),
  ...Object.keys((safeParser as unknown as { consts: Record<string, unknown> }).consts),
]);

export function getExprVariables(expr: string): string[] {
  return safeParser.parse(expr).variables();
}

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
  } catch (error) {
    console.error(`[expr] Failed to evaluate numeric expression "${expr}":`, error);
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
  } catch (error) {
    console.error(`[expr] Failed to evaluate boolean expression "${expr}":`, error);
    return false;
  }
}

export function computeLiveOutputs(
  outputs: SimLiveOutput[],
  baseScope: Record<string, number>,
): { scope: Record<string, number>; items: ComputedLiveOutput[] } {
  const scope: Record<string, number> = { PI: Math.PI, ...baseScope };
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
