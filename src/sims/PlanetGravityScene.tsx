import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computePlanetGravityMetrics,
  createInitialPlanetGravityState,
  drawPlanetGravityScene,
  stepPlanetGravityState,
  type PlanetGravityParams,
  type PlanetGravityState,
} from './planetGravity';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

const PLANET_PRESETS: ReadonlyArray<{ label: string; M_rel: number; R_rel: number }> = [
  { label: 'Луна', M_rel: 0.012, R_rel: 0.27 },
  { label: 'Марс', M_rel: 0.107, R_rel: 0.53 },
  { label: 'Земля', M_rel: 1, R_rel: 1 },
];

export function PlanetGravityScene({
  params,
  symbols,
  launchTrigger = 0,
  onParamsChange,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const gravParams: PlanetGravityParams = useMemo(
    () => ({
      M_rel: params.M_rel ?? 1,
      R_rel: params.R_rel ?? 1,
      m: params.m ?? 10,
    }),
    [params.M_rel, params.R_rel, params.m],
  );

  const [state, setState] = useState<PlanetGravityState>(() =>
    createInitialPlanetGravityState(),
  );
  const paramsRef = useRef(gravParams);
  paramsRef.current = gravParams;
  const metrics = useMemo(() => computePlanetGravityMetrics(gravParams), [gravParams]);

  // Reset ball to top when planet parameters change
  useEffect(() => {
    setState(createInitialPlanetGravityState());
  }, [gravParams.M_rel, gravParams.R_rel]);

  useEffect(() => {
    if (launchTrigger > 0) {
      setState({ t: 0, y: 10, phase: 'running' });
    }
  }, [launchTrigger]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: state.phase,
      t: state.t,
      x: metrics.g,
      y: state.y,
    });
  }, [state.phase, state.t, state.y, metrics.g, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepPlanetGravityState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawPlanetGravityScene(ctx, width, height, {
        params: gravParams,
        state,
        symbols,
        theme,
      });
    },
    [gravParams, state, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={230}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, gravParams, symbols, theme]}
        ariaLabel="Свободное падение и вес тела на планете с заданными массой и радиусом"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          {PLANET_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                onParamsChange({
                  M_rel: Number(preset.M_rel.toFixed(2)),
                  R_rel: Number(preset.R_rel.toFixed(2)),
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setState({ t: 0, y: 10, phase: 'running' })}
          className="rounded-lg bg-sky-500 px-3 py-1 font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          {state.phase === 'idle' ? 'Запустить' : 'Повторить'}
        </button>
      </div>
    </div>
  );
}