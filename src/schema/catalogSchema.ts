import { z } from 'zod';

/** ID урока/модуля: kebab-case из латиницы и цифр (используется в URL и прогрессе). */
export const CATALOG_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const LessonKindSchema = z.enum(['lesson', 'exam', 'final_exam']);
export const LessonStatusSchema = z.enum(['available', 'coming_soon']);

const CatalogIdSchema = z
  .string()
  .regex(CATALOG_ID_REGEX, 'ID должен быть в kebab-case: латиница, цифры и «-»');

export const CatalogModuleSchema = z.object({
  id: CatalogIdSchema,
  order: z.number().int().nonnegative(),
  title: z.string().min(1),
  description: z.string().min(1).optional(),
});

export const CatalogLessonSchema = z
  .object({
    id: CatalogIdSchema,
    moduleId: CatalogIdSchema,
    order: z.number().int().nonnegative(),
    kind: LessonKindSchema,
    status: LessonStatusSchema,
    title: z.string().min(1),
    subtitle: z.string().min(1).optional(),
    estimatedMinutes: z.number().int().positive(),
    sceneId: z.string().min(1).nullable(),
    prerequisites: z.array(CatalogIdSchema),
    file: z.string().min(1).nullable(),
  })
  .refine(
    (lesson) =>
      lesson.status !== 'available' ||
      lesson.kind === 'final_exam' ||
      lesson.file !== null,
    {
      message: 'У урока со status="available" должен быть указан file',
      path: ['file'],
    },
  )
  .refine((lesson) => lesson.file === null || lesson.file === `${lesson.id}.json`, {
    message:
      'file должен называться `${id}.json`: плеер и SRS загружают урок по его ID',
    path: ['file'],
  });

export interface CatalogIssue {
  path: (string | number)[];
  message: string;
}

interface CatalogShape {
  modules: ReadonlyArray<{ id: string; order: number }>;
  lessons: ReadonlyArray<{
    id: string;
    moduleId: string;
    order: number;
    prerequisites: readonly string[];
  }>;
}

/**
 * Проверка ссылочной целостности каталога: уникальность ID,
 * существование moduleId и prerequisites, отсутствие циклов.
 */
export function findCatalogIssues(catalog: CatalogShape): CatalogIssue[] {
  const issues: CatalogIssue[] = [];

  const moduleIds = new Set<string>();
  const moduleOrders = new Set<number>();
  catalog.modules.forEach((module, index) => {
    if (moduleIds.has(module.id)) {
      issues.push({
        path: ['modules', index, 'id'],
        message: `Повторяющийся ID модуля «${module.id}»`,
      });
    }
    moduleIds.add(module.id);

    if (moduleOrders.has(module.order)) {
      issues.push({
        path: ['modules', index, 'order'],
        message: `Повторяющийся order=${module.order} у модуля «${module.id}»`,
      });
    }
    moduleOrders.add(module.order);
  });

  const lessonIds = new Set<string>();
  catalog.lessons.forEach((lesson, index) => {
    if (lessonIds.has(lesson.id)) {
      issues.push({
        path: ['lessons', index, 'id'],
        message: `Повторяющийся ID урока «${lesson.id}»`,
      });
    }
    lessonIds.add(lesson.id);
  });

  const ordersByModule = new Map<string, Set<number>>();
  catalog.lessons.forEach((lesson, index) => {
    if (!moduleIds.has(lesson.moduleId)) {
      issues.push({
        path: ['lessons', index, 'moduleId'],
        message: `Урок «${lesson.id}» ссылается на несуществующий модуль «${lesson.moduleId}»`,
      });
    }

    const orders = ordersByModule.get(lesson.moduleId) ?? new Set<number>();
    if (orders.has(lesson.order)) {
      issues.push({
        path: ['lessons', index, 'order'],
        message: `Повторяющийся order=${lesson.order} в модуле «${lesson.moduleId}»`,
      });
    }
    orders.add(lesson.order);
    ordersByModule.set(lesson.moduleId, orders);

    lesson.prerequisites.forEach((prereqId, prereqIndex) => {
      if (prereqId === lesson.id) {
        issues.push({
          path: ['lessons', index, 'prerequisites', prereqIndex],
          message: `Урок «${lesson.id}» не может зависеть сам от себя`,
        });
      } else if (!lessonIds.has(prereqId)) {
        issues.push({
          path: ['lessons', index, 'prerequisites', prereqIndex],
          message: `Урок «${lesson.id}» ссылается на несуществующий prerequisite «${prereqId}»`,
        });
      }
    });
  });

  // Поиск циклов в графе prerequisites (DFS с тремя цветами).
  const graph = new Map(
    catalog.lessons.map((lesson) => [lesson.id, lesson.prerequisites]),
  );
  const state = new Map<string, 'visiting' | 'done'>();
  const reportedCycles = new Set<string>();

  const visit = (id: string, stack: string[]): void => {
    const current = state.get(id);
    if (current === 'done') {
      return;
    }
    if (current === 'visiting') {
      const cycle = [...stack.slice(stack.indexOf(id)), id];
      const key = [...new Set(cycle)].sort().join(',');
      if (!reportedCycles.has(key)) {
        reportedCycles.add(key);
        issues.push({
          path: ['lessons'],
          message: `Циклическая зависимость prerequisites: ${cycle.join(' → ')}`,
        });
      }
      return;
    }
    state.set(id, 'visiting');
    for (const next of graph.get(id) ?? []) {
      if (graph.has(next) && next !== id) {
        visit(next, [...stack, id]);
      }
    }
    state.set(id, 'done');
  };

  for (const id of graph.keys()) {
    visit(id, []);
  }

  return issues;
}

export const CatalogSchema = z
  .object({
    version: z.number().int().positive(),
    modules: z.array(CatalogModuleSchema).min(1),
    lessons: z.array(CatalogLessonSchema),
  })
  .superRefine((catalog, ctx) => {
    for (const issue of findCatalogIssues(catalog)) {
      ctx.addIssue({ code: 'custom', message: issue.message, path: issue.path });
    }
  });

export type LessonKind = z.infer<typeof LessonKindSchema>;
export type LessonStatus = z.infer<typeof LessonStatusSchema>;
export type CatalogModule = z.infer<typeof CatalogModuleSchema>;
export type CatalogLesson = z.infer<typeof CatalogLessonSchema>;
export type Catalog = z.infer<typeof CatalogSchema>;
