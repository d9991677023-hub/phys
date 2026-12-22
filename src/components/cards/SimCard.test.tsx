import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import projectileLesson from '../../../public/lessons/projectile-motion.json';
import type { InteractiveSimCardData } from '../../schema/lessonSchema';
import { createCanvasContextMock } from '../../test/canvasMock';
import { SimCard } from './SimCard';

describe('SimCard explicit goal verification', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does NOT auto-complete on slider change, shows error on wrong check, hides error on slider move, and completes only after clicking "Проверить"', () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);

    const exploreCard = projectileLesson.cards[1] as InteractiveSimCardData;
    const onComplete = vi.fn();

    render(
      <SimCard
        card={exploreCard}
        symbols={projectileLesson.symbols}
        isCompleted={false}
        onComplete={onComplete}
      />,
    );

    const v0Slider = screen.getByLabelText(/Начальная скорость/i) as HTMLInputElement;
    const alphaSlider = screen.getByLabelText(/Угол броска/i) as HTMLInputElement;
    const verifyBtn = screen.getByTestId('sim-verify-button');

    expect(v0Slider.disabled).toBe(true);
    expect(alphaSlider.disabled).toBe(false);

    // 1. Wrong check shows error with attempt count and does not complete
    fireEvent.click(verifyBtn);
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByTestId('sim-goal-error').textContent).toContain('попытка 1');
    expect(screen.queryByTestId('sim-goal-success')).toBeNull();

    // 2. Moving a slider hides the error immediately
    fireEvent.change(alphaSlider, { target: { value: '45' } });
    expect(screen.queryByTestId('sim-goal-error')).toBeNull();

    // 3. Even at the exact target value (L ≈ 40.8 >= 40), it must NOT auto-complete
    expect(screen.getByTestId('live-output-L').textContent).toContain('40,8');
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sim-goal-success')).toBeNull();

    // 4. Clicking "Проверить" completes and shows successMessage
    fireEvent.click(verifyBtn);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('sim-goal-success').textContent).toContain(
      exploreCard.goal?.successMessage ?? '',
    );
    expect(screen.queryByTestId('sim-verify-button')).toBeNull();
  });

  it('keeps completed state when user moves sliders after successful verification', () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);

    const exploreCard = projectileLesson.cards[1] as InteractiveSimCardData;
    const onComplete = vi.fn();

    render(
      <SimCard
        card={exploreCard}
        symbols={projectileLesson.symbols}
        isCompleted={true}
        onComplete={onComplete}
      />,
    );

    const alphaSlider = screen.getByLabelText(/Угол броска/i) as HTMLInputElement;
    expect(screen.getByTestId('sim-goal-success')).not.toBeNull();
    expect(screen.queryByTestId('sim-verify-button')).toBeNull();

    // Move slider away from target — completed state must remain
    fireEvent.change(alphaSlider, { target: { value: '15' } });
    expect(screen.getByTestId('sim-goal-success')).not.toBeNull();
    expect(screen.queryByTestId('sim-goal-error')).toBeNull();
  });

  it('supports compare_target_distance decimal input with comma and verifies via button', () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);

    const guessCard = projectileLesson.cards[2] as InteractiveSimCardData;
    const onComplete = vi.fn();

    render(
      <SimCard
        card={guessCard}
        symbols={projectileLesson.symbols}
        isCompleted={false}
        onComplete={onComplete}
      />,
    );

    const guessInput = screen.getByLabelText(/L_guess/i) as HTMLInputElement;
    expect(guessInput.getAttribute('type')).toBe('text');
    expect(guessInput.getAttribute('inputmode')).toBe('decimal');

    // Wrong guess
    fireEvent.change(guessInput, { target: { value: '10,0' } });
    fireEvent.click(screen.getByTestId('sim-verify-button'));
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByTestId('sim-goal-error')).not.toBeNull();

    // Correct guess with comma — still does not auto-complete until "Проверить"
    fireEvent.change(guessInput, { target: { value: '35,3' } });
    expect(screen.queryByTestId('sim-goal-error')).toBeNull();
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('sim-verify-button'));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('sim-goal-success')).not.toBeNull();
  });

  it('hides "Проверить" button when card has no goal (sandbox mode)', () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);

    const sandboxCard: InteractiveSimCardData = {
      ...(projectileLesson.cards[1] as InteractiveSimCardData),
      id: 'sandbox-sim',
      goal: undefined,
    };

    render(
      <SimCard
        card={sandboxCard}
        symbols={projectileLesson.symbols}
        isCompleted={false}
        onComplete={() => {}}
      />,
    );

    expect(screen.queryByTestId('sim-verify-button')).toBeNull();
    expect(screen.queryByTestId('sim-goal-success')).toBeNull();
  });
});
