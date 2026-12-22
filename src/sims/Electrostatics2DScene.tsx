import { useCallback, useEffect, useMemo } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeCoulombMetrics,
  computeDielectricMetrics,
  computeFieldMetrics,
  drawElectrostatics2dScene,
  type ElectrostaticsMode,
  type ElectrostaticsParams,
} from './electrostatics2d';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

function resolveMode(visualOptions?: Record<string, unknown>): ElectrostaticsMode {
  if (visualOptions?.mode === 'field') return 'field';
  if (visualOptions?.mode === 'dielectric') return 'dielectric';
  return 'coulomb';
}

export function Electrostatics2DScene({
  params,
  symbols,
  visualOptions,
  onParamsChange,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const mode = resolveMode(visualOptions);

  const esParams: ElectrostaticsParams = useMemo(
    () => ({
      q1: params.q1 ?? (mode === 'field' ? 1 : 4),
      q2: params.q2 ?? (mode === 'field' ? 9 : -4),
      r: params.r ?? 0.3,
      x_p: params.x_p ?? 0.55,
      d: params.d ?? (mode === 'dielectric' ? 0.05 : 1.0),
      eps: params.eps ?? 1,
      U: params.U ?? 600,
      isConductor: params.isConductor ?? 0,
      mode,
    }),
    [
      params.q1,
      params.q2,
      params.r,
      params.x_p,
      params.d,
      params.eps,
      params.U,
      params.isConductor,
      mode,
    ],
  );

  const summary = useMemo(() => {
    if (mode === 'dielectric') {
      const m = computeDielectricMetrics(esParams);
      return { x: m.eps, y: m.eInsideKvpm };
    }
    if (mode === 'field') {
      const m = computeFieldMetrics(esParams);
      return { x: m.xP, y: m.eNetKvpm };
    }
    const m = computeCoulombMetrics(esParams);
    return { x: m.r, y: m.forceN };
  }, [esParams, mode]);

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
      drawElectrostatics2dScene(ctx, width, height, {
        params: esParams,
        symbols,
        theme,
      });
    },
    [esParams, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={230}
        isRunning={false}
        onStep={() => {}}
        onDraw={handleDraw}
        drawDeps={[esParams, symbols, theme]}
        ariaLabel={
          mode === 'dielectric'
            ? 'Однородное электрическое поле с диэлектриком и проводником'
            : mode === 'field'
              ? 'Электростатическое поле двух зарядов и принцип суперпозиции'
              : 'Взаимодействие двух точечных зарядов по закону Кулона'
        }
      />
      {mode === 'dielectric' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onParamsChange({ isConductor: 0 })}
              className={`rounded-lg border px-2.5 py-1 font-medium transition ${
                (esParams.isConductor ?? 0) === 0
                  ? 'border-purple-500/60 bg-purple-500/15 text-purple-700 dark:border-purple-400/60 dark:text-purple-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Диэлектрик (ε)
            </button>
            <button
              type="button"
              onClick={() => onParamsChange({ isConductor: 1 })}
              className={`rounded-lg border px-2.5 py-1 font-medium transition ${
                esParams.isConductor === 1
                  ? 'border-slate-500/60 bg-slate-500/20 text-slate-900 dark:border-slate-400/60 dark:text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Проводник (экран)
            </button>
          </div>
          <span className="font-mono text-[10px]">E = U / (εd)</span>
        </div>
      ) : mode === 'field' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <span>E = E₁ + E₂ (принцип суперпозиции)</span>
          <span className="font-mono text-[10px]">
            d = {(esParams.d ?? 1).toFixed(1).replace('.', ',')} м
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
          <span>Одноимённые отталкиваются, разноимённые притягиваются</span>
        </div>
      )}
    </div>
  );
}