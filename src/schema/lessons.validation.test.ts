import { describe, expect, it } from 'vitest';
import dynamicsInclinedJson from '../../public/lessons/dynamics-inclined-01.json';
import indexJson from '../../public/lessons/index.json';
import kinematicsFreeFallJson from '../../public/lessons/kinematics-free-fall-01.json';
import momentumJson from '../../public/lessons/momentum-conservation-01.json';
import newtonsJson from '../../public/lessons/newtons-second-law.json';
import projectileJson from '../../public/lessons/projectile-motion.json';
import uniformMotionJson from '../../public/lessons/uniform-motion.json';
import { computeLiveOutputs, evaluateBooleanExpr } from '../engine/expr';
import { checkTaskAnswer, generateTaskInstance } from '../engine/taskGenerator';
import { getSimScene } from '../sims/registry';
import { LessonIndexSchema, LessonSchema } from './lessonSchema';

const ALL_LESSONS_RAW = [
  newtonsJson,
  uniformMotionJson,
  projectileJson,
  kinematicsFreeFallJson,
  dynamicsInclinedJson,
  momentumJson,
];

const SYM_CLASS_REGEX = /\\htmlClass\{sym-([a-zA-Z0-9_-]+)\}/g;

function extractSymKeysFromLatex(latex: string): string[] {
  const keys: string[] = [];
  for (const match of latex.matchAll(SYM_CLASS_REGEX)) {
    if (match[1]) {
      keys.push(match[1]);
    }
  }
  return keys;
}

describe('lessons.validation', () => {
  it('validates index.json, every lesson schema, symbols, sceneId, and sim expressions', () => {
    const indexParsed = LessonIndexSchema.parse(indexJson);
    const lessonMap = new Map(
      ALL_LESSONS_RAW.map((raw) => {
        const parsed = LessonSchema.parse(raw);
        return [parsed.id, parsed];
      }),
    );

    expect(lessonMap.size).toBe(indexParsed.lessons.length);

    for (const item of indexParsed.lessons) {
      const lesson = lessonMap.get(item.id);
      expect(lesson).toBeDefined();
      expect(lesson?.cards.length).toBe(item.cardCount);
      expect(lesson?.durationMinutes).toBe(item.durationMinutes);

      // Every lesson must be complete across core card types
      const cardTypes = new Set(lesson!.cards.map((c) => c.type));
      expect(cardTypes.has('concept'), `${lesson!.id}: missing concept`).toBe(true);
      expect(
        cardTypes.has('intuition_quiz'),
        `${lesson!.id}: missing intuition_quiz`,
      ).toBe(true);
      expect(
        cardTypes.has('interactive_sim'),
        `${lesson!.id}: missing interactive_sim`,
      ).toBe(true);
      expect(
        cardTypes.has('formula_builder'),
        `${lesson!.id}: missing formula_builder`,
      ).toBe(true);
      expect(
        cardTypes.has('parametric_task'),
        `${lesson!.id}: missing parametric_task`,
      ).toBe(true);

      const definedSymbolKeys = new Set(Object.keys(lesson!.symbols));

      for (const card of lesson!.cards) {
        const latexSnippets: string[] = [];

        if (card.type === 'concept' && card.formula) {
          latexSnippets.push(card.formula);
        } else if (card.type === 'intuition_quiz' && card.formula) {
          latexSnippets.push(card.formula);
        } else if (card.type === 'formula_builder') {
          expect(
            card.variants && card.variants.length >= 2,
            `Lesson ${lesson!.id}, card ${card.id}: builder should have >= 2 variable variants`,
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
              `Lesson ${lesson!.id}, card ${card.id}: missing symbol "${symKey}"`,
            ).toBe(true);
          }
        }

        if (card.type === 'interactive_sim') {
          expect(
            card.sceneId,
            `Lesson ${lesson!.id}, card ${card.id}: missing sceneId`,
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
            const { scope, items } = computeLiveOutputs(
              card.liveOutputs,
              baseScope,
            );
            evalScope = scope;
            for (const out of items) {
              expect(
                Number.isFinite(out.value),
                `Lesson ${lesson!.id}, card ${card.id}, liveOutput ${out.id} produced non-finite value`,
              ).toBe(true);
            }
          }

          if (card.goal) {
            const goalResult = evaluateBooleanExpr(card.goal.expr, evalScope);
            expect(typeof goalResult).toBe('boolean');
          }
        }
      }
    }
  });

  it('passes 50-iteration fuzz test for every parametric_task generator', () => {
    const FUZZ_ITERATIONS = 50;

    for (const raw of ALL_LESSONS_RAW) {
      const lesson = LessonSchema.parse(raw);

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

          const check = checkTaskAnswer(
            instance.formattedExpectedAnswer,
            instance,
            card,
          );
          expect(
            check.status,
            `Lesson ${lesson.id}, card ${card.id}, iter ${i}: formatted answer "${instance.formattedExpectedAnswer}" failed check`,
          ).toBe('correct');
        }
      }
    }
  });
});
