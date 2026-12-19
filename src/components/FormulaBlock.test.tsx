import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormulaBlock } from './FormulaBlock';
import type { SymbolDef } from '../schema/lessonSchema';

const SYMBOLS: Record<string, SymbolDef> = {
  F: {
    name: 'Равнодействующая сила',
    unit: 'Н (ньютон)',
    color: '#38bdf8',
    hint: 'Сумма всех сил, действующих на тело.',
    latex: 'F',
  },
  m: {
    name: 'Масса тела',
    unit: 'кг (килограмм)',
    color: '#fbbf24',
    hint: 'Мера инертности тела.',
    latex: 'm',
  },
};

describe('FormulaBlock', () => {
  it('renders KaTeX symbols with colors and opens/closes Bottom Sheet on tap', () => {
    const { container } = render(
      <FormulaBlock
        latex={'\\htmlClass{sym-F}{F} = \\htmlClass{sym-m}{m} \\cdot a'}
        symbols={SYMBOLS}
        caption="Второй закон Ньютона"
      />,
    );

    const forceEl = container.querySelector<HTMLElement>('.sym-F');
    expect(forceEl).not.toBeNull();
    expect(forceEl?.style.color).toBe('rgb(56, 189, 248)');
    expect(forceEl?.classList.contains('formula-symbol-interactive')).toBe(true);

    fireEvent.click(forceEl!);

    const dialog = screen.getByRole('dialog');
    expect(dialog).not.toBeNull();
    expect(screen.getByText('Равнодействующая сила')).not.toBeNull();
    expect(screen.getByText('Н (ньютон)')).not.toBeNull();
    expect(
      screen.getByText('Сумма всех сил, действующих на тело.'),
    ).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Закрыть подсказку' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(forceEl!);
    expect(screen.getByRole('dialog')).not.toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
