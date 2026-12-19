import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IntuitionQuizCard } from './IntuitionQuizCard';
import type { IntuitionQuizCardData, SymbolDef } from '../schema/lessonSchema';

const QUIZ_CARD: IntuitionQuizCardData = {
  id: 'quiz-1',
  type: 'intuition_quiz',
  title: 'Двойная сила',
  question: 'Силу увеличили вдвое. Что будет с ускорением?',
  options: [
    {
      id: 'same',
      label: 'Не изменится',
      feedback: 'Нет, при большей силе ускорение вырастет.',
    },
    {
      id: 'double',
      label: 'Увеличится в 2 раза',
      feedback: 'Точно! Ускорение прямо пропорционально силе.',
    },
  ],
  correctOptionId: 'double',
};

const SYMBOLS: Record<string, SymbolDef> = {};

function ControlledQuiz() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <IntuitionQuizCard
      card={QUIZ_CARD}
      symbols={SYMBOLS}
      selectedOptionId={selected}
      onSelectOption={setSelected}
    />
  );
}

describe('IntuitionQuizCard', () => {
  it('highlights incorrect and correct answers with personalized feedback', () => {
    render(<ControlledQuiz />);

    const wrongBtn = screen.getByRole('button', { name: /Не изменится/i });
    const rightBtn = screen.getByRole('button', {
      name: /Увеличится в 2 раза/i,
    });

    expect(wrongBtn.getAttribute('data-status')).toBe('idle');
    expect(rightBtn.getAttribute('data-status')).toBe('idle');

    fireEvent.click(wrongBtn);
    expect(wrongBtn.getAttribute('data-status')).toBe('incorrect');
    expect(
      screen.getByText('Нет, при большей силе ускорение вырастет.'),
    ).not.toBeNull();

    fireEvent.click(rightBtn);
    expect(wrongBtn.getAttribute('data-status')).toBe('idle');
    expect(rightBtn.getAttribute('data-status')).toBe('correct');
    expect(
      screen.getByText('Точно! Ускорение прямо пропорционально силе.'),
    ).not.toBeNull();
  });
});
