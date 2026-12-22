import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeLiveOutputs, evaluateBooleanExpr } from '../../engine/expr';
import { useTheme } from '../../engine/theme';
import type { InteractiveSimCardData, SymbolDef } from '../../schema/lessonSchema';
import { getReadableColor } from '../../sims/canvasTheme';
import { getSimScene, type SimRuntimeMeta } from '../../sims/registry';

export interface SimCardProps {
  card: InteractiveSimCardData;
  symbols: Record<string, SymbolDef>;
  isCompleted: boolean;
  onComplete: () => void;
}

function buildInitialParams(
  card: InteractiveSimCardData,
): Record<string, number> {
  const next: Record<string, number> = {
    g: 9.81,
    ...(card.initialParams ?? {}),
  };

  for (const control of card.controls ?? []) {
    next[control.id] = control.default;
  }

  return next;
}

export function SimCard({
  card,
  symbols,
  isCompleted,
  onComplete,
}: SimCardProps) {
  const { theme } = useTheme();
  const Scene = getSimScene(card.sceneId);
  const [params, setParams] = useState<Record<string, number>>(() =>
    buildInitialParams(card),
  );
  const [runtimeMeta, setRuntimeMeta] = useState<SimRuntimeMeta>({
    phase: 'idle',
    t: 0,
    x: 0,
    y: 0,
  });
  const [checkStatus, setCheckStatus] = useState<'idle' | 'error' | 'correct'>(
    () => (isCompleted ? 'correct' : 'idle'),
  );
  const [attempts, setAttempts] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const [verifyLaunchCount, setVerifyLaunchCount] = useState(0);
  const shakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setParams(buildInitialParams(card));
    setRuntimeMeta({ phase: 'idle', t: 0, x: 0, y: 0 });
    setCheckStatus(isCompleted ? 'correct' : 'idle');
    setAttempts(0);
    setIsShaking(false);
    setVerifyLaunchCount(0);
  }, [card.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isCompleted) {
      setCheckStatus('correct');
    }
  }, [isCompleted]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  const handleParamsChange = useCallback((patch: Record<string, number>) => {
    setParams((prev) => ({ ...prev, ...patch }));
    setCheckStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  const handleSimulationStateChange = useCallback((meta: SimRuntimeMeta) => {
    setRuntimeMeta(meta);
  }, []);

  const { scope, items: computedOutputs } = useMemo(
    () =>
      computeLiveOutputs(card.liveOutputs ?? [], {
        ...(card.initialParams ?? {}),
        ...params,
        PI: Math.PI,
      }),
    [card.initialParams, card.liveOutputs, params],
  );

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

  const handleVerifyGoal = () => {
    if (!card.goal || isCompleted || checkStatus === 'correct') {
      return;
    }

    const goalScope: Record<string, number> = {
      ...(card.initialParams ?? {}),
      ...params,
      ...scope,
      PI: Math.PI,
    };
    const exprPassed = evaluateBooleanExpr(card.goal.expr, goalScope);
    if (exprPassed) {
      setCheckStatus('correct');
      setIsShaking(false);
      if (runtimeMeta.phase !== 'running') {
        setVerifyLaunchCount((count) => count + 1);
      }
      onComplete();
      return;
    }

    setAttempts((prev) => prev + 1);
    setCheckStatus('error');
    triggerShake();
  };

  if (!Scene) {
    return null;
  }

  const controls = card.controls ?? [];
  const hasGoal = Boolean(card.goal);
  const showSuccess = hasGoal && (isCompleted || checkStatus === 'correct');
  const showError = hasGoal && !showSuccess && checkStatus === 'error';

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/75 dark:shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full border border-amber-500/35 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-800 uppercase dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-300">
          Интерактивная симуляция
        </span>
      </div>

      <div>
        <h2 className="text-xl font-semibold leading-snug text-slate-900 dark:text-white">
          {card.title}
        </h2>
        {card.description ? (
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {card.description}
          </p>
        ) : null}
      </div>

      {card.goal ? (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed ${
            showSuccess
              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-500/10 dark:text-emerald-100'
              : 'border-sky-500/35 bg-sky-50 text-sky-950 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-100'
          }`}
        >
          <span
            className={`font-semibold ${
              showSuccess ? 'text-emerald-700 dark:text-emerald-300' : 'text-sky-700 dark:text-sky-300'
            }`}
          >
            {showSuccess ? 'Цель выполнена: ' : 'Задание: '}
          </span>
          {card.goal.prompt}
        </div>
      ) : null}

      <Scene
        params={params}
        symbols={symbols}
        mode={card.mode}
        visualOptions={card.visualOptions}
        launchTrigger={verifyLaunchCount}
        onParamsChange={handleParamsChange}
        onSimulationStateChange={handleSimulationStateChange}
      />

      {computedOutputs.length > 0 ? (
        <div
          className="grid grid-cols-3 gap-2"
          aria-label="Вычисляемые значения"
        >
          {computedOutputs.map((output) => {
            const symColor = output.symbolKey
              ? symbols[output.symbolKey]?.color
              : undefined;
            const readable = symColor ? getReadableColor(symColor, theme) : undefined;
            return (
              <div
                key={output.id}
                data-testid={`live-output-${output.id}`}
                className="rounded-2xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center dark:border-slate-800 dark:bg-slate-950/80"
              >
                <p className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {output.label}
                </p>
                <p
                  className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-white"
                  style={readable ? { color: readable } : undefined}
                >
                  {output.formatted}
                  {output.unit ? (
                    <span className="ml-0.5 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      {output.unit}
                    </span>
                  ) : null}
                </p>
              </div>
            );
          })}
        </div>
      ) : null}

      {controls.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          {controls.map((control) => {
            const value = params[control.id] ?? control.default;
            const symColor = control.symbolKey
              ? symbols[control.symbolKey]?.color
              : undefined;
            const readable = symColor ? getReadableColor(symColor, theme) : undefined;
            const formattedValue = Number.isInteger(control.step)
              ? String(value)
              : value.toFixed(control.step < 0.1 ? 2 : 1).replace('.', ',');

            return (
              <div key={control.id} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label
                    htmlFor={`sim-control-${card.id}-${control.id}`}
                    className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200"
                  >
                    <span>{control.label}</span>
                    {control.locked ? (
                      <span className="rounded-md border border-slate-300 bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                        Зафиксировано
                      </span>
                    ) : null}
                  </label>
                  <span
                    className="font-mono font-semibold text-slate-900 dark:text-slate-100"
                    style={readable ? { color: readable } : undefined}
                  >
                    {formattedValue}
                    {control.unit ? ` ${control.unit}` : ''}
                  </span>
                </div>

                <input
                  id={`sim-control-${card.id}-${control.id}`}
                  type="range"
                  min={control.min}
                  max={control.max}
                  step={control.step}
                  value={value}
                  disabled={control.locked}
                  onChange={(event) => {
                    const nextVal = Number(event.target.value);
                    if (Number.isFinite(nextVal)) {
                      handleParamsChange({ [control.id]: nextVal });
                    }
                  }}
                  style={readable ? { accentColor: readable } : undefined}
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-300 accent-sky-500 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-slate-800 dark:accent-sky-400"
                />
              </div>
            );
          })}
        </div>
      ) : null}

      {hasGoal && !showSuccess ? (
        <button
          type="button"
          onClick={handleVerifyGoal}
          data-testid="sim-verify-button"
          className={`w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 active:scale-[0.99] ${
            isShaking ? 'animate-builder-shake' : ''
          }`}
        >
          Проверить
        </button>
      ) : null}

      {showError ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="sim-goal-error"
          data-attempts={attempts}
          className={`rounded-2xl border border-rose-500/40 bg-rose-50 p-3.5 text-sm leading-relaxed text-rose-950 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-100 ${
            isShaking ? 'animate-builder-shake' : ''
          }`}
        >
          <p className="text-xs font-semibold tracking-wide text-rose-700 uppercase dark:text-rose-300">
            Пока не сходится
          </p>
          <p className="mt-1">
            Проверь значения и попробуй ещё раз (попытка {attempts}).
          </p>
        </div>
      ) : null}

      {showSuccess && card.goal ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="sim-goal-success"
          className="rounded-2xl border border-emerald-500/40 bg-emerald-50 p-3.5 text-sm leading-relaxed text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-100"
        >
          <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
            Отлично!
          </p>
          <p className="mt-1">{card.goal.successMessage}</p>
        </div>
      ) : null}
    </article>
  );
}
