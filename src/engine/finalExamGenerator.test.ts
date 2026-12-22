import { describe, expect, it } from 'vitest';
import type { Catalog } from '../schema/catalogSchema';
import { LessonSchema, type Lesson } from '../schema/lessonSchema';
import {
  buildFinalExamLesson,
  FINAL_EXAM_MODULES,
  type FinalExamModuleId,
} from './finalExamGenerator';

function makeLessonWithSymbolF(
  id: string,
  symbolName: string,
  symbolUnit: string,
  color: string,
): Lesson {
  return {
    id,
    title: `Lesson ${id}`,
    topic: 'Test',
    durationMinutes: 4,
    difficulty: 'basic',
    symbols: {
      F: {
        name: symbolName,
        unit: symbolUnit,
        color,
        hint: `Hint for ${symbolName}`,
        latex: 'F',
      },
      x: {
        name: 'X',
        unit: 'м',
        color: '#34d399',
        hint: 'X',
        latex: 'x',
      },
    },
    cards: [
      {
        id: `${id}-quiz`,
        type: 'intuition_quiz',
        title: `Quiz ${id}`,
        question: 'Q?',
        formula: '\\htmlClass{sym-F}{F} = \\htmlClass{sym-x}{x}',
        options: [
          { id: 'a', label: 'A', feedback: 'OK' },
          { id: 'b', label: 'B', feedback: 'NO' },
        ],
        correctOptionId: 'a',
      },
      {
        id: `${id}-builder`,
        type: 'formula_builder',
        title: `Builder ${id}`,
        prompt: 'Build',
        targetLeftLatex: '\\htmlClass{sym-F}{F} =',
        tokens: [
          { id: 'x', latex: '\\htmlClass{sym-x}{x}', symbolKey: 'x' },
          { id: 'y', latex: '2' },
        ],
        validTokenSequences: [['x']],
        hint: 'hint',
        variants: [
          {
            id: 'v1',
            prompt: 'Build F',
            targetLeftLatex: '\\htmlClass{sym-F}{F} =',
            tokens: [
              { id: 'x', latex: '\\htmlClass{sym-x}{x}', symbolKey: 'x' },
              { id: 'y', latex: '2' },
            ],
            validTokenSequences: [['x']],
            hint: 'hint',
          },
          {
            id: 'v2',
            prompt: 'Build x',
            targetLeftLatex: '\\htmlClass{sym-x}{x} =',
            tokens: [
              { id: 'f', latex: '\\htmlClass{sym-F}{F}', symbolKey: 'F' },
              { id: 'y', latex: '2' },
            ],
            validTokenSequences: [['f']],
            hint: 'hint',
          },
        ],
      },
      {
        id: `${id}-task-1`,
        type: 'parametric_task',
        title: `Task 1 ${id}`,
        prompt: 'Compute {{a}} + 1',
        params: [{ name: 'a', values: [1, 2] }],
        answerExpr: 'a + 1',
        tolerance: 0.1,
        precision: 0,
        unit: 'м',
        solutionSteps: [
          { text: 'Step', latex: '\\htmlClass{sym-F}{F} = {{answer}}' },
        ],
      },
      {
        id: `${id}-task-2`,
        type: 'parametric_task',
        title: `Task 2 ${id}`,
        prompt: 'Compute {{b}} * 2',
        params: [{ name: 'b', values: [2, 3] }],
        answerExpr: 'b * 2',
        tolerance: 0.1,
        precision: 0,
        unit: 'м',
      },
    ],
  };
}

describe('finalExamGenerator', () => {
  it('assembles 20 graded cards (4 per section), ignores demo/exam, prevents symbol collisions, and validates with LessonSchema', async () => {
    const catalog: Catalog = {
      version: 1,
      modules: [
        { id: 'mech', order: 1, title: 'Механика' },
        { id: 'mol', order: 2, title: 'Молекулярка' },
        { id: 'el', order: 3, title: 'Электростатика' },
        { id: 'opt', order: 4, title: 'Оптика' },
        { id: 'astro', order: 5, title: 'Астрономия' },
        { id: 'demo', order: 99, title: 'Демо' },
        { id: 'final', order: 6, title: 'Итог' },
      ],
      lessons: [
        ...FINAL_EXAM_MODULES.map((m, idx) => ({
          id: `${m}-01`,
          moduleId: m,
          order: idx + 1,
          kind: 'lesson' as const,
          status: 'available' as const,
          title: `Lesson ${m}`,
          estimatedMinutes: 4,
          sceneId: null,
          prerequisites: [],
          file: `${m}-01.json`,
        })),
        {
          id: 'mech-exam',
          moduleId: 'mech',
          order: 9,
          kind: 'exam',
          status: 'available',
          title: 'Mech Exam',
          estimatedMinutes: 8,
          sceneId: null,
          prerequisites: [],
          file: 'mech-exam.json',
        },
        {
          id: 'demo-01',
          moduleId: 'demo',
          order: 1,
          kind: 'lesson',
          status: 'available',
          title: 'Demo',
          estimatedMinutes: 4,
          sceneId: null,
          prerequisites: [],
          file: 'demo-01.json',
        },
        {
          id: 'final-cert',
          moduleId: 'final',
          order: 1,
          kind: 'final_exam',
          status: 'available',
          title: 'Самоаттестация',
          estimatedMinutes: 15,
          sceneId: null,
          prerequisites: [],
          file: null,
        },
      ],
    };

    const lessonsById: Record<string, Lesson> = {
      'mech-01': makeLessonWithSymbolF('mech-01', 'Сила', 'Н', '#fb7185'),
      'mol-01': makeLessonWithSymbolF('mol-01', 'Сила натяжения', 'Н', '#fbbf24'),
      'el-01': makeLessonWithSymbolF('el-01', 'Сила Кулона', 'Н', '#38bdf8'),
      'opt-01': makeLessonWithSymbolF('opt-01', 'Фокусное расстояние', 'см', '#c084fc'),
      'astro-01': makeLessonWithSymbolF('astro-01', 'Поток', 'Вт', '#34d399'),
    };

    const requestedIds: string[] = [];
    const { lesson, cardModuleMap } = await buildFinalExamLesson(
      catalog,
      async (id) => {
        requestedIds.push(id);
        const found = lessonsById[id];
        if (!found) {
          throw new Error(`Unexpected load: ${id}`);
        }
        return found;
      },
      { rng: () => 0.42 },
    );

    // Must ignore demo and exam lessons
    expect(requestedIds).not.toContain('demo-01');
    expect(requestedIds).not.toContain('mech-exam');

    // Must pass LessonSchema strictly
    expect(() => LessonSchema.parse(lesson)).not.toThrow();

    // 1 intro concept + 20 graded cards
    expect(lesson.cards).toHaveLength(21);
    expect(lesson.cards[0]?.type).toBe('concept');
    const graded = lesson.cards.slice(1);
    expect(graded).toHaveLength(20);

    // Exactly 4 cards per each of the 5 modules
    const counts: Record<FinalExamModuleId, number> = {
      mech: 0,
      mol: 0,
      el: 0,
      opt: 0,
      astro: 0,
    };
    for (const card of graded) {
      const mod = cardModuleMap[card.id];
      expect(mod).toBeDefined();
      counts[mod!] += 1;
    }
    expect(counts).toEqual({ mech: 4, mol: 4, el: 4, opt: 4, astro: 4 });

    // Symbol isolation: force F (mech) and focal length F (opt) do not overwrite each other
    expect(lesson.symbols['mech-01__F']?.name).toBe('Сила');
    expect(lesson.symbols['opt-01__F']?.name).toBe('Фокусное расстояние');
    expect(lesson.symbols['opt-01__F']?.unit).toBe('см');

    const mechQuiz = graded.find((c) => c.id === 'mech-01__mech-01-quiz');
    expect(mechQuiz && mechQuiz.type === 'intuition_quiz' && mechQuiz.formula).toContain(
      'sym-mech-01__F',
    );
    const optQuiz = graded.find((c) => c.id === 'opt-01__opt-01-quiz');
    expect(optQuiz && optQuiz.type === 'intuition_quiz' && optQuiz.formula).toContain(
      'sym-opt-01__F',
    );
  });
});