import type {
  Catalog,
  CatalogLesson,
  CatalogModule,
} from '../schema/catalogSchema';

export interface CatalogModuleView {
  module: CatalogModule;
  lessons: CatalogLesson[];
  /** Число уроков, которые можно открыть (status="available" и есть file либо динамический final_exam). */
  availableCount: number;
  /** Сколько из доступных уроков пройдено. */
  completedCount: number;
}

export function isLessonPlayable(lesson: CatalogLesson): boolean {
  return (
    lesson.status === 'available' &&
    (lesson.file !== null || lesson.kind === 'final_exam')
  );
}

export function isExamKind(lesson: CatalogLesson): boolean {
  return lesson.kind === 'exam' || lesson.kind === 'final_exam';
}

function byOrderThenId<T extends { order: number; id: string }>(a: T, b: T): number {
  return a.order - b.order || a.id.localeCompare(b.id);
}

/** Группирует уроки по модулям в порядке `order` и считает прогресс модуля. */
export function groupCatalogByModule(
  catalog: Catalog,
  isCompleted: (lessonId: string) => boolean,
): CatalogModuleView[] {
  const lessonsByModule = new Map<string, CatalogLesson[]>();
  for (const lesson of catalog.lessons) {
    const list = lessonsByModule.get(lesson.moduleId) ?? [];
    list.push(lesson);
    lessonsByModule.set(lesson.moduleId, list);
  }

  return [...catalog.modules].sort(byOrderThenId).map((module) => {
    const lessons = [...(lessonsByModule.get(module.id) ?? [])].sort(byOrderThenId);
    const playable = lessons.filter(isLessonPlayable);
    return {
      module,
      lessons,
      availableCount: playable.length,
      completedCount: playable.filter((lesson) => isCompleted(lesson.id)).length,
    };
  });
}

export function formatModuleProgress(completed: number, available: number): string {
  if (available === 0) {
    return 'Пока нет доступных уроков';
  }
  return `Пройдено ${completed} из ${available} доступных`;
}
