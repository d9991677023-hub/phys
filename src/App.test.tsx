import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import indexJson from '../public/lessons/index.json';
import newtonsJson from '../public/lessons/newtons-second-law.json';
import { App } from './App';

describe('App lesson catalog and player navigation', () => {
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
    expect(screen.getByRole('button', { name: /Равномерное прямолинейное движение/i })).not.toBeNull();

    fireEvent.click(lessonButton);
    expect(await screen.findByText('Что разгоняет тела?')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '← Уроки' }));
    expect(
      await screen.findByRole('button', { name: /Второй закон Ньютона/i }),
    ).not.toBeNull();
  });
});
