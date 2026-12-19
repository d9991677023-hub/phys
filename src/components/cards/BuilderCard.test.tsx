import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FormulaBuilderCardData, SymbolDef } from '../../schema/lessonSchema';
import {
  BuilderCard,
  pickRandomBuilderVariant,
  shuffleTokens,
  validateTokenSequence,
} from './BuilderCard';

const CARD: FormulaBuilderCardData = {
  id: 'builder-test',
  type: 'formula_builder',
  title: 'Собери формулу скорости',
  prompt: 'Вырази скорость через путь и время.',
  targetLeftLatex: 'v =',
  tokens: [
    { id: 's', latex: 's', symbolKey: 's' },
    { id: 'div', latex: '\\div' },
    { id: 't', latex: 't', symbolKey: 't' },
    { id: 'mul', latex: '\\cdot' },
  ],
  validTokenSequences: [
    ['s', 'div', 't'],
    ['t', 'div', 's'], // contrived alt sequence only for unit test below
  ],
  hint: 'Раздели путь s на время t.',
  successMessage: 'Формула собрана верно!',
};

const SYMBOLS: Record<string, SymbolDef> = {
  s: { name: 'Путь', unit: 'м', color: '#38bdf8', hint: 's' },
  t: { name: 'Время', unit: 'с', color: '#fbbf24', hint: 't' },
};

describe('validateTokenSequence', () => {
  it('accepts valid primary and alternative sequences and rejects invalid ones', () => {
    expect(validateTokenSequence(['s', 'div', 't'], [['s', 'div', 't']])).toBe(true);
    expect(
      validateTokenSequence(
        ['b', 'mul', 'a'],
        [
          ['a', 'mul', 'b'],
          ['b', 'mul', 'a'],
        ],
      ),
    ).toBe(true);
    expect(validateTokenSequence(['t', 'div', 's'], [['s', 'div', 't']])).toBe(false);
    expect(validateTokenSequence(['s', 'div'], [['s', 'div', 't']])).toBe(false);
    expect(validateTokenSequence([], [['s', 'div', 't']])).toBe(false);
  });
});

describe('BuilderCard', () => {
  it('moves tokens between tray and assembly, shakes on error with hint, and completes on valid sequence', () => {
    const onComplete = vi.fn();
    render(
      <BuilderCard
        card={{ ...CARD, validTokenSequences: [['s', 'div', 't']] }}
        symbols={SYMBOLS}
        isCompleted={false}
        onComplete={onComplete}
      />,
    );

    const addToken = (id: string) => {
      const btn = screen
        .getByTestId('builder-tray')
        .querySelector(`[data-token-id="${id}"]`) as HTMLButtonElement;
      expect(btn).not.toBeNull();
      fireEvent.click(btn);
    };

    // Assemble wrong sequence: s * t
    addToken('s');
    addToken('mul');
    addToken('t');

    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));

    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByTestId('builder-assembly').getAttribute('data-shaking')).toBe(
      'true',
    );

    // Show hint
    fireEvent.click(screen.getByRole('button', { name: 'Показать подсказку' }));
    expect(screen.getByTestId('builder-hint').textContent).toContain(CARD.hint);

    // Remove mul and t from assembly, add div and t
    const assemblyButtons = Array.from(
      screen.getByTestId('builder-assembly').querySelectorAll('button'),
    );
    expect(assemblyButtons).toHaveLength(3);
    fireEvent.click(assemblyButtons[2]!); // remove t
    fireEvent.click(assemblyButtons[1]!); // remove mul

    addToken('div');
    addToken('t');

    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith({ hadMistake: true });
    expect(screen.getByTestId('builder-success').textContent).toContain(
      'Формула собрана верно!',
    );
  });

  it('picks random alternative variable variants and shuffles tokens', () => {
    const multiCard: FormulaBuilderCardData = {
      ...CARD,
      variants: [
        {
          id: 'find-v',
          prompt: 'Вырази v',
          targetLeftLatex: 'v =',
          tokens: CARD.tokens,
          validTokenSequences: [['s', 'div', 't']],
          hint: 's/t',
        },
        {
          id: 'find-t',
          prompt: 'Вырази t',
          targetLeftLatex: 't =',
          tokens: [
            { id: 's', latex: 's', symbolKey: 's' },
            { id: 'div', latex: '\\div' },
            { id: 'v', latex: 'v' },
          ],
          validTokenSequences: [['s', 'div', 'v']],
          hint: 's/v',
        },
      ],
    };

    const first = pickRandomBuilderVariant(multiCard, { rng: () => 0 });
    const second = pickRandomBuilderVariant(multiCard, {
      rng: () => 0,
      previousVariantId: first.id,
    });
    expect(second.id).not.toBe(first.id);

    const shuffled = shuffleTokens(CARD.tokens, () => 0.1);
    expect(shuffled).toHaveLength(CARD.tokens.length);

    render(
      <BuilderCard
        card={multiCard}
        symbols={SYMBOLS}
        isCompleted={false}
        onComplete={vi.fn()}
      />,
    );

    const initialVariantId = screen
      .getByTestId('builder-assembly')
      .getAttribute('data-variant-id');
    fireEvent.click(screen.getByRole('button', { name: 'Другая переменная' }));
    const nextVariantId = screen
      .getByTestId('builder-assembly')
      .getAttribute('data-variant-id');
    expect(nextVariantId).not.toBe(initialVariantId);
  });
});
