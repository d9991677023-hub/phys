import { useEffect, useState } from 'react';
import { LessonPlayer } from './components/LessonPlayer';
import { fetchLessonIndex } from './engine/lessonLoader';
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

  return (
    <div className="min-h-dvh bg-[#0F172A] text-slate-100">
      <div
        className="app-safe-shell mx-auto flex min-h-dvh w-full max-w-md flex-col"
        data-testid="mobile-shell"
      >
        {activeLessonId ? (
          <LessonPlayer
            lessonId={activeLessonId}
            onExit={() => setActiveLessonId(null)}
          />
        ) : (
          <>
            <header className="safe-top safe-x sticky top-0 z-10 border-b border-slate-800/80 bg-[#0F172A]/95 pb-3 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                  Физика Наглядно
                </h1>
                <span className="shrink-0 rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
                  Офлайн PWA
                </span>
              </div>
            </header>

            <main className="safe-x flex flex-1 flex-col gap-4 py-5">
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
                  {lessons.map((lesson) => (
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
                        <span className="text-[11px] font-medium text-slate-400">
                          {DIFFICULTY_LABELS[lesson.difficulty]}
                        </span>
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
                          Открыть →
                        </span>
                      </div>
                    </button>
                  ))}
                </section>
              )}
            </main>

            <footer className="safe-bottom safe-x border-t border-slate-800/80 pt-3 text-center text-xs text-slate-500">
              Работает локально и офлайн
            </footer>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
