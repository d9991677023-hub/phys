import { get, set } from 'idb-keyval';
import { z } from 'zod';

export const PROGRESS_STORAGE_KEY = 'phys-pwa-progress-v1';
export const LEITNER_INTERVAL_DAYS = [1, 3, 7, 14] as const;

export const LessonProgressStatusSchema = z.enum(['not_started', 'completed']);

export const LessonProgressEntrySchema = z.object({
  lessonId: z.string().min(1),
  status: LessonProgressStatusSchema,
  lastCompletedAt: z.string().nullable(),
  bestAccuracy: z.number().min(0).max(100).optional(),
  completedCount: z.number().int().nonnegative(),
});

export const SrsCardTypeSchema = z.enum([
  'intuition_quiz',
  'formula_builder',
  'parametric_task',
]);

export const SrsCardEntrySchema = z.object({
  cardId: z.string().min(1),
  lessonId: z.string().min(1),
  cardType: SrsCardTypeSchema,
  box: z.number().int().min(0).max(LEITNER_INTERVAL_DAYS.length - 1),
  nextReviewAt: z.string().min(1),
  lastReviewedAt: z.string().min(1),
  mistakeCount: z.number().int().nonnegative(),
  successCount: z.number().int().nonnegative(),
});

export const ProgressDataSchema = z.object({
  version: z.literal(1),
  updatedAt: z.string().min(1),
  lessons: z.record(z.string(), LessonProgressEntrySchema),
  srsQueue: z.record(z.string(), SrsCardEntrySchema),
});

export type LessonProgressStatus = z.infer<typeof LessonProgressStatusSchema>;
export type LessonProgressEntry = z.infer<typeof LessonProgressEntrySchema>;
export type SrsCardType = z.infer<typeof SrsCardTypeSchema>;
export type SrsCardEntry = z.infer<typeof SrsCardEntrySchema>;
export type ProgressData = z.infer<typeof ProgressDataSchema>;

let memoryFallbackStore: ProgressData | null = null;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export function resetMemoryProgressForTests(): void {
  memoryFallbackStore = null;
}

export function createEmptyProgress(now: Date = new Date()): ProgressData {
  return {
    version: 1,
    updatedAt: now.toISOString(),
    lessons: {},
    srsQueue: {},
  };
}

export function addDaysIso(baseDate: Date, days: number): string {
  const next = new Date(baseDate.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString();
}

export interface CardReviewInput {
  cardId: string;
  lessonId: string;
  cardType: SrsCardType;
  isCorrect: boolean;
  now?: Date;
}

export function computeNextLeitnerState(
  existing: SrsCardEntry | undefined,
  input: CardReviewInput,
): SrsCardEntry | null {
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();

  if (!existing && input.isCorrect) {
    return null;
  }

  if (!input.isCorrect) {
    const intervalDays = LEITNER_INTERVAL_DAYS[0];
    return {
      cardId: input.cardId,
      lessonId: input.lessonId,
      cardType: input.cardType,
      box: 0,
      nextReviewAt: addDaysIso(now, intervalDays),
      lastReviewedAt: nowIso,
      mistakeCount: (existing?.mistakeCount ?? 0) + 1,
      successCount: existing?.successCount ?? 0,
    };
  }

  const nextBox = Math.min(
    (existing?.box ?? 0) + 1,
    LEITNER_INTERVAL_DAYS.length - 1,
  );
  const intervalDays = LEITNER_INTERVAL_DAYS[nextBox]!;

  return {
    cardId: input.cardId,
    lessonId: input.lessonId,
    cardType: input.cardType,
    box: nextBox,
    nextReviewAt: addDaysIso(now, intervalDays),
    lastReviewedAt: nowIso,
    mistakeCount: existing?.mistakeCount ?? 0,
    successCount: (existing?.successCount ?? 0) + 1,
  };
}

export function getDueSrsCards(
  progress: ProgressData,
  now: Date = new Date(),
): SrsCardEntry[] {
  const nowMs = now.getTime();

  return Object.values(progress.srsQueue)
    .filter((entry) => {
      const dueMs = Date.parse(entry.nextReviewAt);
      return Number.isFinite(dueMs) && dueMs <= nowMs;
    })
    .sort((a, b) => Date.parse(a.nextReviewAt) - Date.parse(b.nextReviewAt));
}

export function getLessonProgress(
  progress: ProgressData,
  lessonId: string,
): LessonProgressEntry {
  return (
    progress.lessons[lessonId] ?? {
      lessonId,
      status: 'not_started',
      lastCompletedAt: null,
      completedCount: 0,
    }
  );
}

export async function loadProgress(): Promise<ProgressData> {
  try {
    const raw: unknown = hasIndexedDb()
      ? await get(PROGRESS_STORAGE_KEY)
      : memoryFallbackStore;

    if (!raw) {
      return createEmptyProgress();
    }

    const parsed = ProgressDataSchema.safeParse(raw);
    return parsed.success ? parsed.data : createEmptyProgress();
  } catch {
    return memoryFallbackStore ?? createEmptyProgress();
  }
}

export async function saveProgress(progress: ProgressData): Promise<ProgressData> {
  const validated = ProgressDataSchema.parse(progress);
  if (hasIndexedDb()) {
    await set(PROGRESS_STORAGE_KEY, validated);
  } else {
    memoryFallbackStore = validated;
  }
  return validated;
}

export async function markLessonCompleted(
  lessonId: string,
  accuracyPercent: number,
  now: Date = new Date(),
): Promise<ProgressData> {
  const current = await loadProgress();
  const prev = current.lessons[lessonId];
  const clampedAccuracy = Math.max(0, Math.min(100, Math.round(accuracyPercent)));

  const nextEntry: LessonProgressEntry = {
    lessonId,
    status: 'completed',
    lastCompletedAt: now.toISOString(),
    bestAccuracy:
      prev?.bestAccuracy !== undefined
        ? Math.max(prev.bestAccuracy, clampedAccuracy)
        : clampedAccuracy,
    completedCount: (prev?.completedCount ?? 0) + 1,
  };

  return saveProgress({
    ...current,
    updatedAt: now.toISOString(),
    lessons: {
      ...current.lessons,
      [lessonId]: nextEntry,
    },
  });
}

export function makeSrsKey(lessonId: string, cardId: string): string {
  return `${lessonId}::${cardId}`;
}

export async function recordCardReview(
  input: CardReviewInput,
): Promise<ProgressData> {
  const now = input.now ?? new Date();
  const current = await loadProgress();
  const key = makeSrsKey(input.lessonId, input.cardId);
  const existing = current.srsQueue[key] ?? current.srsQueue[input.cardId];
  const nextEntry = computeNextLeitnerState(existing, { ...input, now });

  if (!nextEntry) {
    return current;
  }

  const nextQueue = { ...current.srsQueue, [key]: nextEntry };
  if (key !== input.cardId && input.cardId in nextQueue) {
    delete nextQueue[input.cardId];
  }

  return saveProgress({
    ...current,
    updatedAt: now.toISOString(),
    srsQueue: nextQueue,
  });
}

export function serializeProgressJson(progress: ProgressData): string {
  const validated = ProgressDataSchema.parse(progress);
  return JSON.stringify(validated, null, 2);
}

export function parseProgressJson(rawText: string): ProgressData {
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    throw new Error('Файл не является корректным JSON.');
  }

  const parsed = ProgressDataSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error('Формат файла прогресса не прошёл проверку схемы.');
  }

  return parsed.data;
}

export async function exportProgressJson(): Promise<string> {
  const progress = await loadProgress();
  const json = serializeProgressJson(progress);

  if (
    typeof document !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = progress.updatedAt.slice(0, 10);
    link.href = url;
    link.download = `physics-progress-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return json;
}

export async function importProgressJson(
  file: Pick<File, 'text'>,
): Promise<ProgressData> {
  const text = await file.text();
  const parsed = parseProgressJson(text);
  return saveProgress(parsed);
}
