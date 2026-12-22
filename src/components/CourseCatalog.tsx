import { useMemo, useState } from 'react';
import {
  formatModuleProgress,
  groupCatalogByModule,
  isExamKind,
  isLessonPlayable,
  type CatalogModuleView,
} from '../engine/catalog';
import { getLessonProgress, type ProgressData } from '../engine/progressStore';
import type { Catalog, CatalogLesson, LessonKind } from '../schema/catalogSchema';

interface CourseCatalogProps {
  catalog: Catalog;
  progress: ProgressData;
  onOpenLesson: (lessonId: string) => void;
}

const KIND_LABELS: Record<LessonKind, string> = {
  lesson: 'Урок',
  exam: 'Контрольная',
  final_exam: 'Итоговый зачёт',
};

function ExamIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="m9 14 2 2 4-4" />
    </svg>
  );
}

function TrophyIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 21h8M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
    </svg>
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-5 w-5 shrink-0 text-slate-500 transition-transform dark:text-slate-400 ${
        expanded ? 'rotate-180' : ''
      }`}
      aria-hidden="true"
    >
      <path d="m5 8 5 5 5-5" />
    </svg>
  );
}

function lessonCardClass(lesson: CatalogLesson, playable: boolean): string {
  const base =
    'group flex w-full items-start gap-3 rounded-2xl p-3.5 text-left transition';
  const interactive = playable
    ? 'active:scale-[0.99]'
    : 'cursor-not-allowed opacity-65 dark:opacity-55';

  if (lesson.kind === 'final_exam') {
    return `${base} ${interactive} border-2 border-fuchsia-500/50 bg-linear-to-br from-fuchsia-50 via-white to-amber-50 dark:border-fuchsia-400/60 dark:from-fuchsia-500/15 dark:via-slate-900/80 dark:to-amber-500/10 ${
      playable ? 'hover:border-fuchsia-400 dark:hover:border-fuchsia-300' : 'border-dashed'
    }`;
  }
  if (lesson.kind === 'exam') {
    return `${base} ${interactive} border border-amber-500/50 bg-amber-50/80 dark:border-amber-400/50 dark:bg-amber-500/[0.07] ${
      playable ? 'hover:border-amber-500 dark:hover:border-amber-300' : 'border-dashed'
    }`;
  }
  return `${base} ${interactive} border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/75 ${
    playable ? 'hover:border-sky-400/70 hover:bg-sky-50/40 dark:hover:border-sky-400/50 dark:hover:bg-slate-900' : ''
  }`;
}

function LessonMarker({ lesson }: { lesson: CatalogLesson }) {
  if (lesson.kind === 'final_exam') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/50 bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/20 dark:text-fuchsia-200">
        <TrophyIcon className="h-5 w-5" />
      </span>
    );
  }
  if (lesson.kind === 'exam') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/50 bg-amber-100 text-amber-800 dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200">
        <ExamIcon className="h-5 w-5" />
      </span>
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 font-mono text-sm font-semibold text-sky-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-300">
      {lesson.order}
    </span>
  );
}

interface LessonRowProps {
  lesson: CatalogLesson;
  progress: ProgressData;
  onOpenLesson: (lessonId: string) => void;
}

function LessonRow({ lesson, progress, onOpenLesson }: LessonRowProps) {
  const playable = isLessonPlayable(lesson);
  const entry = getLessonProgress(progress, lesson.id);
  const isCompleted = playable && entry.status === 'completed';
  const isExam = isExamKind(lesson);

  return (
    <li>
      <button
        type="button"
        data-testid={`lesson-${lesson.id}`}
        data-kind={lesson.kind}
        data-status={lesson.status}
        disabled={!playable}
        aria-disabled={!playable}
        onClick={playable ? () => onOpenLesson(lesson.id) : undefined}
        className={lessonCardClass(lesson, playable)}
      >
        <LessonMarker lesson={lesson} />

        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            {isExam ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                  lesson.kind === 'final_exam'
                    ? 'border border-fuchsia-500/40 bg-fuchsia-100 text-fuchsia-800 dark:border-fuchsia-400/50 dark:bg-fuchsia-500/15 dark:text-fuchsia-200'
                    : 'border border-amber-500/40 bg-amber-100 text-amber-800 dark:border-amber-400/50 dark:bg-amber-500/15 dark:text-amber-200'
                }`}
              >
                {KIND_LABELS[lesson.kind]}
              </span>
            ) : null}
            {!playable ? (
              <span className="rounded-full border border-slate-300 bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Скоро
              </span>
            ) : null}
            {isCompleted ? (
              <span
                data-testid={`lesson-status-${lesson.id}`}
                className="rounded-full border border-emerald-500/40 bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                Пройдено
                {entry.bestAccuracy !== undefined ? ` • ${entry.bestAccuracy}%` : ''}
              </span>
            ) : null}
          </span>

          <span
            className={`text-sm leading-snug font-semibold text-slate-900 dark:text-white ${
              playable ? 'transition group-hover:text-sky-700 dark:group-hover:text-sky-200' : ''
            }`}
          >
            {lesson.title}
          </span>
          {lesson.subtitle ? (
            <span className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {lesson.subtitle}
            </span>
          ) : null}

          <span className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>≈ {lesson.estimatedMinutes} мин</span>
            {playable ? (
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                {isCompleted ? 'Повторить →' : 'Открыть →'}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
}

interface ModuleSectionProps {
  view: CatalogModuleView;
  expanded: boolean;
  onToggle: () => void;
  progress: ProgressData;
  onOpenLesson: (lessonId: string) => void;
}

function ModuleSection({
  view,
  expanded,
  onToggle,
  progress,
  onOpenLesson,
}: ModuleSectionProps) {
  const { module, lessons, availableCount, completedCount } = view;
  const panelId = `module-panel-${module.id}`;
  const percent =
    availableCount > 0 ? Math.round((completedCount / availableCount) * 100) : 0;

  return (
    <section
      data-testid={`module-${module.id}`}
      className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/50"
    >
      <h2>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-200/50 dark:hover:bg-slate-900/80"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-base font-semibold text-slate-900 dark:text-white">{module.title}</span>
            {module.description ? (
              <span className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {module.description}
              </span>
            ) : null}
            <span
              data-testid={`module-progress-${module.id}`}
              className={`text-[11px] font-medium ${
                availableCount > 0 ? 'text-sky-700 dark:text-sky-300' : 'text-slate-500'
              }`}
            >
              {formatModuleProgress(completedCount, availableCount)}
            </span>
          </span>
          <ChevronIcon expanded={expanded} />
        </button>
      </h2>

      {availableCount > 0 ? (
        <div className="mx-4 -mt-1 mb-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-sky-500 transition-[width] dark:bg-sky-400"
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : null}

      {expanded ? (
        <ul id={panelId} className="flex flex-col gap-2 px-3 pb-3">
          {lessons.length === 0 ? (
            <li className="px-1 py-2 text-xs text-slate-500">
              В этом разделе пока нет уроков.
            </li>
          ) : (
            lessons.map((lesson) => (
              <LessonRow
                key={lesson.id}
                lesson={lesson}
                progress={progress}
                onOpenLesson={onOpenLesson}
              />
            ))
          )}
        </ul>
      ) : null}
    </section>
  );
}

export function CourseCatalog({ catalog, progress, onOpenLesson }: CourseCatalogProps) {
  const views = useMemo(
    () =>
      groupCatalogByModule(
        catalog,
        (lessonId) => getLessonProgress(progress, lessonId).status === 'completed',
      ),
    [catalog, progress],
  );

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const withAvailable = views
      .filter((view) => view.availableCount > 0)
      .map((view) => view.module.id);
    const firstId = views[0]?.module.id;
    return new Set(
      withAvailable.length > 0 ? withAvailable : firstId ? [firstId] : [],
    );
  });

  const toggle = (moduleId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return next;
    });
  };

  return (
    <div aria-label="Разделы курса" className="flex flex-col gap-3">
      {views.map((view) => (
        <ModuleSection
          key={view.module.id}
          view={view}
          expanded={expandedIds.has(view.module.id)}
          onToggle={() => toggle(view.module.id)}
          progress={progress}
          onOpenLesson={onOpenLesson}
        />
      ))}
    </div>
  );
}
