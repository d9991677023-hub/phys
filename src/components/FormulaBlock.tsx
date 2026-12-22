import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  decorateSymbolElements,
  extractSymbolKeyFromElement,
  renderFormulaHtml,
  SYMBOL_CLASS_PREFIX,
} from '../engine/formula';
import type { SymbolDef } from '../schema/lessonSchema';
import { SymbolBottomSheet } from './SymbolBottomSheet';

interface FormulaBlockProps {
  latex: string;
  symbols: Record<string, SymbolDef>;
  displayMode?: boolean;
  caption?: string;
  className?: string;
}

export function FormulaBlock({
  latex,
  symbols,
  displayMode = true,
  caption,
  className = '',
}: FormulaBlockProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeSymbolKey, setActiveSymbolKey] = useState<string | null>(null);
  const [hasInteractiveSymbols, setHasInteractiveSymbols] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    container.innerHTML = renderFormulaHtml(latex, { displayMode });
    const matched = decorateSymbolElements(container, symbols);
    setHasInteractiveSymbols(matched.length > 0);
    setActiveSymbolKey((prev) => (prev && matched.includes(prev) ? prev : null));
  }, [latex, displayMode, symbols]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    for (const el of container.querySelectorAll('.formula-symbol-active')) {
      el.classList.remove('formula-symbol-active');
    }

    if (!activeSymbolKey) {
      return;
    }

    const activeElements = container.querySelectorAll(
      `.${SYMBOL_CLASS_PREFIX}${activeSymbolKey}`,
    );
    for (const el of activeElements) {
      el.classList.add('formula-symbol-active');
    }
  }, [activeSymbolKey, latex, displayMode, symbols]);

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const key = extractSymbolKeyFromElement(
      event.target,
      containerRef.current,
      symbols,
    );
    if (key) {
      setActiveSymbolKey(key);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }

    const key = extractSymbolKeyFromElement(
      event.target,
      containerRef.current,
      symbols,
    );
    if (key) {
      event.preventDefault();
      setActiveSymbolKey(key);
    }
  };

  const activeSymbol =
    activeSymbolKey && Object.prototype.hasOwnProperty.call(symbols, activeSymbolKey)
      ? symbols[activeSymbolKey]
      : null;

  return (
    <>
      <div
        className={`rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center dark:border-slate-800 dark:bg-slate-950/85 ${className}`}
      >
        <div
          ref={containerRef}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          className="overflow-x-auto py-1 text-lg text-slate-900 dark:text-slate-100"
          data-testid="formula-container"
        />

        {caption ? (
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{caption}</p>
        ) : null}

        {hasInteractiveSymbols ? (
          <p className="mt-1 text-[11px] font-medium text-sky-700 dark:text-sky-400/90">
            Нажми на выделенную переменную в формуле
          </p>
        ) : null}
      </div>

      {activeSymbolKey && activeSymbol ? (
        <SymbolBottomSheet
          symbolKey={activeSymbolKey}
          symbol={activeSymbol}
          onClose={() => setActiveSymbolKey(null)}
        />
      ) : null}
    </>
  );
}
