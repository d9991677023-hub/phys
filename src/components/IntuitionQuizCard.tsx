import type { IntuitionQuizCardData, SymbolDef } from '../schema/lessonSchema';
import { FormulaBlock } from './FormulaBlock';

interface IntuitionQuizCardProps {
  card: IntuitionQuizCardData;
  symbols: Record<string, SymbolDef>;
  selectedOptionId: string | null;
  onSelectOption: (optionId: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function IntuitionQuizCard({
  card,
  symbols,
  selectedOptionId,
  onSelectOption,
}: IntuitionQuizCardProps) {
  const selectedOption = selectedOptionId
    ? card.options.find((option) => option.id === selectedOptionId) ?? null
    : null;
  const isSelectedCorrect =
    selectedOption !== null && selectedOption.id === card.correctOptionId;

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-slate-800 bg-slate-900/75 p-5 shadow-lg">
      <div className="flex items-center gap-2">
        <span className="rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-violet-300 uppercase">
          Проверка интуиции
        </span>
      </div>

      <h2 className="text-xl font-semibold leading-snug text-white">
        {card.title}
      </h2>

      <p className="text-sm leading-relaxed text-slate-200">{card.question}</p>

      {card.formula ? (
        <FormulaBlock latex={card.formula} symbols={symbols} />
      ) : null}

      <div className="flex flex-col gap-2.5" role="group" aria-label="Варианты ответа">
        {card.options.map((option, index) => {
          const isSelected = option.id === selectedOptionId;
          const isCorrect = option.id === card.correctOptionId;
          const status = !isSelected
            ? 'idle'
            : isCorrect
              ? 'correct'
              : 'incorrect';

          const statusClasses =
            status === 'correct'
              ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-50'
              : status === 'incorrect'
                ? 'border-rose-400/70 bg-rose-500/15 text-rose-50'
                : 'border-slate-700/90 bg-slate-950/60 text-slate-100 hover:border-slate-500 hover:bg-slate-800/70';

          const badgeClasses =
            status === 'correct'
              ? 'border-emerald-400 bg-emerald-500 text-slate-950'
              : status === 'incorrect'
                ? 'border-rose-400 bg-rose-500 text-white'
                : 'border-slate-600 bg-slate-800 text-slate-300';

          return (
            <button
              key={option.id}
              type="button"
              data-status={status}
              aria-pressed={isSelected}
              onClick={() => onSelectOption(option.id)}
              className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm font-medium transition active:scale-[0.99] ${statusClasses}`}
            >
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${badgeClasses}`}
              >
                {status === 'correct' ? (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                ) : status === 'incorrect' ? (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                ) : (
                  OPTION_LETTERS[index] ?? index + 1
                )}
              </span>
              <span className="flex-1 leading-snug">{option.label}</span>
            </button>
          );
        })}
      </div>

      {selectedOption ? (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border p-4 text-sm leading-relaxed ${
            isSelectedCorrect
              ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
              : 'border-rose-400/40 bg-rose-500/10 text-rose-100'
          }`}
        >
          <p
            className={`text-xs font-semibold tracking-wide uppercase ${
              isSelectedCorrect ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {isSelectedCorrect ? 'Верно!' : 'Не совсем так'}
          </p>
          <p className="mt-1">{selectedOption.feedback}</p>
        </div>
      ) : (
        <p className="text-center text-xs text-slate-400">
          Выбери вариант ответа, чтобы продолжить урок
        </p>
      )}
    </article>
  );
}
