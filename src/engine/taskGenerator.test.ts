import { describe, expect, it } from 'vitest';
import type { ParametricTaskCardData } from '../schema/lessonSchema';
import {
  checkTaskAnswer,
  generateTaskInstance,
  getCandidateValues,
  interpolateTemplate,
} from './taskGenerator';

const PROJECTILE_TASK: ParametricTaskCardData = {
  id: 'task-pm',
  type: 'parametric_task',
  title: 'Дальность полёта',
  prompt: 'v0 = {{v0}}, alpha = {{alpha}}, g = {{g}}',
  params: [
    { name: 'v0', values: [20, 30] },
    { name: 'alpha', values: [30, 45] },
  ],
  constants: { g: 10 },
  intermediates: [{ id: 'v0Sq', expr: 'v0^2', precision: 0 }],
  answerExpr: 'v0^2 * sin(2 * alpha * PI / 180) / g',
  relativeTolerance: 0.03,
  precision: 1,
  unit: 'м',
  solutionSteps: [
    { text: 'v0^2 = {{v0Sq}}, ответ = {{answer}} м' },
  ],
};

describe('taskGenerator', () => {
  it('expands min/max/step ranges and interpolates templates', () => {
    expect(getCandidateValues({ name: 'v', min: 4, max: 10, step: 2 })).toEqual([
      4, 6, 8, 10,
    ]);
    expect(
      interpolateTemplate('s = {{v}} * {{t}} = {{ans}}', {
        v: 5,
        t: 2.5,
        ans: 12.5,
      }),
    ).toBe('s = 5 * 2,5 = 12,5');
  });

  it('computes expected answer via expr-eval and avoids previousParams on regenerate', () => {
    // Fixed rng always returning 0 would pick (20, 30) again unless deduplication works
    const first = generateTaskInstance(PROJECTILE_TASK, { rng: () => 0 });
    expect(first.params).toEqual({ v0: 20, alpha: 30 });
    expect(first.expectedAnswer).toBeCloseTo(34.64, 1);
    expect(first.solutionSteps[0]?.text).toContain('v0^2 = 400');

    const second = generateTaskInstance(PROJECTILE_TASK, {
      rng: () => 0,
      previousParams: first.params,
    });
    expect(second.params).not.toEqual(first.params);
  });

  it('validates localized comma/dot user input against tolerance', () => {
    const instance = generateTaskInstance(PROJECTILE_TASK, { rng: () => 0 });
    // expectedAnswer ≈ 34.64
    expect(checkTaskAnswer('34,6', instance, PROJECTILE_TASK).status).toBe(
      'correct',
    );
    expect(checkTaskAnswer('34.7', instance, PROJECTILE_TASK).status).toBe(
      'correct',
    );
    expect(checkTaskAnswer('10', instance, PROJECTILE_TASK).status).toBe(
      'incorrect',
    );
    expect(checkTaskAnswer('не число', instance, PROJECTILE_TASK).status).toBe(
      'invalid',
    );
  });
});
