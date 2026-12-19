import type {
  ParametricTaskCardData,
  TaskParamSpec,
} from '../schema/lessonSchema';
import { evaluateNumberExpr, parseLocalizedNumber } from './expr';

export interface GeneratedSolutionStep {
  text: string;
  latex?: string;
}

export interface GeneratedTaskInstance {
  params: Record<string, number>;
  scope: Record<string, number>;
  promptText: string;
  expectedAnswer: number;
  formattedExpectedAnswer: string;
  tolerance: number;
  solutionSteps: GeneratedSolutionStep[];
}

export type TaskCheckResult =
  | { status: 'invalid'; message: string }
  | { status: 'correct'; parsedValue: number; delta: number }
  | { status: 'incorrect'; parsedValue: number; delta: number };

export function formatLocalizedNumber(value: number, precision?: number): string {
  if (!Number.isFinite(value)) {
    return '—';
  }
  if (typeof precision === 'number') {
    return value.toFixed(precision).replace('.', ',');
  }
  if (Number.isInteger(value)) {
    return String(value);
  }
  return Number(value.toFixed(2)).toString().replace('.', ',');
}

export function getCandidateValues(spec: TaskParamSpec): number[] {
  if (spec.values && spec.values.length > 0) {
    return spec.values;
  }

  const min = spec.min ?? 0;
  const max = spec.max ?? min;
  const step = spec.step ?? 1;

  if (step <= 0 || max <= min) {
    return [min];
  }

  const result: number[] = [];
  const count = Math.floor((max - min) / step + 1e-9);
  for (let i = 0; i <= count; i += 1) {
    const raw = min + i * step;
    const rounded = Number(raw.toFixed(6));
    if (rounded <= max + 1e-9) {
      result.push(rounded);
    }
  }

  return result.length > 0 ? result : [min];
}

export function interpolateTemplate(
  template: string,
  scope: Record<string, number>,
  precisionMap: Record<string, number> = {},
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(scope, key)) {
      return match;
    }
    return formatLocalizedNumber(scope[key]!, precisionMap[key]);
  });
}

function areParamsEqual(
  a: Record<string, number>,
  b: Record<string, number>,
  names: string[],
): boolean {
  return names.every((name) => a[name] === b[name]);
}

function pickRandomParams(
  specs: TaskParamSpec[],
  rng: () => number,
): Record<string, number> {
  const picked: Record<string, number> = {};
  for (const spec of specs) {
    const candidates = getCandidateValues(spec);
    const index = Math.min(
      candidates.length - 1,
      Math.max(0, Math.floor(rng() * candidates.length)),
    );
    picked[spec.name] = candidates[index]!;
  }
  return picked;
}

export function generateTaskInstance(
  card: ParametricTaskCardData,
  options?: { rng?: () => number; previousParams?: Record<string, number> },
): GeneratedTaskInstance {
  const rng = options?.rng ?? Math.random;
  const specs = card.params ?? [];
  const paramNames = specs.map((spec) => spec.name);

  const totalCombinations = specs.reduce(
    (acc, spec) => acc * getCandidateValues(spec).length,
    1,
  );

  let chosenParams = pickRandomParams(specs, rng);
  if (options?.previousParams && totalCombinations > 1) {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      if (!areParamsEqual(chosenParams, options.previousParams, paramNames)) {
        break;
      }
      chosenParams = pickRandomParams(specs, rng);
    }

    // Deterministic fallback if RNG kept colliding with previousParams
    if (areParamsEqual(chosenParams, options.previousParams, paramNames)) {
      for (const spec of specs) {
        const candidates = getCandidateValues(spec);
        if (candidates.length > 1) {
          const currentIndex = candidates.indexOf(options.previousParams[spec.name]!);
          const nextIndex = (currentIndex + 1) % candidates.length;
          chosenParams[spec.name] = candidates[nextIndex]!;
          break;
        }
      }
    }
  }

  const scope: Record<string, number> = {
    ...(card.constants ?? {}),
    ...chosenParams,
  };

  const precisionMap: Record<string, number> = {};
  for (const item of card.intermediates ?? []) {
    const value = evaluateNumberExpr(item.expr, scope);
    if (Number.isFinite(value)) {
      scope[item.id] = value;
    }
    if (typeof item.precision === 'number') {
      precisionMap[item.id] = item.precision;
    }
  }

  const answerPrecision = card.precision ?? 1;
  const expectedAnswer = card.answerExpr
    ? evaluateNumberExpr(card.answerExpr, scope)
    : Number.NaN;

  if (Number.isFinite(expectedAnswer)) {
    scope.answer = expectedAnswer;
    precisionMap.answer = answerPrecision;
  }

  const tolerance =
    typeof card.tolerance === 'number'
      ? card.tolerance
      : Number.isFinite(expectedAnswer)
        ? Math.max(0.05, Math.abs(expectedAnswer) * (card.relativeTolerance ?? 0.03))
        : 0.05;

  const promptText = interpolateTemplate(
    card.prompt ?? card.title,
    scope,
    precisionMap,
  );

  const solutionSteps: GeneratedSolutionStep[] = (card.solutionSteps ?? []).map(
    (step) => ({
      text: interpolateTemplate(step.text, scope, precisionMap),
      latex: step.latex
        ? interpolateTemplate(step.latex, scope, precisionMap)
        : undefined,
    }),
  );

  return {
    params: chosenParams,
    scope,
    promptText,
    expectedAnswer,
    formattedExpectedAnswer: formatLocalizedNumber(expectedAnswer, answerPrecision),
    tolerance,
    solutionSteps,
  };
}

export function checkTaskAnswer(
  userInput: string,
  instance: GeneratedTaskInstance,
  card: ParametricTaskCardData,
): TaskCheckResult {
  const parsedValue = parseLocalizedNumber(userInput);
  if (parsedValue === null) {
    return {
      status: 'invalid',
      message: 'Введи число (можно использовать запятую или точку).',
    };
  }

  const tolerance =
    typeof card.tolerance === 'number' ? card.tolerance : instance.tolerance;
  const delta = parsedValue - instance.expectedAnswer;
  const isCorrect =
    Number.isFinite(instance.expectedAnswer) && Math.abs(delta) <= tolerance + 1e-9;

  return {
    status: isCorrect ? 'correct' : 'incorrect',
    parsedValue,
    delta,
  };
}
