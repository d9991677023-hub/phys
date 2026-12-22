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
      'Пройдено 0 из 9 доступных',
    );
    expect(screen.getByTestId('module-progress-el').textContent).toBe(
      'Пройдено 0 из 5 доступных',
    );
    expect(screen.getByTestId('module-progress-opt').textContent).toBe(
      'Пройдено 0 из 5 доступных',
    );
    expect(screen.getByTestId('module-progress-astro').textContent).toBe(
      'Пройдено 0 из 6 доступных',
    );
    expect(screen.getByTestId('module-progress-final').textContent).toBe(
      'Пройдено 0 из 1 доступных',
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
      'mol-01',
      'mol-02',
      'mol-03',
      'mol-04',
      'mol-05',
      'mol-06',
      'mol-07',
      'mol-08',
      'mol-exam',
      'el-01',
      'el-02',
      'el-03',
      'el-04',
      'el-exam',
      'opt-01',
      'opt-02',
      'opt-03',
      'opt-04',
      'opt-exam',
      'astro-01',
      'astro-02',
      'astro-03',
      'astro-04',
      'astro-05',
      'astro-exam',
      'final-cert',
    ]) {
      expect((screen.getByTestId(`lesson-${id}`) as HTMLButtonElement).disabled).toBe(
        false,
      );
    }

    const exam = screen.getByTestId('lesson-mech-exam');
    expect(exam.getAttribute('data-kind')).toBe('exam');
    expect(exam.textContent).toContain('Контрольная');
    expect(exam.className).toContain('border-amber-400');

    const molExam = screen.getByTestId('lesson-mol-exam');
    expect(molExam.getAttribute('data-kind')).toBe('exam');
    expect(molExam.textContent).toContain('Контрольная');
    expect(molExam.className).toContain('border-amber-400');

    const elExam = screen.getByTestId('lesson-el-exam');
    expect(elExam.getAttribute('data-kind')).toBe('exam');
    expect(elExam.textContent).toContain('Контрольная');
    expect(elExam.className).toContain('border-amber-400');

    const optExam = screen.getByTestId('lesson-opt-exam');
    expect(optExam.getAttribute('data-kind')).toBe('exam');
    expect(optExam.textContent).toContain('Контрольная');
    expect(optExam.className).toContain('border-amber-400');

    const astroExam = screen.getByTestId('lesson-astro-exam');
    expect(astroExam.getAttribute('data-kind')).toBe('exam');
    expect(astroExam.textContent).toContain('Контрольная');
    expect(astroExam.className).toContain('border-amber-400');

    // final-cert is enabled and highlighted as final_exam
    const finalExam = screen.getByTestId('lesson-final-cert') as HTMLButtonElement;
    expect(finalExam.getAttribute('data-kind')).toBe('final_exam');
    expect(finalExam.textContent).toContain('Итоговый зачёт');
    expect(finalExam.className).toContain('border-fuchsia-400');
    expect(finalExam.disabled).toBe(false);

    // Every catalog lesson is now available — verify accordion toggle still works
    const astroToggle = screen.getByRole('button', { name: /Раздел 5\. Астрономия/ });
    expect(astroToggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(astroToggle);
    expect(astroToggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('lesson-astro-05')).toBeNull();
    fireEvent.click(astroToggle);
    expect(screen.getByTestId('lesson-astro-05')).not.toBeNull();
  });
});
