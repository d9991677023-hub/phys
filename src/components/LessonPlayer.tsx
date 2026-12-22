import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildFinalExamLesson,
  FINAL_EXAM_MODULE_LABELS,
  FINAL_EXAM_MODULES,
  type FinalExamModuleId,
} from '../engine/finalExamGenerator';
import { fetchCatalog, fetchLessonById } from '../engine/lessonLoader';
import {
  markLessonCompleted,
  recordCardReview,
  type ProgressData,
  type SrsCardType,
} from '../engine/progressStore';
import type { Catalog } from '../schema/catalogSchema';
import type { Lesson, LessonCard } from '../schema/lessonSchema';
import { getSimScene } from '../sims/registry';
import { BuilderCard } from './cards/BuilderCard';
import { SimCard } from './cards/SimCard';
import { TaskCard } from './cards/TaskCard';
import { ConceptCard } from './ConceptCard';
import { IntuitionQuizCard } from './IntuitionQuizCard';
import { ThemeToggleButton } from './ThemeToggleButton';

interface LessonPlayerProps {
  lessonId: string;
  catalog?: Catalog | null;
  onExit: () => void;
  onProgressChange?: (progress: ProgressData) => void;
}

interface CardOutcome {
  completed: boolean;
  firstTryCorrect: boolean;
}

const UNSUPPORTED_CARD_LABELS: Record<'interactive_sim' | 'parametric_task', string> = {
  interactive_sim: 'Интерактивная симуляция',
  parametric_task: 'Параметрическая задача',
};

function isGradedCard(card: LessonCard): boolean {
  if (card.type === 'intuition_quiz' || card.type === 'formula_builder') {
    return true;
  }
  return card.type === 'parametric_task' && Boolean(card.answerExpr);
}

function isCardActionComplete(
  card: LessonCard,
  quizAnswers: Record<string, string>,
  skippedCards: Record<string, boolean>,
  completedSims: Record<string, boolean>,
  cardOutcomes: Record<string, CardOutcome>,
): boolean {
  if (card.type === 'concept') {
    return true;
  }

  if (card.type === 'intuition_quiz') {
    return Boolean(quizAnswers[card.id]);
  }

  if (card.type === 'interactive_sim' && getSimScene(card.sceneId)) {
    if (!card.goal) {
      return true;
    }
    return Boolean(completedSims[card.id]);
  }

  if (card.type === 'formula_builder') {
    return Boolean(cardOutcomes[card.id]?.completed);
  }

  if (card.type === 'parametric_task' && card.answerExpr) {
    return Boolean(cardOutcomes[card.id]?.completed);
  }

  return Boolean(skippedCards[card.id]);
}

export function LessonPlayer({
  lessonId,
  catalog,
  onExit,
  onProgressChange,
}: LessonPlayerProps) {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [cardModuleMap, setCardModuleMap] = useState<Record<string, FinalExamModuleId>>({});
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [reloadToken, setReloadToken] = useState(0);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [skippedCards, setSkippedCards] = useState<Record<string, boolean>>({});
  const [completedSims, setCompletedSims] = useState<Record<string, boolean>>({});
  const [cardOutcomes, setCardOutcomes] = useState<Record<string, CardOutcome>>({});
  const recordedCompletionRef = useRef(false);

  const isFinalExam =
    lessonId === 'final-cert' ||
    catalog?.lessons.find((entry) => entry.id === lessonId)?.kind === 'final_exam';

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setErrorMessage('');
    setLesson(null);
    setCardModuleMap({});
    setCurrentIndex(0);
    setIsFinished(false);
    setQuizAnswers({});
    setSkippedCards({});
    setCompletedSims({});
    setCardOutcomes({});
    recordedCompletionRef.current = false;

    const loadPromise = isFinalExam
      ? (catalog ? Promise.resolve(catalog) : fetchCatalog(controller.signal)).then(
          (activeCatalog) =>
            buildFinalExamLesson(activeCatalog, (id) =>
              fetchLessonById(id, controller.signal),
            ),
        )
      : fetchLessonById(lessonId, controller.signal).then((loaded) => ({
          lesson: loaded,
          cardModuleMap: {} as Record<string, FinalExamModuleId>,
        }));

    loadPromise
      .then(({ lesson: loaded, cardModuleMap: moduleMap }) => {
        if (controller.signal.aborted) {
          return;
        }
        setLesson(loaded);
        setCardModuleMap(moduleMap);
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
  }, [lessonId, reloadToken, isFinalExam, catalog]);

  const handleRestart = useCallback(() => {
    if (isFinalExam) {
      setReloadToken((token) => token + 1);
      return;
    }
    setCurrentIndex(0);
    setIsFinished(false);
    setQuizAnswers({});
    setSkippedCards({});
    setCompletedSims({});
    setCardOutcomes({});
    recordedCompletionRef.current = false;
  }, [isFinalExam]);

  const persistCardReview = useCallback(
    (cardId: string, targetLessonId: string, cardType: SrsCardType, isCorrect: boolean) => {
      // Dynamic final-cert cards use namespaced IDs and have no static JSON file,
      // so skip SRS queue entries to prevent SrsReviewPlayer from failing to load them.
      if (isFinalExam) {
        return;
      }
      void recordCardReview({
        cardId,
        lessonId: targetLessonId,
        cardType,
        isCorrect,
      }).then((updated) => {
        onProgressChange?.(updated);
      });
    },
    [isFinalExam, onProgressChange],
  );

  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="safe-top safe-x flex items-center gap-3 border-b border-slate-200 bg-slate-50/95 pb-3 dark:border-slate-800/80 dark:bg-[#0F172A]/95">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            ← Уроки
          </button>
          <span className="flex-1 text-sm text-slate-500 dark:text-slate-400">Загрузка урока…</span>
          <ThemeToggleButton />
        </header>

        <main className="safe-x flex flex-1 flex-col justify-center gap-4 py-8">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="h-4 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="mt-4 h-7 w-3/4 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="mt-4 h-32 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="mt-4 h-16 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        </main>
      </div>
    );
  }

  if (status === 'error' || !lesson) {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="safe-top safe-x flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/95 pb-3 dark:border-slate-800/80 dark:bg-[#0F172A]/95">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            ← Уроки
          </button>
          <ThemeToggleButton />
        </header>

        <main className="safe-x flex flex-1 flex-col justify-center py-8">
          <div className="rounded-3xl border border-rose-500/35 bg-white p-6 text-center dark:border-rose-500/30 dark:bg-slate-900/80">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Не удалось открыть урок
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{errorMessage}</p>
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
                className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700"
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
    cardOutcomes,
  );

  const goToNext = () => {
    if (isLastCard) {
      setIsFinished(true);
      if (!recordedCompletionRef.current) {
        recordedCompletionRef.current = true;
        void markLessonCompleted(lesson.id, accuracyPercent).then((updated) => {
          onProgressChange?.(updated);
        });
      }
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
  const gradedCards = lesson.cards.filter(isGradedCard);
  const firstTryCorrectCount = gradedCards.filter(
    (card) => cardOutcomes[card.id]?.firstTryCorrect,
  ).length;
  const accuracyPercent =
    gradedCards.length > 0
      ? Math.round((firstTryCorrectCount / gradedCards.length) * 100)
      : 100;
  const skippedCount = Object.values(skippedCards).filter(Boolean).length;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top safe-x sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 pb-3 backdrop-blur dark:border-slate-800/80 dark:bg-[#0F172A]/95">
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
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isFilled ? 'w-full bg-sky-500 dark:bg-sky-400' : 'w-0 bg-sky-500 dark:bg-sky-400'
                  }`}
                />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            ← Уроки
          </button>

          <h1 className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lesson.title}
          </h1>

          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {completedStepCount} / {totalCards}
            </span>
            <ThemeToggleButton />
          </div>
        </div>
      </header>

      <main className="safe-x flex flex-1 flex-col py-5">
        {isFinished ? (
          isFinalExam ? (
            <section
              data-testid="final-exam-summary"
              className={`my-auto flex flex-col gap-5 rounded-3xl border bg-white p-6 text-center shadow-lg dark:bg-slate-900/80 ${
                accuracyPercent >= 70
                  ? 'border-emerald-500/40 dark:border-emerald-400/35'
                  : 'border-amber-500/40 dark:border-amber-400/35'
              }`}
            >
              <div>
                <span
                  className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                    accuracyPercent >= 70
                      ? 'border-emerald-500/40 bg-emerald-100 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-amber-500/40 bg-amber-100 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-300'
                  }`}
                >
                  {accuracyPercent >= 70
                    ? 'Зачёт сдан'
                    : 'Нужно подтянуть слабые темы'}
                </span>
                <h2 className="mt-3 text-2xl font-semibold text-slate-900 dark:text-white">
                  {firstTryCorrectCount} из {gradedCards.length} ({accuracyPercent}%)
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Итоговый результат по всем 5 разделам курса
                </p>
              </div>

              <div className="flex flex-col gap-2.5 text-left">
                {FINAL_EXAM_MODULES.map((moduleId) => {
                  const modCards = gradedCards.filter(
                    (c) => cardModuleMap[c.id] === moduleId,
                  );
                  const modCorrect = modCards.filter(
                    (c) => cardOutcomes[c.id]?.firstTryCorrect,
                  ).length;
                  const modTotal = modCards.length;
                  const modPct =
                    modTotal > 0 ? Math.round((modCorrect / modTotal) * 100) : 0;
                  const barColor =
                    modPct >= 75
                      ? 'bg-emerald-500 dark:bg-emerald-400'
                      : modPct >= 50
                        ? 'bg-amber-500 dark:bg-amber-400'
                        : 'bg-rose-500 dark:bg-rose-400';

                  return (
                    <div
                      key={moduleId}
                      data-testid={`final-stat-${moduleId}`}
                      className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/70"
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200">
                        <span>{FINAL_EXAM_MODULE_LABELS[moduleId]}</span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                          {modCorrect} / {modTotal} ({modPct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${modPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 active:scale-[0.99]"
                >
                  Пройти новый вариант
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-200 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  К каталогу
                </button>
              </div>
            </section>
          ) : (
            <section className="my-auto flex flex-col gap-5 rounded-3xl border border-emerald-500/40 bg-white p-6 text-center shadow-lg dark:border-emerald-400/30 dark:bg-slate-900/80">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-100 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300">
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
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                Урок пройден!
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{lesson.title}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
                <p className="text-xs text-slate-500 dark:text-slate-400">Карточек пройдено</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                  {totalCards}
                </p>
              </div>
              <div
                data-testid="lesson-accuracy"
                className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">Точность</p>
                <p className="mt-1 text-lg font-semibold text-emerald-700 dark:text-emerald-300">
                  {accuracyPercent}%
                </p>
                {gradedCards.length > 0 ? (
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {firstTryCorrectCount} из {gradedCards.length} с 1-й попытки
                  </p>
                ) : null}
              </div>
            </div>

            {skippedCount > 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Пропущено будущих интерактивных модулей: {skippedCount}
              </p>
            ) : null}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onExit}
                className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 active:scale-[0.99]"
              >
                Вернуться к темам
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-200 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Пройти заново
              </button>
            </div>
          </section>
          )
        ) : currentCard.type === 'concept' ? (
          <ConceptCard card={currentCard} symbols={lesson.symbols} />
        ) : currentCard.type === 'intuition_quiz' ? (
          <IntuitionQuizCard
            card={currentCard}
            symbols={lesson.symbols}
            selectedOptionId={quizAnswers[currentCard.id] ?? null}
            onSelectOption={(optionId) => {
              setQuizAnswers((prev) => ({
                ...prev,
                [currentCard.id]: optionId,
              }));
              const isFirstAttempt = !cardOutcomes[currentCard.id];
              const isCorrect = optionId === currentCard.correctOptionId;
              setCardOutcomes((prev) =>
                prev[currentCard.id]
                  ? prev
                  : {
                      ...prev,
                      [currentCard.id]: {
                        completed: true,
                        firstTryCorrect: isCorrect,
                      },
                    },
              );
              if (isFirstAttempt) {
                persistCardReview(
                  currentCard.id,
                  lesson.id,
                  'intuition_quiz',
                  isCorrect,
                );
              }
            }}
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
        ) : currentCard.type === 'formula_builder' ? (
          <BuilderCard
            card={currentCard}
            symbols={lesson.symbols}
            isCompleted={Boolean(cardOutcomes[currentCard.id]?.completed)}
            onComplete={({ hadMistake }) => {
              const isFirstRecord = !cardOutcomes[currentCard.id]?.completed;
              setCardOutcomes((prev) =>
                prev[currentCard.id]?.completed
                  ? prev
                  : {
                      ...prev,
                      [currentCard.id]: {
                        completed: true,
                        firstTryCorrect: !hadMistake,
                      },
                    },
              );
              if (isFirstRecord) {
                persistCardReview(
                  currentCard.id,
                  lesson.id,
                  'formula_builder',
                  !hadMistake,
                );
              }
            }}
          />
        ) : currentCard.type === 'parametric_task' && currentCard.answerExpr ? (
          <TaskCard
            card={currentCard}
            symbols={lesson.symbols}
            isCompleted={Boolean(cardOutcomes[currentCard.id]?.completed)}
            onComplete={({ hadMistake }) => {
              const isFirstRecord = !cardOutcomes[currentCard.id]?.completed;
              setCardOutcomes((prev) =>
                prev[currentCard.id]?.completed
                  ? prev
                  : {
                      ...prev,
                      [currentCard.id]: {
                        completed: true,
                        firstTryCorrect: !hadMistake,
                      },
                    },
              );
              if (isFirstRecord) {
                persistCardReview(
                  currentCard.id,
                  lesson.id,
                  'parametric_task',
                  !hadMistake,
                );
              }
            }}
          />
        ) : (
          <article className="flex flex-col gap-4 rounded-3xl border border-dashed border-slate-300 bg-white p-5 text-center shadow-lg dark:border-slate-700 dark:bg-slate-900/65">
            <div className="flex justify-center">
              <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-slate-700 uppercase dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
                {UNSUPPORTED_CARD_LABELS[currentCard.type]}
              </span>
            </div>

            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {currentCard.title}
            </h2>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {currentCard.type === 'interactive_sim' && currentCard.description
                ? currentCard.description
                : currentCard.type === 'parametric_task' && currentCard.prompt
                  ? currentCard.prompt
                  : 'Этот тип карточки появится в следующем обновлении.'}
            </p>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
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
        <footer className="safe-bottom safe-x sticky bottom-0 z-10 border-t border-slate-200 bg-slate-50/95 pt-3 backdrop-blur dark:border-slate-800/80 dark:bg-[#0F172A]/95">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleBack}
              disabled={currentIndex === 0}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Назад
            </button>

            <button
              type="button"
              onClick={goToNext}
              disabled={!isCurrentCardReady}
              className="flex-[1.6] rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
            >
              {isLastCard ? 'Завершить' : 'Далее'}
            </button>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
