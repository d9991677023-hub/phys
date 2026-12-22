import { useEffect, useMemo, useState } from 'react';
import { CourseCatalog } from './components/CourseCatalog';
import { LessonPlayer } from './components/LessonPlayer';
import { SettingsSheet } from './components/SettingsSheet';
import { SrsReviewPlayer } from './components/SrsReviewPlayer';
import { ThemeToggleButton } from './components/ThemeToggleButton';
import { fetchCatalog } from './engine/lessonLoader';
import {
  createEmptyProgress,
  getDueSrsCards,
  loadProgress,
  type ProgressData,
} from './engine/progressStore';
import type { Catalog } from './schema/catalogSchema';

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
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

    fetchCatalog(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) {
          return;
        }
        setCatalog(data);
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
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-[#0F172A] dark:text-slate-100">
      <div
        className="app-safe-shell mx-auto flex min-h-dvh w-full max-w-md flex-col"
        data-testid="mobile-shell"
      >
        {activeLessonId ? (
          <LessonPlayer
            lessonId={activeLessonId}
            catalog={catalog}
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
            <header className="safe-top safe-x sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 pb-3 backdrop-blur dark:border-slate-800/80 dark:bg-[#0F172A]/95">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  Физика Наглядно
                </h1>
                <div className="flex shrink-0 items-center gap-2">
                  <ThemeToggleButton />
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="shrink-0 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Экспорт / Импорт
                  </button>
                </div>
              </div>
            </header>

            <main className="safe-x flex flex-1 flex-col gap-4 py-5">
              {dueCards.length > 0 ? (
                <section
                  data-testid="srs-due-banner"
                  className="flex flex-col gap-3 rounded-3xl border border-amber-500/40 bg-amber-50 p-4 shadow-md dark:border-amber-400/35 dark:bg-amber-500/10"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-300">
                        Интервальное повторение
                      </p>
                      <h2 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-white">
                        Повторить сегодня ({dueCards.length})
                      </h2>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-200/60 font-mono text-sm font-bold text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-200">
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

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-none">
                <p className="text-xs font-medium tracking-wider text-sky-600 uppercase dark:text-sky-400">
                  Курс физики
                </p>
                <h2 className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-white">
                  Короткие уроки с живыми формулами
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Разделы идут по порядку: уроки, контрольные срезы и итоговый
                  зачёт. Нажимай на переменные в формулах и проходи карточки в
                  своём темпе.
                </p>
              </section>

              {status === 'loading' ? (
                <div className="flex flex-col gap-3" aria-label="Загрузка уроков">
                  {[0, 1].map((item) => (
                    <div
                      key={item}
                      className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="h-4 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
                      <div className="mt-3 h-6 w-3/4 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
                      <div className="mt-2 h-4 w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                  ))}
                </div>
              ) : status === 'error' ? (
                <section className="rounded-3xl border border-rose-500/35 bg-white p-5 text-center dark:border-rose-500/30 dark:bg-slate-900/80">
                  <p className="text-sm font-medium text-rose-700 dark:text-rose-200">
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
              ) : !catalog || catalog.lessons.length === 0 ? (
                <section className="rounded-3xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                  Список уроков пока пуст.
                </section>
              ) : (
                <CourseCatalog
                  catalog={catalog}
                  progress={progress}
                  onOpenLesson={setActiveLessonId}
                />
              )}
            </main>

            <footer className="safe-bottom safe-x border-t border-slate-200 pt-3 text-center text-xs text-slate-500 dark:border-slate-800/80">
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
