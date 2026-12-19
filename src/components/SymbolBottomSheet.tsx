import { useEffect, useMemo } from 'react';
import { renderFormulaHtml } from '../engine/formula';
import type { SymbolDef } from '../schema/lessonSchema';

interface SymbolBottomSheetProps {
  symbolKey: string;
  symbol: SymbolDef;
  onClose: () => void;
}

export function SymbolBottomSheet({
  symbolKey,
  symbol,
  onClose,
}: SymbolBottomSheetProps) {
  const symbolHtml = useMemo(
    () => renderFormulaHtml(symbol.latex ?? symbolKey, { displayMode: false }),
    [symbol.latex, symbolKey],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 backdrop-blur-[2px]"
      onClick={onClose}
      data-testid="symbol-sheet-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="symbol-sheet-title"
        className="safe-bottom safe-x w-full max-w-md rounded-t-3xl border-t border-slate-700/80 bg-slate-900 pt-3 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-700"
        />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 min-w-12 shrink-0 items-center justify-center rounded-2xl border px-3 text-xl font-semibold"
              style={{
                color: symbol.color,
                borderColor: `color-mix(in srgb, ${symbol.color} 45%, transparent)`,
                backgroundColor: `color-mix(in srgb, ${symbol.color} 14%, transparent)`,
              }}
              dangerouslySetInnerHTML={{ __html: symbolHtml }}
            />
            <div>
              <h3
                id="symbol-sheet-title"
                className="text-base font-semibold text-white"
              >
                {symbol.name}
              </h3>
              <p className="mt-0.5 text-xs font-medium text-slate-400">
                Единицы СИ:{' '}
                <span className="text-slate-200">{symbol.unit}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть подсказку"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white active:scale-95"
          >
            <svg
              aria-hidden="true"
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <p className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 text-sm leading-relaxed text-slate-200">
          {symbol.hint}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-slate-800 py-2.5 text-sm font-medium text-slate-100 transition hover:bg-slate-700 active:scale-[0.99]"
        >
          Понятно
        </button>
      </div>
    </div>
  );
}
