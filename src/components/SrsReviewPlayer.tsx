import { useEffect, useState } from 'react';
import { fetchLessonById } from '../engine/lessonLoader';
import {
  makeSrsKey,
  recordCardReview,
  type ProgressData,
  type SrsCardEntry,
  type SrsCardType,
} from '../engine/progressStore';
import type {
  FormulaBuilderCardData,
  IntuitionQuizCardData,
  ParametricTaskCardData,
  SymbolDef,
} from '../schema/lessonSchema';
import { BuilderCard } from './cards/BuilderCard';
import { TaskCard } from './cards/TaskCard';
import { IntuitionQuizCard } from './IntuitionQuizCard';
import { ThemeToggleButton } from './ThemeToggleButton';

type ReviewableCard =
  | IntuitionQuizCardData
  | FormulaBuilderCardData
  | ParametricTaskCardData;

interface LoadedReviewItem {
  entry: SrsCardEntry;
  lessonTitle: string;
  card: ReviewableCard;
  symbols: Record<string, SymbolDef>;
}

interface SrsReviewPlayerProps {
  dueEntries: SrsCardEntry[];
  onExit: () => void;
  onProgressChange: (progress: ProgressData) => void;
}

export function SrsReviewPlayer({
  dueEntries,
  onExit,
  onProgressChange,
}: SrsReviewPlayerProps) {
  const [items, setItems] = useState<LoadedReviewItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [recorded, setRecorded] = useState<
    Record<string, { completed: boolean; isCorrect: boolean }>
  >({});

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setErrorMessage('');

    const uniqueLessonIds = Array.from(
      new Set(dueEntries.map((entry) => entry.lessonId)),
    );

    Promise.all(
      uniqueLessonIds.map((id) => fetchLessonById(id, controller.signal)),
    )
      .then((lessons) => {
        if (controller.signal.aborted) {
          return;
        }
        const lessonMap = new Map(lessons.map((lesson) => [lesson.id, lesson]));
        const loaded: LoadedReviewItem[] = [];

        for (const entry of dueEntries) {
          const lesson = lessonMap.get(entry.lessonId);
          if (!lesson) {
            continue;
          }
          const card = lesson.cards.find((c) => c.id === entry.cardId);
          if (
            card &&
            (card.type === 'intuition_quiz' ||
              card.type === 'formula_builder' ||
              card.type === 'parametric_task')
          ) {
            loaded.push({
              entry,
              lessonTitle: lesson.title,
              card,
              symbols: lesson.symbols,
            });
          }
        }

        setItems(loaded);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Не удалось загрузить карточки для повторения',
        );
        setStatus('error');
      });

    return () => controller.abort();
  }, [dueEntries]);

  const persistReview = (
    item: LoadedReviewItem,
    cardType: SrsCardType,
    isCorrect: boolean,
  ) => {
    const key = makeSrsKey(item.entry.lessonId, item.entry.cardId);
    if (recorded[key]) {
      return;
    }
    setRecorded((prev) => ({
      ...prev,
      [key]: { completed: true, isCorrect },
    }));
    void recordCardReview({
      cardId: item.entry.cardId,
      lessonId: item.entry.lessonId,
      cardType,
      isCorrect,
    }).then(onProgressChange);
  };

  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="safe-top safe-x flex items-center gap-3 border-b border-slate-200 bg-slate-50/95 pb-3 dark:border-slate-800/80 dark:bg-[#0F172A]/95">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            ← Уроки
          </button>
          <span className="flex-1 text-sm text-slate-500 dark:text-slate-400">Подготовка разминки…</span>
          <ThemeToggleButton />
        </header>
        <main className="safe-x flex flex-1 items-center justify-center">
          <div className="h-36 w-full animate-pulse rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60" />
        </main>
      </div>
    );
  }

  if (status === 'error' || items.length === 0) {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="safe-top safe-x flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/95 pb-3 dark:border-slate-800/80 dark:bg-[#0F172A]/95">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            ← Уроки
          </button>
          <ThemeToggleButton />
        </header>
        <main className="safe-x flex flex-1 flex-col justify-center py-8">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {status === 'error'
                ? 'Не удалось загрузить разминку'
                : 'Очередь повторения пуста'}
            </h2>
            {errorMessage ? (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{errorMessage}</p>
            ) : null}
            <button
              type="button"
              onClick={onExit}
              className="mt-5 w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950"
            >
              Вернуться к темам
            </button>
          </div>
        </main>
      </div>
    );
  }

  const total = items.length;
  const currentItem = items[currentIndex]!;
  const currentKey = makeSrsKey(currentItem.entry.lessonId, currentItem.entry.cardId);
  const isLast = currentIndex === total - 1;
  const isCurrentDone = Boolean(recorded[currentKey]?.completed);
  const firstTryCount = Object.values(recorded).filter((r) => r.isCorrect).length;
  const accuracy = total > 0 ? Math.round((firstTryCount / total) * 100) : 100;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top safe-x sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 pb-3 backdrop-blur dark:border-slate-800/80 dark:bg-[#0F172A]/95">
        <div
          role="progressbar"
          aria-label="Прогресс разминки"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={isFinished ? total : currentIndex + 1}
          className="mb-3 flex gap-1.5"
        >
          {items.map((item, idx) => (
            <div
              key={makeSrsKey(item.entry.lessonId, item.entry.cardId)}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
            >
              <div
                className={`h-full rounded-full bg-amber-400 transition-all duration-300 ${
                  isFinished || idx <= currentIndex ? 'w-full' : 'w-0'
                }`}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            ← Выйти
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-xs font-semibold text-amber-700 dark:text-amber-300">
              Разминка SRS
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {currentItem.lessonTitle}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {isFinished ? total : currentIndex + 1} / {total}
            </span>
            <ThemeToggleButton />
          </div>
        </div>
      </header>

      <main className="safe-x flex flex-1 flex-col py-5">
        {isFinished ? (
          <section className="my-auto flex flex-col gap-5 rounded-3xl border border-emerald-500/40 bg-white p-6 text-center shadow-lg dark:border-emerald-400/30 dark:bg-slate-900/80">
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
              Разминка завершена!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Повторено карточек: {total}. Точность с 1-й попытки: {accuracy}%.
            </p>
            <button
              type="button"
              onClick={onExit}
              className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              Вернуться к темам
            </button>
          </section>
        ) : currentItem.card.type === 'intuition_quiz' ? (
          <IntuitionQuizCard
            card={currentItem.card}
            symbols={currentItem.symbols}
            selectedOptionId={quizAnswers[currentKey] ?? null}
            onSelectOption={(optionId) => {
              setQuizAnswers((prev) => ({
                ...prev,
                [currentKey]: optionId,
              }));
              persistReview(
                currentItem,
                'intuition_quiz',
                optionId === (currentItem.card as IntuitionQuizCardData).correctOptionId,
              );
            }}
          />
        ) : currentItem.card.type === 'formula_builder' ? (
          <BuilderCard
            card={currentItem.card}
            symbols={currentItem.symbols}
            isCompleted={isCurrentDone}
            onComplete={({ hadMistake }) =>
              persistReview(currentItem, 'formula_builder', !hadMistake)
            }
          />
        ) : (
          <TaskCard
            card={currentItem.card}
            symbols={currentItem.symbols}
            isCompleted={isCurrentDone}
            onComplete={({ hadMistake }) =>
              persistReview(currentItem, 'parametric_task', !hadMistake)
            }
          />
        )}
      </main>

      {!isFinished ? (
        <footer className="safe-bottom safe-x sticky bottom-0 z-10 border-t border-slate-200 bg-slate-50/95 pt-3 backdrop-blur dark:border-slate-800/80 dark:bg-[#0F172A]/95">
          <button
            type="button"
            disabled={!isCurrentDone}
            onClick={() => {
              if (isLast) {
                setIsFinished(true);
              } else {
                setCurrentIndex((i) => Math.min(i + 1, total - 1));
              }
            }}
            className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
          >
            {isLast ? 'Завершить разминку' : 'Далее'}
          </button>
        </footer>
      ) : null}
    </div>
  );
}
