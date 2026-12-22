import { describe, expect, it } from 'vitest';
import type { Catalog, CatalogLesson } from '../schema/catalogSchema';
import {
  formatModuleProgress,
  groupCatalogByModule,
  isExamKind,
  isLessonPlayable,
} from './catalog';

function lesson(overrides: Partial<CatalogLesson>): CatalogLesson {
  return {
    id: 'x',
    moduleId: 'a',
    order: 1,
    kind: 'lesson',
    status: 'available',
    title: 'T',
    estimatedMinutes: 3,
    sceneId: null,
    prerequisites: [],
    file: 'x.json',
    ...overrides,
  };
}

const catalog: Catalog = {
  version: 1,
  modules: [
    { id: 'b', order: 2, title: 'B' },
    { id: 'a', order: 1, title: 'A' },
    { id: 'empty', order: 3, title: 'Empty' },
  ],
  lessons: [
    lesson({ id: 'a-2', order: 2, file: 'a-2.json' }),
    lesson({ id: 'a-1', order: 1, file: 'a-1.json' }),
    lesson({ id: 'a-3', order: 3, status: 'coming_soon', file: 'a-3.json' }),
    lesson({ id: 'b-exam', moduleId: 'b', kind: 'exam', status: 'coming_soon', file: null }),
  ],
};

describe('catalog helpers', () => {
  it('groups lessons by module sorted by order and counts progress over available lessons', () => {
    const views = groupCatalogByModule(catalog, (id) => id === 'a-2' || id === 'a-3');

    expect(views.map((view) => view.module.id)).toEqual(['a', 'b', 'empty']);
    expect(views[0]?.lessons.map((item) => item.id)).toEqual(['a-1', 'a-2', 'a-3']);
    expect(views[0]?.availableCount).toBe(2);
    // a-3 is coming_soon, so it must not be counted even if marked completed
    expect(views[0]?.completedCount).toBe(1);
    expect(views[1]?.availableCount).toBe(0);
    expect(views[2]?.lessons).toEqual([]);
  });

  it('treats only available lessons with a file as playable', () => {
    expect(isLessonPlayable(lesson({}))).toBe(true);
    expect(isLessonPlayable(lesson({ status: 'coming_soon' }))).toBe(false);
    expect(isLessonPlayable(lesson({ status: 'coming_soon', file: null }))).toBe(false);
  });

  it('recognises exam kinds', () => {
    expect(isExamKind(lesson({ kind: 'exam' }))).toBe(true);
    expect(isExamKind(lesson({ kind: 'final_exam' }))).toBe(true);
    expect(isExamKind(lesson({ kind: 'lesson' }))).toBe(false);
  });

  it('formats module progress', () => {
    expect(formatModuleProgress(1, 3)).toBe('Пройдено 1 из 3 доступных');
    expect(formatModuleProgress(0, 0)).toBe('Пока нет доступных уроков');
  });
});
