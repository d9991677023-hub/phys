import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import indexJson from '../public/lessons/index.json';
import newtonsJson from '../public/lessons/newtons-second-law.json';
import { App } from './App';
import {
  markLessonCompleted,
  recordCardReview,
  resetMemoryProgressForTests,
} from './engine/progressStore';

describe('App lesson catalog, SRS banner, and settings', () => {
  beforeEach(() => {
    resetMemoryProgressForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads lessons from /lessons/index.json, opens LessonPlayer, and returns back', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/lessons/index.json')) {
          return { ok: true, json: async () => indexJson };
        }
        if (url.endsWith('/lessons/newtons-second-law.json')) {
          return { ok: true, json: async () => newtonsJson };
        }
        return { ok: false, status: 404 };
      }),
    );

    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Физика Наглядно' }),
    ).not.toBeNull();
    expect(screen.getByTestId('mobile-shell').className).toContain('max-w-md');

    const lessonButton = await screen.findByRole('button', {
      name: /Второй закон Ньютона/i,
    });
    expect(
      screen.getByRole('button', {
        name: /Равномерное прямолинейное движение/i,
      }),
    ).not.toBeNull();

    fireEvent.click(lessonButton);
    expect(await screen.findByText('Что разгоняет тела?')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '← Уроки' }));
    expect(
      await screen.findByRole('button', { name: /Второй закон Ньютона/i }),
    ).not.toBeNull();
  });

  it('shows completed lesson badge, SRS due banner with quick review, and export/import sheet', async () => {
    const pastDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    await markLessonCompleted('newtons-second-law', 100, pastDate);
    await recordCardReview({
      cardId: 'n2-quiz-1',
      lessonId: 'newtons-second-law',
      cardType: 'intuition_quiz',
      isCorrect: false,
      now: pastDate,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/lessons/index.json')) {
          return { ok: true, json: async () => indexJson };
        }
        if (url.endsWith('/lessons/newtons-second-law.json')) {
          return { ok: true, json: async () => newtonsJson };
        }
        return { ok: false, status: 404 };
      }),
    );

    render(<App />);

    expect(
      (await screen.findByTestId('lesson-status-newtons-second-law')).textContent,
    ).toContain('Пройдено');

    expect(await screen.findByText('Повторить сегодня (1)')).not.toBeNull();

    // Open export/import settings sheet
    fireEvent.click(screen.getByRole('button', { name: 'Экспорт / Импорт' }));
    expect(
      screen.getByRole('button', { name: 'Экспортировать прогресс (.json)' }),
    ).not.toBeNull();
    expect(
      screen.getByRole('button', { name: 'Импортировать прогресс (.json)' }),
    ).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть настройки' }));

    // Launch quick SRS review
    fireEvent.click(screen.getByRole('button', { name: 'Начать разминку' }));
    expect(await screen.findByText('Тележка и двойная сила')).not.toBeNull();
  });
});
