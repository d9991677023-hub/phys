import { useEffect, useMemo, useState } from 'react';
import { LessonPlayer } from './components/LessonPlayer';
import { SettingsSheet } from './components/SettingsSheet';
import { SrsReviewPlayer } from './components/SrsReviewPlayer';
import { fetchLessonIndex } from './engine/lessonLoader';
import {
  createEmptyProgress,
  getDueSrsCards,
  getLessonProgress,
  loadProgress,
  type ProgressData,
} from './engine/progressStore';
import type { LessonDifficulty, LessonIndexItem } from './schema/lessonSchema';

const DIFFICULTY_LABELS: Record<LessonDifficulty, string> = {
  basic: 'Базовый',
  intermediate: 'Средний',
  advanced: 'Продвинутый',
};

function formatCardCount(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return `${count} карточка`;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} карточки`;
  }
  return `${count} карточек`;
}

export function App() {
  const [lessons, setLessons] = useState<LessonIndexItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [progress, setProgress] = useState<ProgressData>(() =>
    createEmptyProgress(),
  );

  useEffect(() => {
    let cancelled = false;
    void loadProgress().then((loaded) => {
      if (!cancelled) {
        setProgress(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setErrorMessage('');

    fetchLessonIndex(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) {
          return;
        }
        setLessons(data.lessons);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Не удалось загрузить каталог уроков';
        setErrorMessage(message);
        setStatus('error');
      });

    return () => controller.abort();
  }, [reloadToken]);

  const dueCards = useMemo(() => getDueSrsCards(progress), [progress]);

  const refreshProgress = () => {
    void loadProgress().then(setProgress);
  };

  return (
    <div className="min-h-dvh bg-[#0F172A] text-slate-100">
      <div
        className="app-safe-shell mx-auto flex min-h-dvh w-full max-w-md flex-col"
        data-testid="mobile-shell"
      >
        {activeLessonId ? (
          <LessonPlayer
            lessonId={activeLessonId}
            onProgressChange={setProgress}
            onExit={() => {
              setActiveLessonId(null);
              refreshProgress();
            }}
          />
        ) : isReviewOpen ? (
          <SrsReviewPlayer
            dueEntries={dueCards}
            onProgressChange={setProgress}
            onExit={() => {
              setIsReviewOpen(false);
              refreshProgress();
            }}
          />
        ) : (
          <>
            <header className="safe-top safe-x sticky top-0 z-10 border-b border-slate-800/80 bg-[#0F172A]/95 pb-3 backdrop-blur">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                  Физика Наглядно
                </h1>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(true)}
                  className="shrink-0 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800"
                >
                  Экспорт / Импорт
                </button>
              </div>
            </header>

            <main className="safe-x flex flex-1 flex-col gap-4 py-5">
              {dueCards.length > 0 ? (
                <section
                  data-testid="srs-due-banner"
                  className="flex flex-col gap-3 rounded-3xl border border-amber-400/35 bg-amber-500/10 p-4 shadow-md"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                        Интервальное повторение
                      </p>
                      <h2 className="mt-0.5 text-base font-semibold text-white">
                        Повторить сегодня ({dueCards.length})
                      </h2>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/20 font-mono text-sm font-bold text-amber-200">
                      {dueCards.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsReviewOpen(true)}
                    className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
                  >
                    Начать разминку
                  </button>
                </section>
              ) : null}

              <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
                <p className="text-xs font-medium tracking-wider text-sky-400 uppercase">
                  Выбери тему
                </p>
                <h2 className="mt-1.5 text-xl font-semibold text-white">
                  Короткие уроки с живыми формулами
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Нажимай на переменные в формулах, проверяй интуицию и проходи
                  карточки в своём темпе.
                </p>
              </section>

              {status === 'loading' ? (
                <div className="flex flex-col gap-3" aria-label="Загрузка уроков">
                  {[0, 1].map((item) => (
                    <div
                      key={item}
                      className="rounded-3xl border border-slate-800 bg-slate-900/50 p-5"
                    >
                      <div className="h-4 w-20 animate-pulse rounded-full bg-slate-800" />
                      <div className="mt-3 h-6 w-3/4 animate-pulse rounded-lg bg-slate-800" />
                      <div className="mt-2 h-4 w-full animate-pulse rounded-lg bg-slate-800/70" />
                    </div>
                  ))}
                </div>
              ) : status === 'error' ? (
                <section className="rounded-3xl border border-rose-500/30 bg-slate-900/80 p-5 text-center">
                  <p className="text-sm font-medium text-rose-200">
                    {errorMessage}
                  </p>
                  <button
                    type="button"
                    onClick={() => setReloadToken((token) => token + 1)}
                    className="mt-4 w-full rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
                  >
                    Повторить загрузку
                  </button>
                </section>
              ) : lessons.length === 0 ? (
                <section className="rounded-3xl border border-slate-800 bg-slate-900/50 p-5 text-center text-sm text-slate-400">
                  Список уроков пока пуст.
                </section>
              ) : (
                <section aria-label="Список уроков" className="flex flex-col gap-3">
                  {lessons.map((lesson) => {
                    const entry = getLessonProgress(progress, lesson.id);
                    const isCompleted = entry.status === 'completed';

                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => setActiveLessonId(lesson.id)}
                        className="group flex w-full flex-col gap-2.5 rounded-3xl border border-slate-800 bg-slate-900/75 p-5 text-left shadow-md transition hover:border-sky-400/50 hover:bg-slate-900 active:scale-[0.99]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
                            {lesson.topic}
                          </span>
                          <div className="flex items-center gap-2">
                            {isCompleted ? (
                              <span
                                data-testid={`lesson-status-${lesson.id}`}
                                className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300"
                              >
                                Пройдено
                                {entry.bestAccuracy !== undefined
                                  ? ` • ${entry.bestAccuracy}%`
                                  : ''}
                              </span>
                            ) : (
                              <span
                                data-testid={`lesson-status-${lesson.id}`}
                                className="text-[11px] font-medium text-slate-400"
                              >
                                {DIFFICULTY_LABELS[lesson.difficulty]}
                              </span>
                            )}
                          </div>
                        </div>

                        <div>
                          <h3 className="text-base font-semibold text-white transition group-hover:text-sky-200">
                            {lesson.title}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">
                            {lesson.subtitle}
                          </p>
                        </div>

                        <div className="mt-1 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                          <div className="flex items-center gap-3">
                            <span>{lesson.durationMinutes} мин</span>
                            <span aria-hidden="true">•</span>
                            <span>{formatCardCount(lesson.cardCount)}</span>
                          </div>
                          <span className="font-semibold text-sky-400">
                            {isCompleted ? 'Повторить →' : 'Открыть →'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </section>
              )}
            </main>

            <footer className="safe-bottom safe-x border-t border-slate-800/80 pt-3 text-center text-xs text-slate-500">
              Работает локально и офлайн
            </footer>

            {isSettingsOpen ? (
              <SettingsSheet
                progress={progress}
                onClose={() => setIsSettingsOpen(false)}
                onProgressImported={setProgress}
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export default App;
