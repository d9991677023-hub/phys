import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import projectileLesson from '../../../public/lessons/projectile-motion.json';
import type { ParametricTaskCardData } from '../../schema/lessonSchema';
import { createCanvasContextMock } from '../../test/canvasMock';
import { TaskCard } from './TaskCard';

describe('TaskCard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('generates variant, triggers simFeedback on check, opens solution after 2 failures, and regenerates', () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const taskCard = projectileLesson.cards.find(
      (c) => c.type === 'parametric_task',
    ) as ParametricTaskCardData;

    const onComplete = vi.fn();
    render(
      <TaskCard
        card={taskCard}
        symbols={projectileLesson.symbols}
        isCompleted={false}
        onComplete={onComplete}
      />,
    );

    const input = screen.getByLabelText('Твой ответ') as HTMLInputElement;
    expect(input.getAttribute('type')).toBe('text');
    expect(input.getAttribute('inputmode')).toBe('decimal');
    expect(screen.getByText('м')).not.toBeNull();

    const initialPrompt = screen.getByTestId('task-prompt').textContent ?? '';

    // 1st wrong attempt -> mounts visual simFeedback, solution still hidden
    fireEvent.change(input, { target: { value: '5,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));

    expect(screen.getByTestId('task-feedback').getAttribute('data-status')).toBe(
      'incorrect',
    );
    expect(screen.getByTestId('task-sim-feedback')).not.toBeNull();
    expect(screen.queryByTestId('task-solution')).toBeNull();

    // 2nd wrong attempt -> solutionSteps auto-reveal
    fireEvent.change(input, { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(screen.getByTestId('task-solution')).not.toBeNull();
    expect(onComplete).not.toHaveBeenCalled();

    // Regenerate new numbers -> resets input, feedback, solution, simFeedback
    fireEvent.click(screen.getByRole('button', { name: 'Другие числа' }));
    const nextPrompt = screen.getByTestId('task-prompt').textContent ?? '';
    expect(nextPrompt).not.toBe(initialPrompt);
    expect(input.value).toBe('');
    expect(screen.queryByTestId('task-feedback')).toBeNull();
    expect(screen.queryByTestId('task-solution')).toBeNull();
    expect(screen.queryByTestId('task-sim-feedback')).toBeNull();
  });
});
