import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { renderFormulaHtml } from '../../engine/formula';
import {
  checkTaskAnswer,
  generateTaskInstance,
  type GeneratedTaskInstance,
} from '../../engine/taskGenerator';
import type { ParametricTaskCardData, SymbolDef } from '../../schema/lessonSchema';
import { getSimScene } from '../../sims/registry';

export interface TaskCardProps {
  card: ParametricTaskCardData;
  symbols: Record<string, SymbolDef>;
  isCompleted: boolean;
  onComplete: (result: { hadMistake: boolean }) => void;
}

function StepLatex({ latex }: { latex: string }) {
  const html = useMemo(
    () => renderFormulaHtml(latex, { displayMode: false }),
    [latex],
  );
  return (
    <div
      className="mt-1.5 overflow-x-auto text-sm text-sky-900 dark:text-sky-100"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function TaskCard({
  card,
  symbols,
  isCompleted,
  onComplete,
}: TaskCardProps) {
  const [instance, setInstance] = useState<GeneratedTaskInstance>(() =>
    generateTaskInstance(card),
  );
  const [inputValue, setInputValue] = useState('');
  const [feedback, setFeedback] = useState<{
    status: 'invalid' | 'correct' | 'incorrect';
    message: string;
  } | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [submittedGuess, setSubmittedGuess] = useState<number | null>(null);
  const [launchCount, setLaunchCount] = useState(0);

  useEffect(() => {
    setInstance(generateTaskInstance(card));
    setInputValue('');
    setFeedback(null);
    setFailedAttempts(0);
    setShowSolution(false);
    setSubmittedGuess(null);
    setLaunchCount(0);
  }, [card.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const FeedbackScene = card.simFeedback
    ? getSimScene(card.simFeedback.sceneId)
    : null;

  const handleCheck = (event?: FormEvent) => {
    event?.preventDefault();
    const result = checkTaskAnswer(inputValue, instance, card);

    if (result.status === 'invalid') {
      setFeedback({ status: 'invalid', message: result.message });
      return;
    }

    if (card.simFeedback && FeedbackScene) {
      setSubmittedGuess(result.parsedValue);
      setLaunchCount((count) => count + 1);
    }

    if (result.status === 'correct') {
      setFeedback({
        status: 'correct',
        message: `Верно! Точный ответ: ${instance.formattedExpectedAnswer}${card.unit ? ` ${card.unit}` : ''}.`,
      });
      if (!isCompleted) {
        onComplete({ hadMistake: failedAttempts > 0 });
      }
      return;
    }

    const nextFailures = failedAttempts + 1;
    setFailedAttempts(nextFailures);
    setFeedback({
      status: 'incorrect',
      message: `Не совсем точно (разница ${Math.abs(result.delta).toFixed(1).replace('.', ',')}${card.unit ? ` ${card.unit}` : ''}). Попробуй ещё раз${nextFailures >= 2 ? ' или изучи разбор ниже.' : '.'}`,
    });

    if (nextFailures >= 2) {
      setShowSolution(true);
    }
  };

  const handleRegenerate = () => {
    const next = generateTaskInstance(card, { previousParams: instance.params });
    setInstance(next);
    setInputValue('');
    setFeedback(null);
    setFailedAttempts(0);
    setShowSolution(false);
    setSubmittedGuess(null);
    setLaunchCount(0);
  };

  const noopParamsChange = useCallback(() => {}, []);

  const simFeedbackParams = useMemo(() => {
    if (!card.simFeedback || submittedGuess === null) {
      return null;
    }
    return {
      ...instance.scope,
      ...(card.simFeedback.extraParams ?? {}),
      [card.simFeedback.guessParam]: submittedGuess,
    };
  }, [card.simFeedback, instance.scope, submittedGuess]);

  const inputId = `task-answer-${card.id}`;

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/75 dark:shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full border border-emerald-500/35 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-emerald-700 uppercase dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          Расчётная задача
        </span>

        <button
          type="button"
          onClick={handleRegenerate}
          className="rounded-xl border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-200 active:scale-95 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Другие числа
        </button>
      </div>

      <div>
        <h2 className="text-xl font-semibold leading-snug text-slate-900 dark:text-white">
          {card.title}
        </h2>
        <p
          data-testid="task-prompt"
          className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200"
        >
          {instance.promptText}
        </p>
      </div>

      <form onSubmit={handleCheck} className="flex flex-col gap-3">
        <label htmlFor={inputId} className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Твой ответ
        </label>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              id={inputId}
              type="text"
              inputMode="decimal"
              value={inputValue}
              onChange={(event) => {
                setInputValue(event.target.value);
                if (feedback?.status === 'invalid') {
                  setFeedback(null);
                }
              }}
              placeholder="Введи число"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 pr-12 text-base font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-sky-400"
            />
            {card.unit ? (
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {card.unit}
              </span>
            ) : null}
          </div>

          <button
            type="submit"
            className="shrink-0 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 active:scale-[0.98]"
          >
            Проверить
          </button>
        </div>
      </form>

      {feedback ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="task-feedback"
          data-status={feedback.status}
          className={`rounded-2xl border p-3.5 text-sm leading-relaxed ${
            feedback.status === 'correct'
              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-100'
              : feedback.status === 'incorrect'
                ? 'border-rose-500/40 bg-rose-50 text-rose-950 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-100'
                : 'border-amber-500/40 bg-amber-50 text-amber-950 dark:border-amber-400/40 dark:bg-amber-500/10 dark:text-amber-100'
          }`}
        >
          <p
            className={`text-xs font-semibold tracking-wide uppercase ${
              feedback.status === 'correct'
                ? 'text-emerald-700 dark:text-emerald-300'
                : feedback.status === 'incorrect'
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            {feedback.status === 'correct'
              ? 'Отлично!'
              : feedback.status === 'incorrect'
                ? 'Неточно'
                : 'Проверь ввод'}
          </p>
          <p className="mt-1">{feedback.message}</p>
        </div>
      ) : null}

      {card.simFeedback && FeedbackScene && simFeedbackParams ? (
        <section
          data-testid="task-sim-feedback"
          className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-sky-700 uppercase dark:text-sky-300">
            Визуальная проверка
          </p>
          <FeedbackScene
            params={simFeedbackParams}
            symbols={symbols}
            mode={card.simFeedback.mode}
            onParamsChange={noopParamsChange}
            autoLaunch={true}
            launchTrigger={launchCount}
            hideGuessInput={true}
            comparisonTolerance={instance.tolerance}
          />
        </section>
      ) : null}

      {instance.solutionSteps.length > 0 ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setShowSolution((prev) => !prev)}
            className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {showSolution ? 'Скрыть разбор' : 'Показать разбор'}
          </button>

          {showSolution ? (
            <ol
              data-testid="task-solution"
              className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950/75 dark:text-slate-200"
            >
              {instance.solutionSteps.map((step, index) => (
                <li key={index} className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[10px] font-bold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p>{step.text}</p>
                    {step.latex ? <StepLatex latex={step.latex} /> : null}
                  </div>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
