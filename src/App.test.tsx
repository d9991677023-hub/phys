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
    expect(screen.getByTestId('module-progress-demo').textContent).toBe(
      'Пройдено 1 из 6 доступных',
    );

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

  it('groups lessons by module order, disables coming_soon lessons and highlights exams', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/lessons/index.json')) {
        return { ok: true, json: async () => indexJson };
      }
      return { ok: false, status: 404 };
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<App />);
    await screen.findByTestId('module-demo');

    const moduleOrder = Array.from(
      container.querySelectorAll('section[data-testid^="module-"]'),
    ).map((node) => node.getAttribute('data-testid'));
    expect(moduleOrder).toEqual([
      'module-mech',
      'module-mol',
      'module-el',
      'module-opt',
      'module-astro',
      'module-final',
      'module-demo',
    ]);

    expect(screen.getByTestId('module-progress-mech').textContent).toBe(
      'Пройдено 0 из 8 доступных',
    );
    expect(screen.getByTestId('module-progress-demo').textContent).toBe(
      'Пройдено 0 из 6 доступных',
    );
    expect(screen.getByTestId('module-progress-mol').textContent).toBe(
      'Пока нет доступных уроков',
    );

    // Module with available lessons (mech) starts expanded; intro-01..mech-exam are playable
    for (const id of [
      'intro-01',
      'mech-01',
      'mech-02',
      'mech-03',
      'mech-04',
      'mech-05',
      'mech-06',
      'mech-exam',
    ]) {
      expect((screen.getByTestId(`lesson-${id}`) as HTMLButtonElement).disabled).toBe(
        false,
      );
    }

    const exam = screen.getByTestId('lesson-mech-exam');
    expect(exam.getAttribute('data-kind')).toBe('exam');
    expect(exam.textContent).toContain('Контрольная');
    expect(exam.className).toContain('border-amber-400');

    // Modules without available lessons start collapsed
    expect(screen.queryByTestId('lesson-mol-01')).toBeNull();
    const molToggle = screen.getByRole('button', { name: /Раздел 2\. Молекулярная физика/ });
    expect(molToggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(molToggle);
    expect(molToggle.getAttribute('aria-expanded')).toBe('true');

    // Coming soon lessons remain disabled and never trigger fetch
    const comingSoon = screen.getByTestId('lesson-mol-01') as HTMLButtonElement;
    expect(comingSoon.disabled).toBe(true);
    expect(comingSoon.textContent).toContain('Скоро');
    fireEvent.click(comingSoon);
    expect(screen.queryByRole('button', { name: '← Уроки' })).toBeNull();
    expect(
      fetchMock.mock.calls.some(([input]) => String(input).endsWith('/mol-01.json')),
    ).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Итоговая аттестация/ }));
    const finalExam = screen.getByTestId('lesson-final-cert') as HTMLButtonElement;
    expect(finalExam.getAttribute('data-kind')).toBe('final_exam');
    expect(finalExam.textContent).toContain('Итоговый зачёт');
    expect(finalExam.className).toContain('border-fuchsia-400');
    expect(finalExam.disabled).toBe(true);

    // Collapse again
    fireEvent.click(molToggle);
    expect(screen.queryByTestId('lesson-mol-01')).toBeNull();
  });
});
