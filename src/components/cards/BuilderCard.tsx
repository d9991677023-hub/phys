import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { renderFormulaHtml } from '../../engine/formula';
import { useTheme } from '../../engine/theme';
import type {
  FormulaBuilderCardData,
  FormulaBuilderVariant,
  FormulaToken,
  SymbolDef,
} from '../../schema/lessonSchema';
import { getReadableColor } from '../../sims/canvasTheme';

export function validateTokenSequence(
  selectedIds: string[],
  validSequences: string[][],
): boolean {
  if (selectedIds.length === 0) {
    return false;
  }

  return validSequences.some(
    (seq) =>
      seq.length === selectedIds.length &&
      seq.every((tokenId, index) => tokenId === selectedIds[index]),
  );
}

export function getBuilderVariants(
  card: FormulaBuilderCardData,
): FormulaBuilderVariant[] {
  if (card.variants && card.variants.length > 0) {
    return card.variants;
  }

  return [
    {
      id: `${card.id}-default`,
      prompt: card.prompt,
      targetLeftLatex: card.targetLeftLatex,
      tokens: card.tokens,
      validTokenSequences: card.validTokenSequences,
      hint: card.hint,
      successMessage: card.successMessage,
    },
  ];
}

export function pickRandomBuilderVariant(
  card: FormulaBuilderCardData,
  options?: { rng?: () => number; previousVariantId?: string },
): FormulaBuilderVariant {
  const variants = getBuilderVariants(card);
  const rng = options?.rng ?? Math.random;

  if (variants.length === 1) {
    return variants[0]!;
  }

  const pool = options?.previousVariantId
    ? variants.filter((variant) => variant.id !== options.previousVariantId)
    : variants;
  const source = pool.length > 0 ? pool : variants;
  const index = Math.min(
    source.length - 1,
    Math.max(0, Math.floor(rng() * source.length)),
  );
  return source[index]!;
}

export function shuffleTokens(
  tokens: FormulaToken[],
  rng: () => number = Math.random,
): FormulaToken[] {
  const copy = [...tokens];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(rng() * (i + 1))));
    const temp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = temp;
  }
  return copy;
}

function escapeCssId(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}

function ColoredKatex({
  latex,
  symbols,
}: {
  latex: string;
  symbols: Record<string, SymbolDef>;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const { theme } = useTheme();
  const html = useMemo(
    () => renderFormulaHtml(latex, { displayMode: false }),
    [latex],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    el.innerHTML = html;
    for (const [key, sym] of Object.entries(symbols)) {
      const nodes = el.querySelectorAll<HTMLElement>(
        `.${escapeCssId(`sym-${key}`)}`,
      );
      for (const node of nodes) {
        node.style.color = getReadableColor(sym.color, theme);
      }
    }
  }, [html, symbols, theme]);

  return <span ref={ref} />;
}

export interface BuilderCardProps {
  card: FormulaBuilderCardData;
  symbols: Record<string, SymbolDef>;
  isCompleted: boolean;
  onComplete: (result: { hadMistake: boolean }) => void;
}

export function BuilderCard({
  card,
  symbols,
  isCompleted,
  onComplete,
}: BuilderCardProps) {
  const { theme } = useTheme();
  const variants = useMemo(() => getBuilderVariants(card), [card]);

  const [activeVariant, setActiveVariant] = useState<FormulaBuilderVariant>(() =>
    pickRandomBuilderVariant(card),
  );
  const [orderedTokens, setOrderedTokens] = useState<FormulaToken[]>(() =>
    shuffleTokens(activeVariant.tokens),
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [status, setStatus] = useState<'idle' | 'correct' | 'error'>('idle');
  const [mistakes, setMistakes] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const shakeTimerRef = useRef<number | null>(null);

  const tokenMap = useMemo(() => {
    const map = new Map<string, FormulaToken>();
    for (const token of activeVariant.tokens) {
      map.set(token.id, token);
    }
    return map;
  }, [activeVariant.tokens]);

  useEffect(() => {
    const nextVariant = pickRandomBuilderVariant(card);
    setActiveVariant(nextVariant);
    setOrderedTokens(shuffleTokens(nextVariant.tokens));
    setSelectedIds(isCompleted ? [...(nextVariant.validTokenSequences[0] ?? [])] : []);
    setStatus(isCompleted ? 'correct' : 'idle');
    setMistakes(0);
    setShowHint(false);
    setIsShaking(false);
  }, [card.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  const triggerShake = () => {
    setIsShaking(false);
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
    }
    setIsShaking(true);
    shakeTimerRef.current = window.setTimeout(() => {
      setIsShaking(false);
      shakeTimerRef.current = null;
    }, 380);
  };

  const handleSwitchVariant = () => {
    const nextVariant = pickRandomBuilderVariant(card, {
      previousVariantId: activeVariant.id,
    });
    setActiveVariant(nextVariant);
    setOrderedTokens(shuffleTokens(nextVariant.tokens));
    setSelectedIds([]);
    setStatus('idle');
    setMistakes(0);
    setShowHint(false);
    setIsShaking(false);
  };

  const handleAddToken = (tokenId: string) => {
    if (status === 'correct') {
      return;
    }
    setSelectedIds((prev) => [...prev, tokenId]);
    if (status === 'error') {
      setStatus('idle');
    }
  };

  const handleRemoveAt = (index: number) => {
    if (status === 'correct') {
      return;
    }
    setSelectedIds((prev) => prev.filter((_, i) => i !== index));
    if (status === 'error') {
      setStatus('idle');
    }
  };

  const handleClear = () => {
    if (status === 'correct') {
      return;
    }
    setSelectedIds([]);
    setStatus('idle');
  };

  const handleCheck = () => {
    if (selectedIds.length === 0 || status === 'correct') {
      return;
    }

    const isValid = validateTokenSequence(
      selectedIds,
      activeVariant.validTokenSequences,
    );
    if (isValid) {
      setStatus('correct');
      onComplete({ hadMistake: mistakes > 0 });
    } else {
      setStatus('error');
      setMistakes((prev) => prev + 1);
      triggerShake();
    }
  };

  const availableTokens = orderedTokens.filter(
    (token) => !selectedIds.includes(token.id),
  );
  const solved = status === 'correct';

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/75 dark:shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full border border-cyan-500/35 bg-cyan-50 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-cyan-700 uppercase dark:border-cyan-400/30 dark:bg-cyan-500/10 dark:text-cyan-300">
          Конструктор формулы
        </span>

        {variants.length > 1 ? (
          <button
            type="button"
            onClick={handleSwitchVariant}
            className="rounded-xl border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-200 active:scale-95 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Другая переменная
          </button>
        ) : null}
      </div>

      <div>
        <h2 className="text-xl font-semibold leading-snug text-slate-900 dark:text-white">
          {card.title}
        </h2>
        <p
          data-testid="builder-prompt"
          className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300"
        >
          {activeVariant.prompt}
        </p>
        {variants.length > 1 ? (
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Вариантов в конструкторе: {variants.length} (выбираются случайно)
          </p>
        ) : null}
      </div>

      {/* Assembly row */}
      <div
        data-testid="builder-assembly"
        data-variant-id={activeVariant.id}
        data-shaking={isShaking ? 'true' : 'false'}
        className={`flex min-h-[72px] flex-wrap items-center gap-2 rounded-2xl border bg-slate-50 px-4 py-3 transition dark:bg-slate-950/90 ${
          solved
            ? 'border-emerald-500/60 bg-emerald-50 dark:border-emerald-400/60 dark:bg-emerald-500/10'
            : status === 'error'
              ? 'border-rose-500/70 bg-rose-50 dark:border-rose-400/70 dark:bg-rose-500/10'
              : 'border-slate-300 dark:border-slate-700'
        } ${isShaking ? 'animate-builder-shake' : ''}`}
      >
        <span className="shrink-0 text-xl font-semibold text-slate-900 dark:text-slate-100">
          <ColoredKatex latex={activeVariant.targetLeftLatex} symbols={symbols} />
        </span>

        {selectedIds.length === 0 ? (
          <span className="rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-700">
            Нажимай на плитки ниже…
          </span>
        ) : (
          selectedIds.map((tokenId, index) => {
            const token = tokenMap.get(tokenId);
            if (!token) {
              return null;
            }
            const symColor = token.symbolKey
              ? symbols[token.symbolKey]?.color
              : undefined;
            const readable = symColor ? getReadableColor(symColor, theme) : undefined;

            return (
              <button
                key={`${tokenId}-${index}`}
                type="button"
                disabled={solved}
                onClick={() => handleRemoveAt(index)}
                aria-label={`Убрать элемент ${token.latex}`}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-lg font-medium text-slate-900 shadow-sm transition hover:bg-slate-100 active:scale-95 disabled:cursor-default dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                style={
                  readable
                    ? ({ borderColor: readable, color: readable } as CSSProperties)
                    : undefined
                }
              >
                <ColoredKatex latex={token.latex} symbols={symbols} />
              </button>
            );
          })
        )}
      </div>

      {/* Token tray */}
      <div>
        <p className="mb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Доступные элементы
        </p>
        <div
          data-testid="builder-tray"
          className="flex min-h-[56px] flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800/90 dark:bg-slate-950/50"
        >
          {availableTokens.length === 0 ? (
            <span className="text-xs text-slate-500">
              Все плитки использованы — нажми на плитку сверху, чтобы убрать её.
            </span>
          ) : (
            availableTokens.map((token) => {
              const symColor = token.symbolKey
                ? symbols[token.symbolKey]?.color
                : undefined;
              const readable = symColor ? getReadableColor(symColor, theme) : undefined;

              return (
                <button
                  key={token.id}
                  type="button"
                  disabled={solved}
                  onClick={() => handleAddToken(token.id)}
                  data-token-id={token.id}
                  aria-label={`Добавить элемент ${token.latex}`}
                  className="inline-flex min-h-[44px] min-w-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-lg font-medium text-slate-900 shadow-sm transition hover:bg-slate-100 active:scale-95 disabled:cursor-default disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:shadow dark:hover:bg-slate-800"
                  style={
                    readable
                      ? ({
                          borderColor:
                            theme === 'dark'
                              ? `color-mix(in srgb, ${readable} 55%, #334155)`
                              : `color-mix(in srgb, ${readable} 55%, #cbd5e1)`,
                          color: readable,
                        } as CSSProperties)
                      : undefined
                  }
                >
                  <ColoredKatex latex={token.latex} symbols={symbols} />
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Actions */}
      {!solved ? (
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={handleClear}
            disabled={selectedIds.length === 0}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Очистить
          </button>
          <button
            type="button"
            onClick={handleCheck}
            disabled={selectedIds.length === 0}
            className="flex-1 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
          >
            Проверить
          </button>
        </div>
      ) : null}

      {/* Feedback */}
      {status === 'error' ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-rose-500/40 bg-rose-50 p-3.5 text-sm text-rose-950 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-100"
        >
          <p className="text-xs font-semibold tracking-wide text-rose-700 uppercase dark:text-rose-300">
            Пока неверно
          </p>
          <p className="mt-1">
            Проверь порядок множителей, деление и степени. Тапни по лишней
            плитке, чтобы убрать её.
          </p>
          <button
            type="button"
            onClick={() => setShowHint((prev) => !prev)}
            className="mt-3 rounded-xl border border-amber-500/40 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-200 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
          >
            {showHint ? 'Скрыть подсказку' : 'Показать подсказку'}
          </button>
        </div>
      ) : null}

      {showHint && !solved ? (
        <div
          data-testid="builder-hint"
          className="rounded-2xl border border-amber-500/35 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100"
        >
          <span className="font-semibold text-amber-800 dark:text-amber-300">Подсказка: </span>
          {activeVariant.hint}
        </div>
      ) : null}

      {solved ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="builder-success"
          className="rounded-2xl border border-emerald-500/40 bg-emerald-50 p-3.5 text-sm leading-relaxed text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-100"
        >
          <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
            Верно!
          </p>
          <p className="mt-1">
            {activeVariant.successMessage ??
              card.successMessage ??
              'Формула собрана правильно.'}
          </p>
        </div>
      ) : null}
    </article>
  );
}
