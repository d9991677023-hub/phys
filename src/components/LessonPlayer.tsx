import { useCallback, useEffect, useState } from 'react';
import { fetchLessonById } from '../engine/lessonLoader';
import type { Lesson, LessonCard } from '../schema/lessonSchema';
import { getSimScene } from '../sims/registry';
import { SimCard } from './cards/SimCard';
import { ConceptCard } from './ConceptCard';
import { IntuitionQuizCard } from './IntuitionQuizCard';

interface LessonPlayerProps {
  lessonId: string;
  onExit: () => void;
}

const UNSUPPORTED_CARD_LABELS: Record<'interactive_sim' | 'parametric_task', string> = {
  interactive_sim: 'Интерактивная симуляция',
  parametric_task: 'Параметрическая задача',
};

function isCardActionComplete(
  card: LessonCard,
  quizAnswers: Record<string, string>,
  skippedCards: Record<string, boolean>,
  completedSims: Record<string, boolean>,
): boolean {
  if (card.type === 'concept') {
    return true;
  }

  if (card.type === 'intuition_quiz') {
    return Boolean(quizAnswers[card.id]);
  }

  if (card.type === 'interactive_sim' && getSimScene(card.sceneId)) {
    return Boolean(completedSims[card.id]);
  }

  return Boolean(skippedCards[card.id]);
}

export function LessonPlayer({ lessonId, onExit }: LessonPlayerProps) {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [reloadToken, setReloadToken] = useState(0);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [skippedCards, setSkippedCards] = useState<Record<string, boolean>>({});
  const [completedSims, setCompletedSims] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setErrorMessage('');
    setLesson(null);
    setCurrentIndex(0);
    setIsFinished(false);
    setQuizAnswers({});
    setSkippedCards({});
    setCompletedSims({});

    fetchLessonById(lessonId, controller.signal)
      .then((loaded) => {
        if (controller.signal.aborted) {
          return;
        }
        setLesson(loaded);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Произошла ошибка при загрузке урока';
        setErrorMessage(message);
        setStatus('error');
      });

    return () => controller.abort();
  }, [lessonId, reloadToken]);

  const handleRestart = useCallback(() => {
    setCurrentIndex(0);
    setIsFinished(false);
    setQuizAnswers({});
    setSkippedCards({});
    setCompletedSims({});
  }, []);

  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="safe-top safe-x flex items-center gap-3 border-b border-slate-800/80 bg-[#0F172A]/95 pb-3">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            ← Уроки
          </button>
          <span className="text-sm text-slate-400">Загрузка урока…</span>
        </header>

        <main className="safe-x flex flex-1 flex-col justify-center gap-4 py-8">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6">
            <div className="h-4 w-24 animate-pulse rounded-full bg-slate-800" />
            <div className="mt-4 h-7 w-3/4 animate-pulse rounded-xl bg-slate-800" />
            <div className="mt-4 h-32 w-full animate-pulse rounded-2xl bg-slate-800/70" />
            <div className="mt-4 h-16 w-full animate-pulse rounded-2xl bg-slate-800/70" />
          </div>
        </main>
      </div>
    );
  }

  if (status === 'error' || !lesson) {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="safe-top safe-x flex items-center gap-3 border-b border-slate-800/80 bg-[#0F172A]/95 pb-3">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            ← Уроки
          </button>
        </header>

        <main className="safe-x flex flex-1 flex-col justify-center py-8">
          <div className="rounded-3xl border border-rose-500/30 bg-slate-900/80 p-6 text-center">
            <h2 className="text-lg font-semibold text-white">
              Не удалось открыть урок
            </h2>
            <p className="mt-2 text-sm text-slate-300">{errorMessage}</p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setReloadToken((token) => token + 1)}
                className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
              >
                Повторить
              </button>
              <button
                type="button"
                onClick={onExit}
                className="w-full rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
              >
                К списку уроков
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const totalCards = lesson.cards.length;
  const currentCard = lesson.cards[currentIndex]!;
  const isLastCard = currentIndex === totalCards - 1;
  const isCurrentCardReady = isCardActionComplete(
    currentCard,
    quizAnswers,
    skippedCards,
    completedSims,
  );

  const goToNext = () => {
    if (isLastCard) {
      setIsFinished(true);
    } else {
      setCurrentIndex((index) => Math.min(index + 1, totalCards - 1));
    }
  };

  const handleBack = () => {
    if (isFinished) {
      setIsFinished(false);
      return;
    }
    setCurrentIndex((index) => Math.max(index - 1, 0));
  };

  const handleSkipUnsupported = (cardId: string) => {
    setSkippedCards((prev) => ({ ...prev, [cardId]: true }));
    goToNext();
  };

  const completedStepCount = isFinished ? totalCards : currentIndex + 1;
  const quizCards = lesson.cards.filter((card) => card.type === 'intuition_quiz');
  const answeredQuizCount = quizCards.filter((card) =>
    Boolean(quizAnswers[card.id]),
  ).length;
  const skippedCount = Object.values(skippedCards).filter(Boolean).length;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top safe-x sticky top-0 z-10 border-b border-slate-800/80 bg-[#0F172A]/95 pb-3 backdrop-blur">
        <div
          data-testid="stories-progress"
          role="progressbar"
          aria-label="Прогресс урока"
          aria-valuemin={1}
          aria-valuemax={totalCards}
          aria-valuenow={completedStepCount}
          className="mb-3 flex gap-1.5"
        >
          {lesson.cards.map((card, index) => {
            const isFilled = isFinished || index <= currentIndex;
            return (
              <div
                key={card.id}
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isFilled ? 'w-full bg-sky-400' : 'w-0 bg-sky-400'
                  }`}
                />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="shrink-0 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 active:scale-95"
          >
            ← Уроки
          </button>

          <h1 className="truncate text-center text-sm font-semibold text-slate-100">
            {lesson.title}
          </h1>

          <span className="shrink-0 font-mono text-xs text-slate-400">
            {completedStepCount} / {totalCards}
          </span>
        </div>
      </header>

      <main className="safe-x flex flex-1 flex-col py-5">
        {isFinished ? (
          <section className="my-auto flex flex-col gap-5 rounded-3xl border border-emerald-400/30 bg-slate-900/80 p-6 text-center shadow-lg">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
              <svg
                aria-hidden="true"
                className="h-7 w-7"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 13l4 4L19 7" />
              </svg>
            </div>

            <div>
              <h2 className="text-2xl font-semibold text-white">
                Урок пройден!
              </h2>
              <p className="mt-1.5 text-sm text-slate-300">{lesson.title}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
                <p className="text-xs text-slate-400">Карточек пройдено</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {totalCards}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
                <p className="text-xs text-slate-400">Мини-проверок</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {answeredQuizCount} / {quizCards.length}
                </p>
              </div>
            </div>

            {skippedCount > 0 ? (
              <p className="text-xs text-slate-400">
                Пропущено будущих интерактивных модулей: {skippedCount}
              </p>
            ) : null}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onExit}
                className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 active:scale-[0.99]"
              >
                К списку уроков
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="w-full rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-700 active:scale-[0.99]"
              >
                Пройти заново
              </button>
            </div>
          </section>
        ) : currentCard.type === 'concept' ? (
          <ConceptCard card={currentCard} symbols={lesson.symbols} />
        ) : currentCard.type === 'intuition_quiz' ? (
          <IntuitionQuizCard
            card={currentCard}
            symbols={lesson.symbols}
            selectedOptionId={quizAnswers[currentCard.id] ?? null}
            onSelectOption={(optionId) =>
              setQuizAnswers((prev) => ({
                ...prev,
                [currentCard.id]: optionId,
              }))
            }
          />
        ) : currentCard.type === 'interactive_sim' && getSimScene(currentCard.sceneId) ? (
          <SimCard
            card={currentCard}
            symbols={lesson.symbols}
            isCompleted={Boolean(completedSims[currentCard.id])}
            onComplete={() =>
              setCompletedSims((prev) =>
                prev[currentCard.id] ? prev : { ...prev, [currentCard.id]: true },
              )
            }
          />
        ) : (
          <article className="flex flex-col gap-4 rounded-3xl border border-dashed border-slate-700 bg-slate-900/65 p-5 text-center shadow-lg">
            <div className="flex justify-center">
              <span className="rounded-full border border-slate-600 bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-slate-300 uppercase">
                {UNSUPPORTED_CARD_LABELS[currentCard.type]}
              </span>
            </div>

            <h2 className="text-xl font-semibold text-white">
              {currentCard.title}
            </h2>

            <p className="text-sm leading-relaxed text-slate-300">
              {currentCard.type === 'interactive_sim' && currentCard.description
                ? currentCard.description
                : currentCard.type === 'parametric_task' && currentCard.prompt
                  ? currentCard.prompt
                  : 'Этот тип карточки появится в следующем обновлении.'}
            </p>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-xs text-slate-400">
              Интерактивный модуль скоро появится. Можно пропустить шаг и
              продолжить урок.
            </div>

            <button
              type="button"
              onClick={() => handleSkipUnsupported(currentCard.id)}
              className="w-full rounded-xl bg-amber-400 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
            >
              Пропустить
            </button>
          </article>
        )}
      </main>

      {!isFinished ? (
        <footer className="safe-bottom safe-x sticky bottom-0 z-10 border-t border-slate-800/80 bg-[#0F172A]/95 pt-3 backdrop-blur">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleBack}
              disabled={currentIndex === 0}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Назад
            </button>

            <button
              type="button"
              onClick={goToNext}
              disabled={!isCurrentCardReady}
              className="flex-[1.6] rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              {isLastCard ? 'Завершить' : 'Далее'}
            </button>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
