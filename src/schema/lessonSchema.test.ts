import { describe, expect, it } from 'vitest';
import dynamicsInclinedJson from '../../public/lessons/dynamics-inclined-01.json';
import kinematicsFreeFallJson from '../../public/lessons/kinematics-free-fall-01.json';
import momentumJson from '../../public/lessons/momentum-conservation-01.json';
import newtonsJson from '../../public/lessons/newtons-second-law.json';
import projectileJson from '../../public/lessons/projectile-motion.json';
import uniformMotionJson from '../../public/lessons/uniform-motion.json';
import {
  FormulaBuilderCardSchema,
  IntuitionQuizCardSchema,
  LessonSchema,
} from './lessonSchema';

describe('lessonSchema', () => {
  it('validates all existing lesson JSON files', () => {
    const lessons = [
      newtonsJson,
      uniformMotionJson,
      projectileJson,
      kinematicsFreeFallJson,
      dynamicsInclinedJson,
      momentumJson,
    ];

    for (const raw of lessons) {
      const parsed = LessonSchema.safeParse(raw);
      expect(parsed.success, `${raw.id} should match LessonSchema`).toBe(true);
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
