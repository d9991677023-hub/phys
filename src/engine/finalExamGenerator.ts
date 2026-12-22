import type { Catalog } from '../schema/catalogSchema';
import {
  LessonSchema,
  type FormulaBuilderCardData,
  type FormulaBuilderVariant,
  type Lesson,
  type LessonCard,
  type SymbolDef,
} from '../schema/lessonSchema';

export const FINAL_EXAM_MODULES = ['mech', 'mol', 'el', 'opt', 'astro'] as const;
export type FinalExamModuleId = (typeof FINAL_EXAM_MODULES)[number];

export const FINAL_EXAM_MODULE_LABELS: Record<FinalExamModuleId, string> = {
  mech: 'Механика',
  mol: 'Молекулярка',
  el: 'Электростатика',
  opt: 'Оптика',
  astro: 'Астрономия',
};

export const CARDS_PER_MODULE = 4;

export interface FinalExamResult {
  lesson: Lesson;
  cardModuleMap: Record<string, FinalExamModuleId>;
}

export interface BuildFinalExamOptions {
  rng?: () => number;
  cardsPerModule?: number;
}

const SYM_CLASS_REGEX = /\\htmlClass\{sym-([a-zA-Z0-9_-]+)\}/g;

function sanitizePrefix(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function makeNamespacedKey(lessonId: string, symKey: string): string {
  return `${sanitizePrefix(lessonId)}__${symKey}`;
}

function rewriteLatexSymbols(latex: string, lessonId: string): string {
  return latex.replace(SYM_CLASS_REGEX, (_match, rawKey: string) => {
    return `\\htmlClass{sym-${makeNamespacedKey(lessonId, rawKey)}}`;
  });
}

function shuffleArray<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function isGradableExamCard(card: LessonCard): boolean {
  if (card.type === 'intuition_quiz' || card.type === 'formula_builder') {
    return true;
  }
  return card.type === 'parametric_task' && Boolean(card.answerExpr);
}

function rewriteBuilderVariant(
  variant: FormulaBuilderVariant,
  lessonId: string,
): FormulaBuilderVariant {
  return {
    ...variant,
    targetLeftLatex: rewriteLatexSymbols(variant.targetLeftLatex, lessonId),
    tokens: variant.tokens.map((token) => ({
      ...token,
      latex: rewriteLatexSymbols(token.latex, lessonId),
      symbolKey: token.symbolKey
        ? makeNamespacedKey(lessonId, token.symbolKey)
        : undefined,
    })),
  };
}

function cloneAndNamespaceCard(
  card: LessonCard,
  lessonId: string,
): LessonCard {
  const newCardId = `${sanitizePrefix(lessonId)}__${card.id}`;

  if (card.type === 'intuition_quiz') {
    return {
      ...card,
      id: newCardId,
      formula: card.formula ? rewriteLatexSymbols(card.formula, lessonId) : undefined,
    };
  }

  if (card.type === 'formula_builder') {
    const rewritten: FormulaBuilderCardData = {
      ...card,
      id: newCardId,
      targetLeftLatex: rewriteLatexSymbols(card.targetLeftLatex, lessonId),
      tokens: card.tokens.map((token) => ({
        ...token,
        latex: rewriteLatexSymbols(token.latex, lessonId),
        symbolKey: token.symbolKey
          ? makeNamespacedKey(lessonId, token.symbolKey)
          : undefined,
      })),
      variants: card.variants?.map((variant) =>
        rewriteBuilderVariant(variant, lessonId),
      ),
    };
    return rewritten;
  }

  if (card.type === 'parametric_task') {
    return {
      ...card,
      id: newCardId,
      solutionSteps: card.solutionSteps?.map((step) => ({
        ...step,
        latex: step.latex ? rewriteLatexSymbols(step.latex, lessonId) : undefined,
      })),
    };
  }

  return {
    ...card,
    id: newCardId,
  };
}

interface CandidateCard {
  lessonId: string;
  card: LessonCard;
  symbols: Record<string, SymbolDef>;
}

function selectModuleCards(
  lessons: Lesson[],
  targetCount: number,
  rng: () => number,
): CandidateCard[] {
  const pool: CandidateCard[] = [];
  for (const lesson of lessons) {
    for (const card of lesson.cards) {
      if (isGradableExamCard(card)) {
        pool.push({
          lessonId: lesson.id,
          card,
          symbols: lesson.symbols,
        });
      }
    }
  }

  const shuffled = shuffleArray(pool, rng);
  const chosen: CandidateCard[] = [];
  const usedKeys = new Set<string>();
  const usedLessons = new Set<string>();
  const usedTypes = new Set<string>();

  const candidateKey = (c: CandidateCard) => `${c.lessonId}__${c.card.id}`;

  // Pass 1: maximize diversity of both lessons and card types
  for (const item of shuffled) {
    if (chosen.length >= targetCount) break;
    if (usedLessons.has(item.lessonId) || usedTypes.has(item.card.type)) continue;
    chosen.push(item);
    usedKeys.add(candidateKey(item));
    usedLessons.add(item.lessonId);
    usedTypes.add(item.card.type);
  }

  // Pass 2: prefer lessons not yet picked
  for (const item of shuffled) {
    if (chosen.length >= targetCount) break;
    const key = candidateKey(item);
    if (usedKeys.has(key) || usedLessons.has(item.lessonId)) continue;
    chosen.push(item);
    usedKeys.add(key);
    usedLessons.add(item.lessonId);
  }

  // Pass 3: fill remaining slots from any unused card
  for (const item of shuffled) {
    if (chosen.length >= targetCount) break;
    const key = candidateKey(item);
    if (usedKeys.has(key)) continue;
    chosen.push(item);
    usedKeys.add(key);
  }

  return chosen;
}

export async function buildFinalExamLesson(
  catalog: Catalog,
  loadLesson: (lessonId: string) => Promise<Lesson>,
  options: BuildFinalExamOptions = {},
): Promise<FinalExamResult> {
  const rng = options.rng ?? Math.random;
  const perModule = options.cardsPerModule ?? CARDS_PER_MODULE;

  const mergedSymbols: Record<string, SymbolDef> = {};
  const cardModuleMap: Record<string, FinalExamModuleId> = {};
  const selectedCards: LessonCard[] = [];

  for (const moduleId of FINAL_EXAM_MODULES) {
    const moduleEntries = catalog.lessons.filter(
      (entry) =>
        entry.moduleId === moduleId &&
        entry.kind === 'lesson' &&
        entry.status === 'available' &&
        entry.file !== null,
    );

    const loadedLessons = await Promise.all(
      moduleEntries.map((entry) => loadLesson(entry.id)),
    );

    const picked = selectModuleCards(loadedLessons, perModule, rng);

    for (const item of picked) {
      // Namespace every symbol from the source lesson to prevent collisions
      // (e.g. force F in mechanics vs focal length F in optics).
      for (const [key, def] of Object.entries(item.symbols)) {
        mergedSymbols[makeNamespacedKey(item.lessonId, key)] = def;
      }

      const cloned = cloneAndNamespaceCard(item.card, item.lessonId);
      selectedCards.push(cloned);
      cardModuleMap[cloned.id] = moduleId;
    }
  }

  const totalGraded = selectedCards.length;
  const introCard: LessonCard = {
    id: 'final-cert-intro',
    type: 'concept',
    title: 'Правила итогового зачёта',
    body: `Перед тобой ${totalGraded} случайных проверочных заданий из всех 5 основных разделов курса: Механика, Молекулярная физика, Электростатика, Оптика и Астрономия.\n\n• По ${perModule} задания на каждый раздел (тесты, конструкторы формул и расчётные задачи).\n• Каждый запуск собирает новый вариант и свежие числовые параметры.\n• Порог успешного зачёта — 70% правильных ответов с первой попытки.`,
    callout: 'В конце появится подробная статистика точности по каждому из 5 разделов.',
  };

  const assembled: Lesson = LessonSchema.parse({
    id: 'final-cert',
    title: 'Самоаттестация (итоговый зачёт)',
    subtitle: `${totalGraded} случайных задач из всех 5 разделов курса`,
    topic: 'Итоговая аттестация',
    durationMinutes: 15,
    difficulty: 'advanced',
    symbols: mergedSymbols,
    cards: [introCard, ...selectedCards],
  });

  return {
    lesson: assembled,
    cardModuleMap,
  };
}