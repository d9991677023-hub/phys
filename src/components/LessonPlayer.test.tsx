import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import newtonsJson from '../../public/lessons/newtons-second-law.json';
import projectileJson from '../../public/lessons/projectile-motion.json';
import uniformMotionJson from '../../public/lessons/uniform-motion.json';
import { createCanvasContextMock } from '../test/canvasMock';
import { LessonPlayer } from './LessonPlayer';

describe('LessonPlayer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads lesson, gates next on quiz, skips unsupported card, and finishes', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => newtonsJson,
    });
    vi.stubGlobal('fetch', fetchMock);

    const onExit = vi.fn();
    render(<LessonPlayer lessonId="newtons-second-law" onExit={onExit} />);

    expect(await screen.findByText('Что разгоняет тела?')).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      '/lessons/newtons-second-law.json',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    const progress = screen.getByTestId('stories-progress');
    expect(progress.getAttribute('aria-valuenow')).toBe('1');
    expect(progress.getAttribute('aria-valuemax')).toBe('4');

    const backBtn = screen.getByRole('button', { name: 'Назад' }) as HTMLButtonElement;
    const nextBtn = screen.getByRole('button', { name: 'Далее' }) as HTMLButtonElement;
    expect(backBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);

    // Move to quiz card (step 2)
    fireEvent.click(nextBtn);
    expect(await screen.findByText('Тележка и двойная сила')).not.toBeNull();
    expect(progress.getAttribute('aria-valuenow')).toBe('2');

    // Next must remain disabled until an option is selected
    const quizNextBtn = screen.getByRole('button', { name: 'Далее' }) as HTMLButtonElement;
    expect(quizNextBtn.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Увеличится в 2 раза/i }));
    expect(quizNextBtn.disabled).toBe(false);

    // Move to concept card 2 (step 3)
    fireEvent.click(quizNextBtn);
    expect(await screen.findByText('Масса как мера инертности')).not.toBeNull();
    expect(progress.getAttribute('aria-valuenow')).toBe('3');

    // Move to unsupported interactive_sim card (step 4)
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));
    expect(await screen.findByText('Симуляция: разгон тележки')).not.toBeNull();

    const finishBtn = screen.getByRole('button', { name: 'Завершить' }) as HTMLButtonElement;
    expect(finishBtn.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Пропустить' }));
    expect(await screen.findByText('Урок пройден!')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Вернуться к темам' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('completes uniform-motion lesson with BuilderCard and TaskCard and shows accuracy', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => uniformMotionJson,
      }),
    );

    render(<LessonPlayer lessonId="uniform-motion" onExit={() => {}} />);

    // 1. concept
    expect(await screen.findByText('Постоянная скорость')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));

    // 2. intuition_quiz (first try correct)
    expect(await screen.findByText('Кто приедет быстрее?')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Велосипедист/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));

    // 3. concept
    expect(await screen.findByText('Как найти скорость и время')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));

    // 4. formula_builder (make 1 mistake first, then fix)
    expect(await screen.findByText('Собери формулу скорости')).not.toBeNull();
    const nextBtn = screen.getByRole('button', { name: 'Далее' }) as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(true);

    const clickTray = (id: string) => {
      const btn = screen
        .getByTestId('builder-tray')
        .querySelector(`[data-token-id="${id}"]`) as HTMLButtonElement;
      fireEvent.click(btn);
    };
    clickTray('s');
    clickTray('mul');
    clickTray('t');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(nextBtn.disabled).toBe(true);

    // Fix: remove t and mul, add div and t
    const assemblyBtns = Array.from(
      screen.getByTestId('builder-assembly').querySelectorAll('button'),
    );
    fireEvent.click(assemblyBtns[2]!);
    fireEvent.click(assemblyBtns[1]!);
    clickTray('div');
    clickTray('t');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(nextBtn.disabled).toBe(false);
    fireEvent.click(nextBtn);

    // 5. parametric_task (compute exact answer from prompt)
    expect(await screen.findByText('Расчёт пути велосипедиста')).not.toBeNull();
    const finishBtn = screen.getByRole('button', { name: 'Завершить' }) as HTMLButtonElement;
    expect(finishBtn.disabled).toBe(true);

    const promptText = screen.getByTestId('task-prompt').textContent ?? '';
    const vMatch = promptText.match(/v\s*=\s*(\d+)/);
    const tMatch = promptText.match(/t\s*=\s*(\d+)/);
    const expected = Number(vMatch![1]) * Number(tMatch![1]);

    fireEvent.change(screen.getByLabelText('Твой ответ'), {
      target: { value: String(expected) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(finishBtn.disabled).toBe(false);
    fireEvent.click(finishBtn);

    // Finish screen shows 2/3 = 67% first-try accuracy
    expect(await screen.findByText('Урок пройден!')).not.toBeNull();
    expect(screen.getByTestId('lesson-accuracy').textContent).toContain('67%');
    expect(screen.getByTestId('lesson-accuracy').textContent).toContain(
      '2 из 3 с 1-й попытки',
    );
    expect(
      screen.getByRole('button', { name: 'Вернуться к темам' }),
    ).not.toBeNull();
  });

  it('renders SimCard for registered sceneId and unlocks next when goal is reached', async () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => projectileJson,
      }),
    );

    render(<LessonPlayer lessonId="projectile-motion" onExit={() => {}} />);

    expect(await screen.findByText('Два движения в одном')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));

    expect(
      await screen.findByText('Найди угол максимальной дальности'),
    ).not.toBeNull();

    const nextBtn = screen.getByRole('button', { name: 'Далее' }) as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(true);

    const alphaSlider = screen.getByLabelText(/Угол броска/i);
    fireEvent.change(alphaSlider, { target: { value: '45' } });

    await waitFor(() => {
      expect(nextBtn.disabled).toBe(false);
    });
  });

  it('shows error state when lesson request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      }),
    );

    render(<LessonPlayer lessonId="missing-lesson" onExit={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('Не удалось открыть урок')).not.toBeNull();
    });
    expect(screen.getByRole('button', { name: 'Повторить' })).not.toBeNull();
  });
});
