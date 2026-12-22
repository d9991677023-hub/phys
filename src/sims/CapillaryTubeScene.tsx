import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeCapillaryMetrics,
  createInitialCapillaryTubeState,
  drawCapillaryTubeScene,
  stepCapillaryTubeState,
  type CapillaryTubeParams,
  type CapillaryTubeState,
} from './capillaryTube';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function CapillaryTubeScene({
  params,
  symbols,
  visualOptions,
  onParamsChange,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const hideWettingToggle = visualOptions?.hideWettingToggle === true;

  const capParams: CapillaryTubeParams = useMemo(
    () => ({
      r: params.r ?? 0.5,
      sigma: params.sigma ?? 0.073,
      theta: params.theta ?? 0,
      rho: params.rho ?? 1000,
      g: params.g ?? 9.81,
    }),
    [params.r, params.sigma, params.theta, params.rho, params.g],
  );

  const [state, setState] = useState<CapillaryTubeState>(() =>
    createInitialCapillaryTubeState(capParams),
  );
  const paramsRef = useRef(capParams);
  paramsRef.current = capParams;

  const metrics = useMemo(() => computeCapillaryMetrics(capParams), [capParams]);

  // Wake animation smoothly whenever target parameters change
  useEffect(() => {
    setState((prev) =>
      Math.abs(prev.currentHMm - metrics.hMm) > 0.05
        ? { ...prev, running: true }
        : prev,
    );
  }, [metrics.hMm]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: state.running ? 'running' : 'idle',
      t: 0,
      x: capParams.r,
      y: metrics.hMm,
    });
  }, [state.running, capParams.r, metrics.hMm, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepCapillaryTubeState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawCapillaryTubeScene(ctx, width, height, {
        params: capParams,
        state,
        symbols,
        theme,
      });
    },
    [capParams, state, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={240}
        isRunning={state.running}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, capParams, symbols, theme]}
        ariaLabel="Модель капиллярного подъёма и опускания жидкости"
      />

      {!hideWettingToggle ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onParamsChange({ theta: 0 })}
              className={`rounded-lg border px-2.5 py-1 font-medium transition ${
                metrics.wetting === 'wetting'
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:border-sky-400/60 dark:text-sky-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Смачивание (θ = 0°)
            </button>
            <button
              type="button"
              onClick={() => onParamsChange({ theta: 140 })}
              className={`rounded-lg border px-2.5 py-1 font-medium transition ${
                metrics.wetting === 'nonwetting'
                  ? 'border-rose-500/60 bg-rose-500/15 text-rose-700 dark:border-rose-400/60 dark:text-rose-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Несмачивание (θ = 140°)
            </button>
          </div>
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            h = 2σcosθ / (ρgr)
          </span>
        </div>
      ) : null}
    </div>
  );
}