import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeCapacitorMetrics,
  computeCircuitMetrics,
  drawCapacitorLabScene,
  type CapacitorLabParams,
  type CapacitorMode,
  type CircuitTopology,
} from './capacitorLab';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

function resolveMode(visualOptions?: Record<string, unknown>): CapacitorMode {
  return visualOptions?.mode === 'circuit' ? 'circuit' : 'plate';
}

const DIELECTRIC_PRESETS: ReadonlyArray<{ label: string; eps: number }> = [
  { label: 'Воздух (ε=1)', eps: 1 },
  { label: 'Бумага (ε=3,5)', eps: 3.5 },
  { label: 'Стекло (ε=7)', eps: 7 },
];

export function CapacitorLabScene({
  params,
  symbols,
  visualOptions,
  onParamsChange,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const mode = resolveMode(visualOptions);
  const [topology, setTopology] = useState<CircuitTopology>(
    visualOptions?.topology === 'series' ? 'series' : 'parallel',
  );

  const capParams: CapacitorLabParams = useMemo(
    () => ({
      S: params.S ?? 100,
      d: params.d ?? 2.5,
      eps: params.eps ?? 1,
      U: params.U ?? 100,
      C1: params.C1 ?? 6,
      C2: params.C2 ?? 3,
      topology,
      mode,
    }),
    [params.S, params.d, params.eps, params.U, params.C1, params.C2, topology, mode],
  );

  const summary = useMemo(() => {
    if (mode === 'circuit') {
      const m = computeCircuitMetrics(capParams);
      return { x: m.C1, y: m.cEq };
    }
    const m = computeCapacitorMetrics(capParams);
    return { x: m.d_mm, y: m.cPf };
  }, [capParams, mode]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: 'idle',
      t: 0,
      x: summary.x,
      y: summary.y,
    });
  }, [summary.x, summary.y, onSimulationStateChange]);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawCapacitorLabScene(ctx, width, height, {
        params: capParams,
        symbols,
        theme,
      });
    },
    [capParams, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={230}
        isRunning={false}
        onStep={() => {}}
        onDraw={handleDraw}
        drawDeps={[capParams, symbols, theme]}
        ariaLabel={
          mode === 'circuit'
            ? 'Схема параллельного и последовательного соединения конденсаторов'
            : 'Модель плоского конденсатора с диэлектриком'
        }
      />

      {mode === 'circuit' ? (
        <div className="flex items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => setTopology('parallel')}
            className={`rounded-lg border px-2.5 py-1 font-medium transition ${
              topology === 'parallel'
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/60 dark:text-emerald-300'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Параллельно
          </button>
          <button
            type="button"
            onClick={() => setTopology('series')}
            className={`rounded-lg border px-2.5 py-1 font-medium transition ${
              topology === 'series'
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/60 dark:text-emerald-300'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Последовательно
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {DIELECTRIC_PRESETS.map((preset) => {
            const active = Math.abs((capParams.eps ?? 1) - preset.eps) < 0.1;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onParamsChange({ eps: preset.eps })}
                className={`rounded-lg border px-2 py-1 font-medium transition ${
                  active
                    ? 'border-purple-500/60 bg-purple-500/15 text-purple-700 dark:border-purple-400/60 dark:text-purple-300'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}