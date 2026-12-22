import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addDaysIso,
  computeNextLeitnerState,
  exportProgressJson,
  getDueSrsCards,
  importProgressJson,
  LEITNER_INTERVAL_DAYS,
  loadProgress,
  makeSrsKey,
  markLessonCompleted,
  parseProgressJson,
  recordCardReview,
  resetMemoryProgressForTests,
} from './progressStore';

describe('progressStore and Leitner SRS', () => {
  beforeEach(() => {
    resetMemoryProgressForTests();
  });

  it('progresses Leitner intervals 1 -> 3 -> 7 -> 14 days and resets to 1 day on mistake', () => {
    const base = new Date('2026-12-01T10:00:00.000Z');
    const meta = {
      cardId: 'card-1',
      lessonId: 'lesson-1',
      cardType: 'intuition_quiz' as const,
    };

    // Correct answer for unseen card does not queue it
    expect(
      computeNextLeitnerState(undefined, { ...meta, isCorrect: true, now: base }),
    ).toBeNull();

    // Mistake queues card in box 0 (+1 day)
    const afterMistake = computeNextLeitnerState(undefined, {
      ...meta,
      isCorrect: false,
      now: base,
    })!;
    expect(afterMistake.box).toBe(0);
    expect(afterMistake.nextReviewAt).toBe(addDaysIso(base, LEITNER_INTERVAL_DAYS[0]));
    expect(afterMistake.mistakeCount).toBe(1);

    // 1st correct -> box 1 (+3 days)
    const afterCorrect1 = computeNextLeitnerState(afterMistake, {
      ...meta,
      isCorrect: true,
      now: base,
    })!;
    expect(afterCorrect1.box).toBe(1);
    expect(afterCorrect1.nextReviewAt).toBe(addDaysIso(base, 3));

    // 2nd correct -> box 2 (+7 days)
    const afterCorrect2 = computeNextLeitnerState(afterCorrect1, {
      ...meta,
      isCorrect: true,
      now: base,
    })!;
    expect(afterCorrect2.box).toBe(2);
    expect(afterCorrect2.nextReviewAt).toBe(addDaysIso(base, 7));

    // 3rd correct -> box 3 (+14 days)
    const afterCorrect3 = computeNextLeitnerState(afterCorrect2, {
      ...meta,
      isCorrect: true,
      now: base,
    })!;
    expect(afterCorrect3.box).toBe(3);
    expect(afterCorrect3.nextReviewAt).toBe(addDaysIso(base, 14));

    // 4th correct stays capped at box 3 (+14 days)
    const afterCorrect4 = computeNextLeitnerState(afterCorrect3, {
      ...meta,
      isCorrect: true,
      now: base,
    })!;
    expect(afterCorrect4.box).toBe(3);
    expect(afterCorrect4.nextReviewAt).toBe(addDaysIso(base, 14));

    // Another mistake resets back to box 0 (+1 day)
    const afterReset = computeNextLeitnerState(afterCorrect4, {
      ...meta,
      isCorrect: false,
      now: base,
    })!;
    expect(afterReset.box).toBe(0);
    expect(afterReset.nextReviewAt).toBe(addDaysIso(base, 1));
    expect(afterReset.mistakeCount).toBe(2);
  });

  it('tracks completed lessons, due SRS cards, and supports export/import with Zod validation', async () => {
    const day0 = new Date('2026-12-01T08:00:00.000Z');
    const day2 = new Date('2026-12-03T08:00:00.000Z');

    await markLessonCompleted('uniform-motion', 67, day0);
    await markLessonCompleted('uniform-motion', 100, day2);

    await recordCardReview({
      cardId: 'um-quiz-1',
      lessonId: 'uniform-motion',
      cardType: 'intuition_quiz',
      isCorrect: false,
      now: day0,
    });

    const loaded = await loadProgress();
    expect(loaded.lessons['uniform-motion']?.status).toBe('completed');
    expect(loaded.lessons['uniform-motion']?.bestAccuracy).toBe(100);
    expect(loaded.lessons['uniform-motion']?.completedCount).toBe(2);

    expect(getDueSrsCards(loaded, day0)).toHaveLength(0);
    expect(getDueSrsCards(loaded, day2).map((c) => c.cardId)).toEqual(['um-quiz-1']);

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    const exported = await exportProgressJson();
    clickSpy.mockRestore();
    resetMemoryProgressForTests();
    expect((await loadProgress()).lessons).toEqual({});

    const restored = await importProgressJson({
      text: async () => exported,
    });
    expect(restored.lessons['uniform-motion']?.status).toBe('completed');
    expect(restored.srsQueue[makeSrsKey('uniform-motion', 'um-quiz-1')]?.mistakeCount).toBe(1);

    // Same cardId across different lessons does not collide
    await recordCardReview({
      cardId: 'shared-quiz-1',
      lessonId: 'lesson-a',
      cardType: 'intuition_quiz',
      isCorrect: false,
      now: day0,
    });
    await recordCardReview({
      cardId: 'shared-quiz-1',
      lessonId: 'lesson-b',
      cardType: 'intuition_quiz',
      isCorrect: false,
      now: day2,
    });
    const afterCollisionCheck = await loadProgress();
    expect(afterCollisionCheck.srsQueue[makeSrsKey('lesson-a', 'shared-quiz-1')]?.lessonId).toBe('lesson-a');
    expect(afterCollisionCheck.srsQueue[makeSrsKey('lesson-b', 'shared-quiz-1')]?.lessonId).toBe('lesson-b');
    expect(getDueSrsCards(afterCollisionCheck, day2).map((c) => c.lessonId)).toContain('lesson-a');
    expect(getDueSrsCards(afterCollisionCheck, day2).map((c) => c.lessonId)).not.toContain('lesson-b');

    // Invalid JSON or schema is rejected
    expect(() => parseProgressJson('{not json')).toThrow();
    expect(() => parseProgressJson('{"version":99}')).toThrow();
  });
});
