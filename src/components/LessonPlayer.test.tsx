import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import projectileJson from '../../public/lessons/projectile-motion.json';
import uniformMotionJson from '../../public/lessons/uniform-motion.json';
import type { Lesson } from '../schema/lessonSchema';
import { createCanvasContextMock } from '../test/canvasMock';
import { LessonPlayer } from './LessonPlayer';

const LESSON_WITH_PLACEHOLDER: Lesson = {
  id: 'placeholder-lesson',
  title: 'Тестовый урок',
  topic: 'Тест',
  durationMinutes: 2,
  difficulty: 'basic',
  symbols: {
    F: { name: 'Сила', unit: 'Н', color: '#38bdf8', hint: 'Сила' },
  },
  cards: [
    {
      id: 'p-1',
      type: 'concept',
      title: 'Вступление',
      body: 'Короткое пояснение.',
    },
    {
      id: 'p-2',
      type: 'intuition_quiz',
      title: 'Быстрый вопрос',
      question: 'Что больше?',
      options: [
        { id: 'a', label: 'Вариант A', feedback: 'Ок' },
        { id: 'b', label: 'Вариант B', feedback: 'Неа' },
      ],
      correctOptionId: 'a',
    },
    {
      id: 'p-3',
      type: 'interactive_sim',
      title: 'Будущая симуляция',
      description: 'Ещё не зарегистрирована.',
      simType: 'future_unregistered_scene',
    },
  ],
};

describe('LessonPlayer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads lesson, gates next on quiz, skips unsupported card, and finishes', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => LESSON_WITH_PLACEHOLDER,
    });
    vi.stubGlobal('fetch', fetchMock);

    const onExit = vi.fn();
    render(<LessonPlayer lessonId="placeholder-lesson" onExit={onExit} />);

    expect(await screen.findByText('Вступление')).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      '/lessons/placeholder-lesson.json',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    const progress = screen.getByTestId('stories-progress');
    expect(progress.getAttribute('aria-valuenow')).toBe('1');
    expect(progress.getAttribute('aria-valuemax')).toBe('3');

    const backBtn = screen.getByRole('button', { name: 'Назад' }) as HTMLButtonElement;
    const nextBtn = screen.getByRole('button', { name: 'Далее' }) as HTMLButtonElement;
    expect(backBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);

    // Move to quiz card (step 2)
    fireEvent.click(nextBtn);
    expect(await screen.findByText('Быстрый вопрос')).not.toBeNull();
    expect(progress.getAttribute('aria-valuenow')).toBe('2');

    // Next must remain disabled until an option is selected
    const quizNextBtn = screen.getByRole('button', { name: 'Далее' }) as HTMLButtonElement;
    expect(quizNextBtn.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Вариант A/i }));
    expect(quizNextBtn.disabled).toBe(false);

    // Move to unsupported interactive_sim card (step 3)
    fireEvent.click(quizNextBtn);
    expect(await screen.findByText('Будущая симуляция')).not.toBeNull();

    const finishBtn = screen.getByRole('button', { name: 'Завершить' }) as HTMLButtonElement;
    expect(finishBtn.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Пропустить' }));
    expect(await screen.findByText('Урок пройден!')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Вернуться к темам' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('completes uniform-motion lesson including path vs displacement, sim, random builder, and task', async () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => uniformMotionJson,
      }),
    );

    render(<LessonPlayer lessonId="uniform-motion" onExit={() => {}} />);

    // 1. path vs displacement concept
    expect(
      await screen.findByText('Путь и перемещение: в чём разница?'),
    ).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));

    // 2. concept constant velocity
    expect(await screen.findByText('Постоянная скорость')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));

    // 3. intuition_quiz (first try correct)
    expect(await screen.findByText('Кто приедет быстрее?')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Велосипедист/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));

    // 4. interactive_sim (cart_acceleration uniform motion)
    expect(
      await screen.findByText('Тележка с постоянной скоростью'),
    ).not.toBeNull();
    const simNextBtn = screen.getByRole('button', { name: 'Далее' }) as HTMLButtonElement;
    expect(simNextBtn.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Скорость v/i), {
      target: { value: '5' },
    });
    // Must stay disabled until explicit verification via "Проверить"
    expect(simNextBtn.disabled).toBe(true);
    fireEvent.click(screen.getByTestId('sim-verify-button'));
    await waitFor(() => expect(simNextBtn.disabled).toBe(false));
    fireEvent.click(simNextBtn);

    // 5. concept v = s/t
    expect(await screen.findByText('Как найти скорость и время')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Далее' }));

    // 6. multi-variant formula_builder (solve whichever variable was randomly picked)
    expect(await screen.findByText('Конструктор формулы s, v, t')).not.toBeNull();
    const builderNextBtn = screen.getByRole('button', { name: 'Далее' }) as HTMLButtonElement;
    expect(builderNextBtn.disabled).toBe(true);

    const variantId = screen
      .getByTestId('builder-assembly')
      .getAttribute('data-variant-id');
    const clickTray = (id: string) => {
      const btn = screen
        .getByTestId('builder-tray')
        .querySelector(`[data-token-id="${id}"]`) as HTMLButtonElement;
      fireEvent.click(btn);
    };

    const sequenceByVariant: Record<string, string[]> = {
      'find-v': ['s', 'div', 't'],
      'find-t': ['s', 'div', 'v'],
      'find-s': ['v', 'mul', 't'],
    };
    const wrongSeqByVariant: Record<string, string[]> = {
      'find-v': ['s', 'mul', 't'],
      'find-t': ['s', 'mul', 'v'],
      'find-s': ['v', 'div', 't'],
    };

    // Make 1 mistake first
    for (const tokenId of wrongSeqByVariant[variantId!]!) {
      clickTray(tokenId);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(builderNextBtn.disabled).toBe(true);

    // Clear and submit correct sequence
    fireEvent.click(screen.getByRole('button', { name: 'Очистить' }));
    for (const tokenId of sequenceByVariant[variantId!]!) {
      clickTray(tokenId);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(builderNextBtn.disabled).toBe(false);
    fireEvent.click(builderNextBtn);

    // 7. parametric_task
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

    expect(await screen.findByText('Урок пройден!')).not.toBeNull();
    expect(screen.getByTestId('lesson-accuracy').textContent).toContain('67%');
    expect(screen.getByTestId('lesson-accuracy').textContent).toContain(
      '2 из 3 с 1-й попытки',
    );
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
    // Moving slider to target must NOT unlock "Далее" without clicking "Проверить"
    expect(nextBtn.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('sim-verify-button'));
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
