import { Parser } from 'expr-eval';
import katex from 'katex';
import { describe, expect, it } from 'vitest';
import indexJson from '../../public/lessons/index.json';
import { computeLiveOutputs, evaluateBooleanExpr } from '../engine/expr';
import { buildFinalExamLesson } from '../engine/finalExamGenerator';
import { isTrustedKatexCommand } from '../engine/formula';
import { makeSrsKey } from '../engine/progressStore';
import { checkTaskAnswer, generateTaskInstance } from '../engine/taskGenerator';
import { getSimScene } from '../sims/registry';
import { CatalogSchema, type CatalogLesson } from './catalogSchema';
import { LessonSchema, type Lesson, type SimControl } from './lessonSchema';

const LESSONS_DIR = '../../public/lessons/';
const PUBLIC_PREFIX = '../../public/';
const PUBLIC_ASSETS = import.meta.glob<string>('../../public/**/*.{svg,png,jpg,jpeg,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const PUBLIC_ASSET_PATHS = new Set(
  Object.keys(PUBLIC_ASSETS).map((key) => key.slice(PUBLIC_PREFIX.length)),
);
const RAW_FILES = import.meta.glob<unknown>('../../public/lessons/*.json', {
  eager: true,
  import: 'default',
});
const RAW_BY_FILE = new Map(
  Object.entries(RAW_FILES).map(([key, value]) => [key.slice(LESSONS_DIR.length), value]),
);

const catalog = CatalogSchema.parse(indexJson);
const STATIC_PLAYABLE: CatalogLesson[] = catalog.lessons.filter(
  (entry) =>
    entry.status === 'available' &&
    entry.kind !== 'final_exam' &&
    entry.file !== null,
);

const exprInspector = new Parser() as unknown as {
  consts: Record<string, unknown>;
  functions: Record<string, unknown>;
  unaryOps: Record<string, unknown>;
};
const EXPR_RESERVED = new Set<string>([
  ...Object.keys(exprInspector.consts),
  ...Object.keys(exprInspector.functions),
  ...Object.keys(exprInspector.unaryOps),
]);

const SYM_CLASS_REGEX = /\\htmlClass\{sym-([a-zA-Z0-9_-]+)\}/g;

function loadStaticLesson(entry: CatalogLesson): Lesson {
  const raw = RAW_BY_FILE.get(entry.file!);
  if (raw === undefined) {
    throw new Error(`Missing lesson file: public/lessons/${entry.file}`);
  }
  return LessonSchema.parse(raw);
}

function renderStrictKatex(latex: string): void {
  katex.renderToString(latex, {
    displayMode: true,
    throwOnError: true,
    strict: (code: string) =>
      code === 'htmlExtension' || code === 'unicodeTextInMathMode' ? 'ignore' : 'error',
    trust: isTrustedKatexCommand,
  });
}

function relativeLuminance(hex: string): number {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.slice(0, 6);
  const channels = [0, 2, 4].map((offset) => {
    const v = Number.parseInt(full.slice(offset, offset + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

function controlValuesForGrid(control: SimControl, maxSteps: number): number[] {
  if (control.locked) return [control.default];
  const count = Math.round((control.max - control.min) / control.step);
  const stride = count > maxSteps ? Math.ceil(count / maxSteps) : 1;
  const values: number[] = [];
  for (let i = 0; i <= count; i += stride) {
    const val = Number((control.min + i * control.step).toFixed(6));
    if (val <= control.max + 1e-9) values.push(Math.min(control.max, val));
  }
  if (!values.some((v) => Math.abs(v - control.max) < 1e-9)) values.push(control.max);
  if (!values.some((v) => Math.abs(v - control.default) < 1e-9)) values.push(control.default);
  return values;
}

function buildControlCombos(controls: SimControl[]): Array<Record<string, number>> {
  const unlocked = controls.filter((c) => !c.locked).length;
  const maxSteps = unlocked <= 1 ? 200 : unlocked === 2 ? 40 : unlocked === 3 ? 10 : 6;
  const go = (idx: number): Array<Record<string, number>> => {
    if (idx >= controls.length) return [{}];
    const ctrl = controls[idx]!;
    const rest = go(idx + 1);
    const out: Array<Record<string, number>> = [];
    for (const val of controlValuesForGrid(ctrl, maxSteps)) {
      for (const tail of rest) out.push({ [ctrl.id]: val, ...tail });
    }
    return out;
  };
  return go(0);
}

function collectMultiset(ids: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const id of ids) map.set(id, (map.get(id) ?? 0) + 1);
  return map;
}

function assertLessonKatexAndSymbols(lesson: Lesson): string[] {
  const errors: string[] = [];
  const symKeys = new Set(Object.keys(lesson.symbols));

  for (const [key, sym] of Object.entries(lesson.symbols)) {
    if (sym.latex) {
      try {
        renderStrictKatex(sym.latex);
      } catch (err) {
        errors.push(`${lesson.id} symbol ${key}.latex ("${sym.latex}"): ${String(err)}`);
      }
    }
  }

  const checkLatex = (label: string, latex: string) => {
    try {
      renderStrictKatex(latex);
    } catch (err) {
      errors.push(`${lesson.id} ${label} ("${latex}"): ${String(err)}`);
    }
    for (const match of latex.matchAll(SYM_CLASS_REGEX)) {
      const symKey = match[1];
      if (symKey && !symKeys.has(symKey)) {
        errors.push(`${lesson.id} ${label}: unknown symbol "${symKey}"`);
      }
    }
  };

  for (const card of lesson.cards) {
    if (card.type === 'concept' && card.formula) {
      checkLatex(`${card.id}.formula`, card.formula);
    } else if (card.type === 'intuition_quiz' && card.formula) {
      checkLatex(`${card.id}.formula`, card.formula);
    } else if (card.type === 'formula_builder') {
      checkLatex(`${card.id}.targetLeftLatex`, card.targetLeftLatex);
      for (const tok of card.tokens) {
        checkLatex(`${card.id}.token(${tok.id})`, tok.latex);
        if (tok.symbolKey && !symKeys.has(tok.symbolKey)) {
          errors.push(`${lesson.id} ${card.id}.token(${tok.id}): missing symbol "${tok.symbolKey}"`);
        }
      }
      for (const variant of card.variants ?? []) {
        checkLatex(`${card.id}.${variant.id}.targetLeftLatex`, variant.targetLeftLatex);
        for (const tok of variant.tokens) {
          checkLatex(`${card.id}.${variant.id}.token(${tok.id})`, tok.latex);
          if (tok.symbolKey && !symKeys.has(tok.symbolKey)) {
            errors.push(`${lesson.id} ${card.id}.${variant.id}.token(${tok.id}): missing symbol "${tok.symbolKey}"`);
          }
        }
      }
    } else if (card.type === 'parametric_task') {
      for (const step of card.solutionSteps ?? []) {
        if (step.latex) {
          // Replace {{placeholders}} with neutral digit before KaTeX syntax check
          const normalized = step.latex.replace(/\{\{\s*[a-zA-Z0-9_-]+\s*\}\}/g, '1');
          checkLatex(`${card.id}.solutionStep`, normalized);
        }
      }
    }
  }

  return errors;
}

describe('courseAudit: full-course integrity audit', () => {
  const loadedLessons = STATIC_PLAYABLE.map((entry) => ({
    entry,
    lesson: loadStaticLesson(entry),
  }));

  it('1. zero expr-eval reserved-name collisions across all available lessons', () => {
    const violations: string[] = [];
    for (const { lesson } of loadedLessons) {
      for (const card of lesson.cards) {
        if (card.type === 'parametric_task') {
          for (const p of card.params ?? []) {
            if (EXPR_RESERVED.has(p.name)) violations.push(`${lesson.id}/${card.id}: param "${p.name}"`);
          }
          for (const k of Object.keys(card.constants ?? {})) {
            if (EXPR_RESERVED.has(k)) violations.push(`${lesson.id}/${card.id}: const "${k}"`);
          }
          for (const i of card.intermediates ?? []) {
            if (EXPR_RESERVED.has(i.id)) violations.push(`${lesson.id}/${card.id}: intermediate "${i.id}"`);
          }
        } else if (card.type === 'interactive_sim') {
          for (const k of Object.keys(card.initialParams ?? {})) {
            if (EXPR_RESERVED.has(k)) violations.push(`${lesson.id}/${card.id}: initialParams "${k}"`);
          }
          for (const c of card.controls ?? []) {
            if (EXPR_RESERVED.has(c.id)) violations.push(`${lesson.id}/${card.id}: control "${c.id}"`);
          }
          for (const o of card.liveOutputs ?? []) {
            if (EXPR_RESERVED.has(o.id)) violations.push(`${lesson.id}/${card.id}: liveOutput "${o.id}"`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('2. parametric_task quality, mobile-friendly answers, rounding check, and simFeedback sceneId', () => {
    const violations: string[] = [];
    for (const { lesson } of loadedLessons) {
      for (const card of lesson.cards) {
        if (card.type !== 'parametric_task' || !card.answerExpr) continue;

        if (card.simFeedback?.sceneId && !getSimScene(card.simFeedback.sceneId)) {
          violations.push(`${lesson.id}/${card.id}: unknown simFeedback.sceneId "${card.simFeedback.sceneId}"`);
        }

        let prev: Record<string, number> | undefined;
        for (let i = 0; i < 50; i += 1) {
          const inst = generateTaskInstance(card, { previousParams: prev });
          prev = inst.params;

          // Prompt & solutionSteps must not contain unresolved tokens or bad strings
          const texts = [
            inst.promptText,
            ...inst.solutionSteps.flatMap((s) => (s.latex ? [s.text, s.latex] : [s.text])),
          ];
          for (const txt of texts) {
            if (/\{\{.*?\}\}/.test(txt) || /\b(NaN|Infinity|undefined)\b/.test(txt)) {
              violations.push(`${lesson.id}/${card.id} iter ${i}: bad template output "${txt}"`);
            }
          }

          // Mobile-friendly numeric range (no scientific notation)
          if (!Number.isFinite(inst.expectedAnswer)) {
            violations.push(`${lesson.id}/${card.id} iter ${i}: non-finite answer`);
            continue;
          }
          if (/e[+-]/i.test(inst.formattedExpectedAnswer)) {
            violations.push(`${lesson.id}/${card.id} iter ${i}: scientific notation "${inst.formattedExpectedAnswer}"`);
          }
          const absAns = Math.abs(inst.expectedAnswer);
          if (absAns > 0 && (absAns < 0.001 || absAns > 1e7)) {
            violations.push(`${lesson.id}/${card.id} iter ${i}: answer out of mobile range (${inst.expectedAnswer})`);
          }

          // Rounded answer MUST pass checkTaskAnswer
          const precision = card.precision ?? 1;
          const roundedStr = inst.expectedAnswer.toFixed(precision).replace('.', ',');
          const check = checkTaskAnswer(roundedStr, inst, card);
          if (check.status !== 'correct') {
            violations.push(
              `${lesson.id}/${card.id} iter ${i}: rounded "${roundedStr}" rejected for expected ${inst.expectedAnswer} (tol=${inst.tolerance})`,
            );
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('3. interactive_sim bounds, non-trivial initial state, and solvability', () => {
    const violations: string[] = [];
    for (const { lesson } of loadedLessons) {
      for (const card of lesson.cards) {
        if (card.type !== 'interactive_sim') continue;

        if (!card.sceneId || !getSimScene(card.sceneId)) {
          violations.push(`${lesson.id}/${card.id}: unregistered sceneId "${card.sceneId}"`);
        }

        // Slider defaults must stay within [min, max]
        for (const ctrl of card.controls ?? []) {
          if (ctrl.default < ctrl.min - 1e-9 || ctrl.default > ctrl.max + 1e-9) {
            violations.push(`${lesson.id}/${card.id}: control ${ctrl.id} default ${ctrl.default} outside [${ctrl.min}, ${ctrl.max}]`);
          }
          const initOverride = card.initialParams?.[ctrl.id];
          if (initOverride !== undefined && (initOverride < ctrl.min - 1e-9 || initOverride > ctrl.max + 1e-9)) {
            violations.push(`${lesson.id}/${card.id}: initialParams.${ctrl.id}=${initOverride} outside [${ctrl.min}, ${ctrl.max}]`);
          }
        }

        if (card.goal && card.mode !== 'compare_target_distance') {
          const baseScope: Record<string, number> = {
            g: 9.81,
            PI: Math.PI,
            ...(card.initialParams ?? {}),
          };
          for (const ctrl of card.controls ?? []) baseScope[ctrl.id] = ctrl.default;
          const { scope: initScope } = computeLiveOutputs(card.liveOutputs ?? [], baseScope);
          if (evaluateBooleanExpr(card.goal.expr, initScope)) {
            violations.push(`${lesson.id}/${card.id}: goal "${card.goal.expr}" is ALREADY satisfied at initial state`);
          }

          const combos = buildControlCombos(card.controls ?? []);
          const solved = combos.some((combo) => {
            const candidate: Record<string, number> = {
              g: 9.81,
              PI: Math.PI,
              ...(card.initialParams ?? {}),
              ...combo,
            };
            const { scope, items } = computeLiveOutputs(card.liveOutputs ?? [], candidate);
            return items.every((it) => Number.isFinite(it.value)) && evaluateBooleanExpr(card.goal!.expr, scope);
          });
          if (!solved) {
            violations.push(`${lesson.id}/${card.id}: goal "${card.goal.expr}" is unsolvable`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('4. formula_builder solvability with multiset token counts', () => {
    const violations: string[] = [];
    const checkSet = (label: string, tokens: Array<{ id: string }>, sequences: string[][]) => {
      if (sequences.length === 0) {
        violations.push(`${label}: validTokenSequences is empty`);
        return;
      }
      const avail = collectMultiset(tokens.map((t) => t.id));
      for (const seq of sequences) {
        const needed = collectMultiset(seq);
        for (const [id, count] of needed.entries()) {
          if ((avail.get(id) ?? 0) < count) {
            violations.push(`${label}: sequence needs ${count}x "${id}", tray only has ${avail.get(id) ?? 0}`);
          }
        }
      }
    };

    for (const { lesson } of loadedLessons) {
      for (const card of lesson.cards) {
        if (card.type !== 'formula_builder') continue;
        checkSet(`${lesson.id}/${card.id}`, card.tokens, card.validTokenSequences);
        for (const variant of card.variants ?? []) {
          checkSet(`${lesson.id}/${card.id}/${variant.id}`, variant.tokens, variant.validTokenSequences);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('5. strict KaTeX rendering, symbol references, and WCAG contrast >= 3.0 on both light and dark', () => {
    const errors: string[] = [];
    for (const { lesson } of loadedLessons) {
      errors.push(...assertLessonKatexAndSymbols(lesson));

      // Verify symbol color has usable contrast (>= 3.0) on BOTH light and dark backgrounds
      for (const [key, sym] of Object.entries(lesson.symbols)) {
        const cDark = contrastRatio(sym.color, '#0F172A');
        const cLight = contrastRatio(sym.color, '#FFFFFF');
        if (cDark < 3.0 || cLight < 3.0) {
          errors.push(
            `${lesson.id} symbol ${key} color ${sym.color}: contrast too low (dark=${cDark.toFixed(2)}, light=${cLight.toFixed(2)})`,
          );
        }
      }
    }
    expect(errors).toEqual([]);
  });

  it('6. intuition_quiz validity, SVG assets exist, unique card IDs, and 10x final-cert generation', async () => {
    const errors: string[] = [];
    const globalCardIds = new Map<string, string>();

    for (const { lesson } of loadedLessons) {
      const localIds = new Set<string>();
      for (const card of lesson.cards) {
        if (localIds.has(card.id)) {
          errors.push(`${lesson.id}: duplicate local card.id "${card.id}"`);
        }
        localIds.add(card.id);

        if (globalCardIds.has(card.id)) {
          errors.push(`Global card.id collision: "${card.id}" in both ${globalCardIds.get(card.id)} and ${lesson.id}`);
        }
        globalCardIds.set(card.id, lesson.id);

        if (card.type === 'intuition_quiz') {
          const optIds = new Set<string>();
          let correctMatches = 0;
          for (const opt of card.options) {
            if (optIds.has(opt.id)) errors.push(`${lesson.id}/${card.id}: duplicate option id "${opt.id}"`);
            optIds.add(opt.id);
            if (!opt.feedback.trim()) errors.push(`${lesson.id}/${card.id}/${opt.id}: empty feedback`);
            if (opt.id === card.correctOptionId) correctMatches += 1;
          }
          if (correctMatches !== 1) {
            errors.push(`${lesson.id}/${card.id}: expected 1 matching correctOptionId, got ${correctMatches}`);
          }
        }

        if (card.type === 'concept' && card.illustration?.kind === 'svg_file' && card.illustration.src) {
          const assetRelPath = card.illustration.src.replace(/^\//, '');
          if (!PUBLIC_ASSET_PATHS.has(assetRelPath)) {
            errors.push(`${lesson.id}/${card.id}: missing SVG asset "${card.illustration.src}"`);
          }
        }
      }
    }

    // SRS composite key must distinguish identical cardIds across different lessons
    if (makeSrsKey('lesson-a', 'card-1') === makeSrsKey('lesson-b', 'card-1')) {
      errors.push('makeSrsKey collided across different lessons');
    }

    // Generate final-cert 10 times consecutively and validate schema, count, symbols, and KaTeX
    const byId = new Map(loadedLessons.map(({ lesson }) => [lesson.id, lesson]));
    for (let run = 0; run < 10; run += 1) {
      const { lesson } = await buildFinalExamLesson(catalog, async (id) => {
        const found = byId.get(id);
        if (!found) throw new Error(`Missing lesson ${id}`);
        return found;
      });
      LessonSchema.parse(lesson);
      const graded = lesson.cards.filter((c) => c.type !== 'concept');
      if (graded.length !== 20) {
        errors.push(`final-cert run ${run}: expected 20 graded cards, got ${graded.length}`);
      }
      errors.push(...assertLessonKatexAndSymbols(lesson));
    }

    expect(errors).toEqual([]);
  });
});