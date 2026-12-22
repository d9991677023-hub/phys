import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import indexJson from '../../public/lessons/index.json';
import { computeLiveOutputs, evaluateBooleanExpr } from '../engine/expr';
import { checkTaskAnswer, generateTaskInstance } from '../engine/taskGenerator';
import { getSimScene } from '../sims/registry';
import { CatalogSchema, type CatalogLesson } from './catalogSchema';
import { LessonSchema, type Lesson } from './lessonSchema';

/**
 * Все JSON из public/lessons подгружаются через import.meta.glob,
 * но валидируются только уроки каталога со status="available" и file !== null —
 * заглушки "coming_soon" не должны валить сборку.
 */
const LESSONS_DIR = '../../public/lessons/';
const LESSON_FILES_RAW = import.meta.glob<unknown>('../../public/lessons/*.json', {
  eager: true,
  import: 'default',
});
const RAW_BY_FILE = new Map(
  Object.entries(LESSON_FILES_RAW).map(([key, value]) => [
    key.slice(LESSONS_DIR.length),
    value,
  ]),
);

const catalogResult = CatalogSchema.safeParse(indexJson);
const catalog = catalogResult.success ? catalogResult.data : null;
const PLAYABLE_LESSONS: CatalogLesson[] = (catalog?.lessons ?? []).filter(
  (lesson) => lesson.status === 'available' && lesson.file !== null,
);

const SYM_CLASS_REGEX = /\\htmlClass\{sym-([a-zA-Z0-9_-]+)\}/g;
const FUZZ_ITERATIONS = 50;

function extractSymKeysFromLatex(latex: string): string[] {
  const keys: string[] = [];
  for (const match of latex.matchAll(SYM_CLASS_REGEX)) {
    if (match[1]) {
      keys.push(match[1]);
    }
  }
  return keys;
}

function loadLesson(item: CatalogLesson): Lesson {
  const file = item.file;
  if (file === null) {
    throw new Error(`Lesson ${item.id}: file is null`);
  }
  const raw = RAW_BY_FILE.get(file);
  if (raw === undefined) {
    throw new Error(`Lesson ${item.id}: file public/lessons/${file} not found`);
  }
  const parsed = LessonSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Lesson ${item.id} (${file}) failed LessonSchema:\n${z.prettifyError(parsed.error)}`,
    );
  }
  return parsed.data;
}

describe('lessons.validation: catalog index.json', () => {
  it('matches CatalogSchema', () => {
    expect(
      catalogResult.success,
      catalogResult.success ? '' : z.prettifyError(catalogResult.error),
    ).toBe(true);
    expect(catalog?.version).toBeGreaterThanOrEqual(1);
    expect(catalog?.modules.length).toBeGreaterThan(0);
  });

  it('every moduleId and prerequisite references an existing ID', () => {
    const moduleIds = new Set(catalog!.modules.map((module) => module.id));
    const lessonIds = new Set(catalog!.lessons.map((lesson) => lesson.id));

    expect(moduleIds.size, 'module IDs must be unique').toBe(catalog!.modules.length);
    expect(lessonIds.size, 'lesson IDs must be unique').toBe(catalog!.lessons.length);

    for (const lesson of catalog!.lessons) {
      expect(
        moduleIds.has(lesson.moduleId),
        `Lesson ${lesson.id}: unknown moduleId "${lesson.moduleId}"`,
      ).toBe(true);

      for (const prereq of lesson.prerequisites) {
        expect(
          lessonIds.has(prereq),
          `Lesson ${lesson.id}: unknown prerequisite "${prereq}"`,
        ).toBe(true);
        expect(prereq, `Lesson ${lesson.id}: self-prerequisite`).not.toBe(lesson.id);
      }
    }
  });

  it('every available lesson has a JSON file; every lesson JSON is listed in the catalog', () => {
    expect(PLAYABLE_LESSONS.length).toBeGreaterThan(0);

    for (const lesson of catalog!.lessons) {
      if (lesson.status === 'available' && lesson.kind !== 'final_exam') {
        expect(lesson.file, `Lesson ${lesson.id}: available without file`).not.toBeNull();
      }
    }

    for (const lesson of PLAYABLE_LESSONS) {
      expect(
        RAW_BY_FILE.has(lesson.file!),
        `Lesson ${lesson.id}: public/lessons/${lesson.file} is missing`,
      ).toBe(true);
    }

    // Ни один готовый JSON-урок не должен «потеряться» из каталога.
    const referencedFiles = new Set(
      catalog!.lessons.flatMap((lesson) => (lesson.file ? [lesson.file] : [])),
    );
    for (const file of RAW_BY_FILE.keys()) {
      if (file === 'index.json') {
        continue;
      }
      expect(
        referencedFiles.has(file),
        `public/lessons/${file} is not referenced by index.json`,
      ).toBe(true);
    }
  });
});

describe('lessons.validation: available lessons', () => {
  for (const item of PLAYABLE_LESSONS) {
    it(`${item.id}: LessonSchema, symbols, sceneId and sim expressions`, () => {
      const lesson = loadLesson(item);

      expect(lesson.id, `${item.file}: id must match catalog id`).toBe(item.id);

      if (item.sceneId !== null) {
        expect(
          getSimScene(item.sceneId),
          `Lesson ${item.id}: catalog sceneId "${item.sceneId}" is not registered`,
        ).not.toBeNull();
      }

      if (item.kind === 'lesson') {
        const cardTypes = new Set(lesson.cards.map((card) => card.type));
        for (const required of [
          'concept',
          'intuition_quiz',
          'interactive_sim',
          'formula_builder',
          'parametric_task',
        ] as const) {
          expect(cardTypes.has(required), `${lesson.id}: missing ${required}`).toBe(
            true,
          );
        }
      }

      const definedSymbolKeys = new Set(Object.keys(lesson.symbols));

      for (const card of lesson.cards) {
        const latexSnippets: string[] = [];

        if (card.type === 'concept' && card.formula) {
          latexSnippets.push(card.formula);
        } else if (card.type === 'intuition_quiz' && card.formula) {
          latexSnippets.push(card.formula);
        } else if (card.type === 'formula_builder') {
          expect(
            card.variants && card.variants.length >= 2,
            `Lesson ${lesson.id}, card ${card.id}: builder should have >= 2 variable variants`,
          ).toBe(true);
          latexSnippets.push(card.targetLeftLatex);
          for (const token of card.tokens) {
            latexSnippets.push(token.latex);
          }
          for (const variant of card.variants ?? []) {
            latexSnippets.push(variant.targetLeftLatex);
            for (const token of variant.tokens) {
              latexSnippets.push(token.latex);
            }
          }
        } else if (card.type === 'parametric_task' && card.solutionSteps) {
          for (const step of card.solutionSteps) {
            if (step.latex) {
              latexSnippets.push(step.latex);
            }
          }
        }

        for (const snippet of latexSnippets) {
          for (const symKey of extractSymKeysFromLatex(snippet)) {
            expect(
              definedSymbolKeys.has(symKey),
              `Lesson ${lesson.id}, card ${card.id}: missing symbol "${symKey}"`,
            ).toBe(true);
          }
        }

        if (card.type === 'interactive_sim') {
          expect(
            card.sceneId,
            `Lesson ${lesson.id}, card ${card.id}: missing sceneId`,
          ).toBeTruthy();
          expect(getSimScene(card.sceneId)).not.toBeNull();

          const baseScope: Record<string, number> = {
            g: 9.81,
            ...(card.initialParams ?? {}),
          };
          for (const control of card.controls ?? []) {
            baseScope[control.id] = control.default;
          }

          let evalScope = baseScope;
          if (card.liveOutputs) {
            const { scope, items } = computeLiveOutputs(card.liveOutputs, baseScope);
            evalScope = scope;
            for (const out of items) {
              expect(
                Number.isFinite(out.value),
                `Lesson ${lesson.id}, card ${card.id}, liveOutput ${out.id} produced non-finite value`,
              ).toBe(true);
            }
          }

          if (card.goal) {
            const goalResult = evaluateBooleanExpr(card.goal.expr, evalScope);
            expect(typeof goalResult).toBe('boolean');
          }
        }
      }
    });

    it(`${item.id}: ${FUZZ_ITERATIONS}-iteration fuzz test for every parametric_task`, () => {
      const lesson = loadLesson(item);

      for (const card of lesson.cards) {
        if (card.type !== 'parametric_task' || !card.answerExpr) {
          continue;
        }

        let previousParams: Record<string, number> | undefined;

        for (let i = 0; i < FUZZ_ITERATIONS; i += 1) {
          const instance = generateTaskInstance(card, { previousParams });
          previousParams = instance.params;

          expect(
            Number.isFinite(instance.expectedAnswer),
            `Lesson ${lesson.id}, card ${card.id}, iter ${i}: non-finite answer`,
          ).toBe(true);

          for (const [key, value] of Object.entries(instance.scope)) {
            expect(
              Number.isFinite(value),
              `Lesson ${lesson.id}, card ${card.id}, iter ${i}: scope.${key} is not finite`,
            ).toBe(true);
          }

          expect(instance.promptText).not.toMatch(/\{\{.*?\}\}/);
          for (const step of instance.solutionSteps) {
            expect(step.text).not.toMatch(/\{\{.*?\}\}/);
            if (step.latex) {
              expect(step.latex).not.toMatch(/\{\{.*?\}\}/);
            }
          }

          const check = checkTaskAnswer(instance.formattedExpectedAnswer, instance, card);
          expect(
            check.status,
            `Lesson ${lesson.id}, card ${card.id}, iter ${i}: formatted answer "${instance.formattedExpectedAnswer}" failed check`,
          ).toBe('correct');
        }
      }
    });
  }
});
