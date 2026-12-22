import { describe, expect, it } from 'vitest';
import {
  CatalogLessonSchema,
  CatalogSchema,
  findCatalogIssues,
} from './catalogSchema';

function makeLesson(overrides: Record<string, unknown> = {}) {
  return {
    id: 'mech-01',
    moduleId: 'mech',
    order: 1,
    kind: 'lesson',
    status: 'available',
    title: 'Кинематика',
    subtitle: 'x(t), v, a',
    estimatedMinutes: 4,
    sceneId: 'kinematics_1d',
    prerequisites: [],
    file: 'mech-01.json',
    ...overrides,
  };
}

function makeCatalog(lessons: unknown[] = [makeLesson()], modules?: unknown[]) {
  return {
    version: 1,
    modules: modules ?? [
      { id: 'mech', order: 1, title: 'Механика', description: 'Описание' },
      { id: 'final', order: 2, title: 'Итог' },
    ],
    lessons,
  };
}

describe('CatalogSchema', () => {
  it('accepts a minimal valid catalog with lesson, exam and final_exam', () => {
    const result = CatalogSchema.safeParse(
      makeCatalog([
        makeLesson(),
        makeLesson({
          id: 'mech-exam',
          order: 2,
          kind: 'exam',
          status: 'coming_soon',
          sceneId: null,
          prerequisites: ['mech-01'],
          file: 'mech-exam.json',
        }),
        makeLesson({
          id: 'final-cert',
          moduleId: 'final',
          order: 1,
          kind: 'final_exam',
          status: 'coming_soon',
          sceneId: null,
          prerequisites: ['mech-exam'],
          file: null,
        }),
      ]),
    );
    expect(result.success).toBe(true);
  });

  it('rejects unknown kind and status values', () => {
    expect(CatalogLessonSchema.safeParse(makeLesson({ kind: 'quiz' })).success).toBe(
      false,
    );
    expect(
      CatalogLessonSchema.safeParse(makeLesson({ status: 'draft' })).success,
    ).toBe(false);
  });

  it('requires file for available lessons and allows null for coming_soon and available final_exam', () => {
    expect(CatalogLessonSchema.safeParse(makeLesson({ file: null })).success).toBe(false);
    expect(
      CatalogLessonSchema.safeParse(makeLesson({ status: 'coming_soon', file: null }))
        .success,
    ).toBe(true);
    expect(
      CatalogLessonSchema.safeParse(
        makeLesson({
          id: 'final-cert',
          moduleId: 'final',
          kind: 'final_exam',
          status: 'available',
          sceneId: null,
          file: null,
        }),
      ).success,
    ).toBe(true);
  });

  it('requires file to be named `${id}.json`', () => {
    expect(
      CatalogLessonSchema.safeParse(makeLesson({ file: 'other.json' })).success,
    ).toBe(false);
  });

  it('rejects non kebab-case IDs', () => {
    expect(CatalogLessonSchema.safeParse(makeLesson({ id: 'Mech 01' })).success).toBe(
      false,
    );
  });

  it('rejects unknown moduleId', () => {
    const result = CatalogSchema.safeParse(
      makeCatalog([makeLesson({ moduleId: 'nope' })]),
    );
    expect(result.success).toBe(false);
  });

  it('rejects unknown and self prerequisites', () => {
    expect(
      CatalogSchema.safeParse(makeCatalog([makeLesson({ prerequisites: ['ghost'] })]))
        .success,
    ).toBe(false);
    expect(
      CatalogSchema.safeParse(makeCatalog([makeLesson({ prerequisites: ['mech-01'] })]))
        .success,
    ).toBe(false);
  });

  it('rejects duplicate lesson IDs and duplicate module IDs', () => {
    expect(
      CatalogSchema.safeParse(makeCatalog([makeLesson(), makeLesson({ order: 2 })]))
        .success,
    ).toBe(false);
    expect(
      CatalogSchema.safeParse(
        makeCatalog(
          [makeLesson()],
          [
            { id: 'mech', order: 1, title: 'A' },
            { id: 'mech', order: 2, title: 'B' },
          ],
        ),
      ).success,
    ).toBe(false);
  });

  it('detects prerequisite cycles', () => {
    const issues = findCatalogIssues({
      modules: [{ id: 'm', order: 1 }],
      lessons: [
        { id: 'a', moduleId: 'm', order: 1, prerequisites: ['c'] },
        { id: 'b', moduleId: 'm', order: 2, prerequisites: ['a'] },
        { id: 'c', moduleId: 'm', order: 3, prerequisites: ['b'] },
      ],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(/Циклическая зависимость/);
  });

  it('reports no issues for an acyclic graph', () => {
    expect(
      findCatalogIssues({
        modules: [{ id: 'm', order: 1 }],
        lessons: [
          { id: 'a', moduleId: 'm', order: 1, prerequisites: [] },
          { id: 'b', moduleId: 'm', order: 2, prerequisites: ['a'] },
          { id: 'c', moduleId: 'm', order: 3, prerequisites: ['a', 'b'] },
        ],
      }),
    ).toEqual([]);
  });
});
