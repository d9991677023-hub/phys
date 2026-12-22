import { useCallback, useEffect, useMemo, useState } from 'react';
import { computeLiveOutputs, evaluateBooleanExpr } from '../../engine/expr';
import type { InteractiveSimCardData, SymbolDef } from '../../schema/lessonSchema';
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

  useEffect(() => {
    setParams(buildInitialParams(card));
    setRuntimeMeta({ phase: 'idle', t: 0, x: 0, y: 0 });
  }, [card.id]);

  const handleParamsChange = useCallback((patch: Record<string, number>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSimulationStateChange = useCallback((meta: SimRuntimeMeta) => {
    setRuntimeMeta(meta);
  }, []);

  const { scope, items: computedOutputs } = useMemo(
    () => computeLiveOutputs(card.liveOutputs ?? [], params),
    [card.liveOutputs, params],
  );

  const isGoalSatisfied = useMemo(() => {
    if (!card.goal) {
      return true;
    }

    const exprPassed = evaluateBooleanExpr(card.goal.expr, scope);
    if (!exprPassed) {
      return false;
    }

    if (card.goal.requireLaunch) {
      return runtimeMeta.phase === 'landed';
    }

    return true;
  }, [card.goal, scope, runtimeMeta.phase]);

  useEffect(() => {
    if (isGoalSatisfied && !isCompleted) {
      onComplete();
    }
  }, [isGoalSatisfied, isCompleted, onComplete]);

  if (!Scene) {
    return null;
  }

  const controls = card.controls ?? [];
  const showSuccess = Boolean(card.goal && (isGoalSatisfied || isCompleted));

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-300 uppercase">
          Интерактивная симуляция
        </span>
      </div>

      <div>
        <h2 className="text-xl font-semibold leading-snug text-white">
          {card.title}
        </h2>
        {card.description ? (
          <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
            {card.description}
          </p>
        ) : null}
      </div>

      {card.goal ? (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed ${
            showSuccess
              ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
              : 'border-sky-400/30 bg-sky-500/10 text-sky-100'
          }`}
        >
          <span
            className={`font-semibold ${
              showSuccess ? 'text-emerald-300' : 'text-sky-300'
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
            return (
              <div
                key={output.id}
                data-testid={`live-output-${output.id}`}
                className="rounded-2xl border border-slate-800 bg-slate-950/80 px-2.5 py-2 text-center"
              >
                <p className="truncate text-[10px] font-medium text-slate-400">
                  {output.label}
                </p>
                <p
                  className="mt-0.5 font-mono text-sm font-semibold text-white"
                  style={symColor ? { color: symColor } : undefined}
                >
                  {output.formatted}
                  {output.unit ? (
                    <span className="ml-0.5 text-[10px] font-normal text-slate-400">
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
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
          {controls.map((control) => {
            const value = params[control.id] ?? control.default;
            const symColor = control.symbolKey
              ? symbols[control.symbolKey]?.color
              : undefined;
            const formattedValue = Number.isInteger(control.step)
              ? String(value)
              : value.toFixed(control.step < 0.1 ? 2 : 1).replace('.', ',');

            return (
              <div key={control.id} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label
                    htmlFor={`sim-control-${card.id}-${control.id}`}
                    className="flex items-center gap-1.5 font-medium text-slate-200"
                  >
                    <span>{control.label}</span>
                    {control.locked ? (
                      <span className="rounded-md border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                        Зафиксировано
                      </span>
                    ) : null}
                  </label>
                  <span
                    className="font-mono font-semibold text-slate-100"
                    style={symColor ? { color: symColor } : undefined}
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
                  style={symColor ? { accentColor: symColor } : undefined}
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
                />
              </div>
            );
          })}
        </div>
      ) : null}

      {showSuccess && card.goal ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="sim-goal-success"
          className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3.5 text-sm leading-relaxed text-emerald-100"
        >
          <p className="text-xs font-semibold tracking-wide text-emerald-300 uppercase">
            Отлично!
          </p>
          <p className="mt-1">{card.goal.successMessage}</p>
        </div>
      ) : null}
    </article>
  );
}
