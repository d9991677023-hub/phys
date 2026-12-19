import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import projectileLesson from '../../../public/lessons/projectile-motion.json';
import type { InteractiveSimCardData } from '../../schema/lessonSchema';
import { createCanvasContextMock } from '../../test/canvasMock';
import { SimCard } from './SimCard';

describe('SimCard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('respects locked controls, updates expr-eval liveOutputs, and completes on goal', () => {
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

    expect(v0Slider.disabled).toBe(true);
    expect(alphaSlider.disabled).toBe(false);
    expect(onComplete).not.toHaveBeenCalled();

    // At 25 deg, L < 40; at 45 deg, L ≈ 40.8 >= 40
    fireEvent.change(alphaSlider, { target: { value: '45' } });

    expect(screen.getByTestId('live-output-L').textContent).toContain('40,8');
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('sim-goal-success').textContent).toContain(
      exploreCard.goal?.successMessage ?? '',
    );
  });

  it('supports compare_target_distance decimal input with comma and requires launch', () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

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

    // Enter correct guess with comma (35,3 m); requireLaunch means goal waits until landing
    fireEvent.change(guessInput, { target: { value: '35,3' } });
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Запустить' }));

    // Simulate enough frames for the projectile to land (flight time ≈ 2.04s, dt clamped to 0.05s)
    let now = 0;
    for (let i = 0; i < 60 && rafCallbacks.length > 0; i += 1) {
      const cb = rafCallbacks.shift()!;
      now += 50;
      act(() => {
        cb(now);
      });
    }

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('sim-goal-success')).not.toBeNull();
  });
});
