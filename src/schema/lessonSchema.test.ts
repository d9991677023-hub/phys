import { describe, expect, it } from 'vitest';
import dynamicsInclinedJson from '../../public/lessons/dynamics-inclined-01.json';
import indexJson from '../../public/lessons/index.json';
import kinematicsFreeFallJson from '../../public/lessons/kinematics-free-fall-01.json';
import momentumJson from '../../public/lessons/momentum-conservation-01.json';
import newtonsJson from '../../public/lessons/newtons-second-law.json';
import projectileJson from '../../public/lessons/projectile-motion.json';
import uniformMotionJson from '../../public/lessons/uniform-motion.json';
import {
  FormulaBuilderCardSchema,
  IntuitionQuizCardSchema,
  LessonIndexSchema,
  LessonSchema,
} from './lessonSchema';

describe('lessonSchema', () => {
  it('validates public/lessons/index.json', () => {
    const parsed = LessonIndexSchema.safeParse(indexJson);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.lessons.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('validates all lesson JSON files and matches index card counts', () => {
    const indexParsed = LessonIndexSchema.parse(indexJson);
    const lessonsById = new Map([
      ['newtons-second-law', LessonSchema.parse(newtonsJson)],
      ['uniform-motion', LessonSchema.parse(uniformMotionJson)],
      ['projectile-motion', LessonSchema.parse(projectileJson)],
      ['kinematics-free-fall-01', LessonSchema.parse(kinematicsFreeFallJson)],
      ['dynamics-inclined-01', LessonSchema.parse(dynamicsInclinedJson)],
      ['momentum-conservation-01', LessonSchema.parse(momentumJson)],
    ]);

    for (const item of indexParsed.lessons) {
      const lesson = lessonsById.get(item.id);
      expect(lesson).toBeDefined();
      expect(lesson?.cards.length).toBe(item.cardCount);
    }
  });

  it('rejects intuition_quiz when correctOptionId does not match any option', () => {
    const result = IntuitionQuizCardSchema.safeParse({
      id: 'bad-quiz',
      type: 'intuition_quiz',
      title: 'Тест',
      question: 'Вопрос?',
      options: [
        { id: 'a', label: 'A', feedback: 'Feedback A' },
        { id: 'b', label: 'B', feedback: 'Feedback B' },
      ],
      correctOptionId: 'missing',
    });

    expect(result.success).toBe(false);
  });

  it('rejects invalid hex color and empty cards list', () => {
    const invalidColor = LessonSchema.safeParse({
      ...newtonsJson,
      symbols: {
        F: {
          name: 'Сила',
          unit: 'Н',
          color: 'not-a-color',
          hint: 'Подсказка',
        },
      },
    });
    expect(invalidColor.success).toBe(false);

    const emptyCards = LessonSchema.safeParse({
      ...newtonsJson,
      cards: [],
    });
    expect(emptyCards.success).toBe(false);
  });

  it('rejects formula_builder when validTokenSequences references missing token', () => {
    const result = FormulaBuilderCardSchema.safeParse({
      id: 'bad-builder',
      type: 'formula_builder',
      title: 'Тест',
      prompt: 'Собери',
      targetLeftLatex: 'v =',
      tokens: [
        { id: 's', latex: 's' },
        { id: 't', latex: 't' },
      ],
      validTokenSequences: [['s', 'missing']],
      hint: 'Подсказка',
    });

    expect(result.success).toBe(false);
  });
});
