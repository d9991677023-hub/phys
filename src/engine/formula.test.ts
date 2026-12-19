import { describe, expect, it } from 'vitest';
import {
  decorateSymbolElements,
  extractSymbolKeyFromElement,
  isTrustedKatexCommand,
  renderFormulaHtml,
} from './formula';
import type { SymbolDef } from '../schema/lessonSchema';

const SYMBOLS: Record<string, SymbolDef> = {
  F: {
    name: 'Равнодействующая сила',
    unit: 'Н',
    color: '#38bdf8',
    hint: 'Сумма всех сил.',
  },
  m: {
    name: 'Масса',
    unit: 'кг',
    color: '#fbbf24',
    hint: 'Мера инертности.',
  },
};

describe('formula engine', () => {
  it('allows only \\htmlClass in trust callback', () => {
    expect(
      isTrustedKatexCommand({
        command: '\\htmlClass',
        class: 'sym-F',
      }),
    ).toBe(true);

    expect(
      isTrustedKatexCommand({
        command: '\\href',
        url: 'https://example.com',
        protocol: 'https',
      }),
    ).toBe(false);

    expect(
      isTrustedKatexCommand({
        command: '\\url',
        url: 'javascript:alert(1)',
        protocol: 'javascript',
      }),
    ).toBe(false);

    expect(
      isTrustedKatexCommand({
        command: '\\htmlStyle',
        style: 'color:red',
      }),
    ).toBe(false);
  });

  it('renders .sym-F class and blocks unsafe \\href', () => {
    const safeHtml = renderFormulaHtml(
      '\\htmlClass{sym-F}{F} = \\htmlClass{sym-m}{m} \\cdot a',
    );
    expect(safeHtml).toContain('sym-F');
    expect(safeHtml).toContain('sym-m');

    const unsafeHtml = renderFormulaHtml(
      '\\href{javascript:alert(1)}{click}',
    );
    expect(unsafeHtml).not.toContain('<a ');
  });

  it('decorates symbol elements and extracts symbol keys from nested nodes', () => {
    const container = document.createElement('div');
    container.innerHTML = renderFormulaHtml(
      '\\htmlClass{sym-F}{F} = \\htmlClass{sym-m}{m} \\cdot a',
    );

    const matched = decorateSymbolElements(container, SYMBOLS);
    expect(matched).toEqual(['F', 'm']);

    const forceEl = container.querySelector<HTMLElement>('.sym-F');
    expect(forceEl).not.toBeNull();
    expect(forceEl?.getAttribute('role')).toBe('button');
    expect(forceEl?.getAttribute('data-symbol-key')).toBe('F');
    expect(forceEl?.classList.contains('formula-symbol-interactive')).toBe(true);

    const nestedNode = forceEl?.querySelector('.mord') ?? forceEl;
    expect(extractSymbolKeyFromElement(nestedNode, container, SYMBOLS)).toBe('F');
    expect(extractSymbolKeyFromElement(container, container, SYMBOLS)).toBeNull();
  });
});
