import { z } from 'zod';

const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const SYMBOL_KEY_REGEX = /^[a-zA-Z0-9_-]+$/;

export const SymbolDefSchema = z.object({
  name: z.string().min(1),
  unit: z.string().min(1),
  color: z.string().regex(HEX_COLOR_REGEX, 'Цвет должен быть в формате HEX'),
  hint: z.string().min(1),
  latex: z.string().min(1).optional(),
});

export const ConceptIllustrationSchema = z
  .object({
    kind: z.enum([
      'force_vectors',
      'mass_inertia',
      'velocity_graph',
      'path_vs_displacement',
      'svg_file',
    ]),
    alt: z.string().min(1),
    src: z.string().min(1).optional(),
    caption: z.string().min(1).optional(),
  })
  .refine(
    (value) =>
      value.kind !== 'svg_file' ||
      (typeof value.src === 'string' &&
        value.src.startsWith('/') &&
        value.src.endsWith('.svg')),
    {
      message: 'Для kind="svg_file" укажите src, начинающийся с "/" и оканчивающийся на ".svg"',
      path: ['src'],
    },
  );

export const ConceptCardSchema = z.object({
  id: z.string().min(1),
  type: z.literal('concept'),
  title: z.string().min(1),
  body: z.string().min(1),
  formula: z.string().min(1).optional(),
  formulaCaption: z.string().min(1).optional(),
  illustration: ConceptIllustrationSchema.optional(),
  callout: z.string().min(1).optional(),
});

export const QuizOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  feedback: z.string().min(1),
});

export const IntuitionQuizCardSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('intuition_quiz'),
    title: z.string().min(1),
    question: z.string().min(1),
    formula: z.string().min(1).optional(),
    options: z.array(QuizOptionSchema).min(2),
    correctOptionId: z.string().min(1),
  })
  .refine(
    (card) => card.options.some((option) => option.id === card.correctOptionId),
    {
      message: 'correctOptionId должен совпадать с id одного из вариантов options',
      path: ['correctOptionId'],
    },
  );

export const SimModeSchema = z.enum(['explore', 'compare_target_distance']);

export const SimControlSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    unit: z.string().min(1).optional(),
    min: z.number(),
    max: z.number(),
    step: z.number().positive(),
    default: z.number(),
    locked: z.boolean().optional(),
    symbolKey: z.string().regex(SYMBOL_KEY_REGEX).optional(),
  })
  .refine((control) => control.max >= control.min, {
    message: 'max должен быть больше или равен min',
    path: ['max'],
  });

export const SimLiveOutputSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  unit: z.string().min(1).optional(),
  expr: z.string().min(1),
  precision: z.number().int().min(0).max(4).optional(),
  symbolKey: z.string().regex(SYMBOL_KEY_REGEX).optional(),
});

export const SimGoalSchema = z.object({
  prompt: z.string().min(1),
  expr: z.string().min(1),
  requireLaunch: z.boolean().optional(),
  successMessage: z.string().min(1),
});

export const InteractiveSimCardSchema = z.object({
  id: z.string().min(1),
  type: z.literal('interactive_sim'),
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  sceneId: z.string().min(1).optional(),
  mode: SimModeSchema.optional(),
  initialParams: z.record(z.string(), z.number()).optional(),
  controls: z.array(SimControlSchema).optional(),
  liveOutputs: z.array(SimLiveOutputSchema).optional(),
  goal: SimGoalSchema.optional(),
  simType: z.string().min(1).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export const FormulaTokenSchema = z.object({
  id: z.string().min(1),
  latex: z.string().min(1),
  symbolKey: z.string().regex(SYMBOL_KEY_REGEX).optional(),
});

export const FormulaBuilderVariantSchema = z
  .object({
    id: z.string().min(1),
    prompt: z.string().min(1),
    targetLeftLatex: z.string().min(1),
    tokens: z.array(FormulaTokenSchema).min(2),
    validTokenSequences: z.array(z.array(z.string().min(1)).min(1)).min(1),
    hint: z.string().min(1),
    successMessage: z.string().min(1).optional(),
  })
  .refine(
    (variant) => {
      const tokenIds = new Set(variant.tokens.map((t) => t.id));
      return variant.validTokenSequences.every((seq) =>
        seq.every((tokenId) => tokenIds.has(tokenId)),
      );
    },
    {
      message: 'Все id в validTokenSequences должны существовать в tokens',
      path: ['validTokenSequences'],
    },
  );

export const FormulaBuilderCardSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('formula_builder'),
    title: z.string().min(1),
    prompt: z.string().min(1),
    targetLeftLatex: z.string().min(1),
    tokens: z.array(FormulaTokenSchema).min(2),
    validTokenSequences: z.array(z.array(z.string().min(1)).min(1)).min(1),
    hint: z.string().min(1),
    successMessage: z.string().min(1).optional(),
    variants: z.array(FormulaBuilderVariantSchema).min(1).optional(),
  })
  .refine(
    (card) => {
      const tokenIds = new Set(card.tokens.map((t) => t.id));
      return card.validTokenSequences.every((seq) =>
        seq.every((tokenId) => tokenIds.has(tokenId)),
      );
    },
    {
      message: 'Все id в validTokenSequences должны существовать в tokens',
      path: ['validTokenSequences'],
    },
  );

export const TaskParamSpecSchema = z
  .object({
    name: z.string().regex(SYMBOL_KEY_REGEX),
    values: z.array(z.number().finite()).min(1).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().positive().optional(),
  })
  .refine(
    (spec) => {
      if (spec.values && spec.values.length > 0) {
        return true;
      }
      return (
        typeof spec.min === 'number' &&
        typeof spec.max === 'number' &&
        spec.max >= spec.min
      );
    },
    {
      message: 'Укажите values или корректный диапазон min..max (max >= min)',
      path: ['values'],
    },
  );

export const TaskIntermediateSchema = z.object({
  id: z.string().regex(SYMBOL_KEY_REGEX),
  expr: z.string().min(1),
  precision: z.number().int().min(0).max(4).optional(),
});

export const TaskSolutionStepSchema = z.object({
  text: z.string().min(1),
  latex: z.string().min(1).optional(),
});

export const TaskSimFeedbackSchema = z.object({
  sceneId: z.string().min(1),
  mode: SimModeSchema.default('compare_target_distance'),
  guessParam: z.string().min(1).default('L_guess'),
  extraParams: z.record(z.string(), z.number()).optional(),
});

export const ParametricTaskCardSchema = z.object({
  id: z.string().min(1),
  type: z.literal('parametric_task'),
  title: z.string().min(1),
  prompt: z.string().min(1).optional(),
  params: z.array(TaskParamSpecSchema).optional(),
  constants: z.record(z.string(), z.number()).optional(),
  answerExpr: z.string().min(1).optional(),
  tolerance: z.number().nonnegative().optional(),
  relativeTolerance: z.number().nonnegative().optional(),
  precision: z.number().int().min(0).max(4).optional(),
  unit: z.string().min(1).optional(),
  intermediates: z.array(TaskIntermediateSchema).optional(),
  solutionSteps: z.array(TaskSolutionStepSchema).optional(),
  simFeedback: TaskSimFeedbackSchema.optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export const LessonCardSchema = z.discriminatedUnion('type', [
  ConceptCardSchema,
  IntuitionQuizCardSchema,
  InteractiveSimCardSchema,
  FormulaBuilderCardSchema,
  ParametricTaskCardSchema,
]);

export const LessonDifficultySchema = z.enum(['basic', 'intermediate', 'advanced']);

export const LessonSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  topic: z.string().min(1),
  durationMinutes: z.number().int().positive(),
  difficulty: LessonDifficultySchema.default('basic'),
  symbols: z.record(z.string().regex(SYMBOL_KEY_REGEX), SymbolDefSchema),
  cards: z.array(LessonCardSchema).min(1),
});

export const LessonIndexItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  topic: z.string().min(1),
  durationMinutes: z.number().int().positive(),
  cardCount: z.number().int().positive(),
  difficulty: LessonDifficultySchema.default('basic'),
});

export const LessonIndexSchema = z.object({
  lessons: z.array(LessonIndexItemSchema),
});

export type SymbolDef = z.infer<typeof SymbolDefSchema>;
export type ConceptIllustration = z.infer<typeof ConceptIllustrationSchema>;
export type ConceptCardData = z.infer<typeof ConceptCardSchema>;
export type QuizOption = z.infer<typeof QuizOptionSchema>;
export type IntuitionQuizCardData = z.infer<typeof IntuitionQuizCardSchema>;
export type SimMode = z.infer<typeof SimModeSchema>;
export type SimControl = z.infer<typeof SimControlSchema>;
export type SimLiveOutput = z.infer<typeof SimLiveOutputSchema>;
export type SimGoal = z.infer<typeof SimGoalSchema>;
export type InteractiveSimCardData = z.infer<typeof InteractiveSimCardSchema>;
export type FormulaToken = z.infer<typeof FormulaTokenSchema>;
export type FormulaBuilderVariant = z.infer<typeof FormulaBuilderVariantSchema>;
export type FormulaBuilderCardData = z.infer<typeof FormulaBuilderCardSchema>;
export type TaskParamSpec = z.infer<typeof TaskParamSpecSchema>;
export type TaskIntermediate = z.infer<typeof TaskIntermediateSchema>;
export type TaskSolutionStep = z.infer<typeof TaskSolutionStepSchema>;
export type TaskSimFeedback = z.infer<typeof TaskSimFeedbackSchema>;
export type ParametricTaskCardData = z.infer<typeof ParametricTaskCardSchema>;
export type LessonCard = z.infer<typeof LessonCardSchema>;
export type LessonDifficulty = z.infer<typeof LessonDifficultySchema>;
export type Lesson = z.infer<typeof LessonSchema>;
export type LessonIndexItem = z.infer<typeof LessonIndexItemSchema>;
export type LessonIndex = z.infer<typeof LessonIndexSchema>;
