import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeInclinedPlaneForces,
  createInitialInclinedPlaneState,
  drawInclinedPlaneScene,
  stepInclinedPlaneState,
  type InclinedPlaneParams,
  type InclinedPlaneState,
} from './inclinedPlane';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function InclinedPlaneScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const planeParams: InclinedPlaneParams = useMemo(
    () => ({
      angleDeg: params.alpha ?? 30,
      mu: params.mu ?? 0.25,
      m: params.m ?? 2,
      g: params.g ?? 9.81,
      planeLength: params.planeLength ?? 6,
    }),
    [params.alpha, params.mu, params.m, params.g, params.planeLength],
  );

  const [state, setState] = useState<InclinedPlaneState>(() =>
    createInitialInclinedPlaneState(),
  );
  const paramsRef = useRef(planeParams);
  paramsRef.current = planeParams;

  const resetKey = `${planeParams.angleDeg}|${planeParams.mu}|${planeParams.m}|${planeParams.g}`;
  const prevKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevKeyRef.current !== resetKey) {
      prevKeyRef.current = resetKey;
      setState(createInitialInclinedPlaneState());
    }
  }, [resetKey]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase:
        state.phase === 'stopped'
          ? 'landed'
          : state.phase === 'running'
            ? 'running'
            : 'idle',
      t: state.t,
      x: state.s,
      y: 0,
    });
  }, [state.phase, state.t, state.s, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepInclinedPlaneState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawInclinedPlaneScene(ctx, width, height, {
        params: planeParams,
        state,
        symbols,
        theme,
      });
    },
    [planeParams, state, symbols, theme],
  );

  const forces = useMemo(
    () => computeInclinedPlaneForces(planeParams),
    [planeParams],
  );

  const handleRelease = () => {
    setState({ ...createInitialInclinedPlaneState(), phase: 'running' });
  };

  const colorMg = symbols.mg?.color ?? symbols.m?.color ?? '#fb7185';
  const colorN = symbols.N?.color ?? '#38bdf8';
  const colorFtr = symbols.F_tr?.color ?? '#fbbf24';

  return (
    <div className="flex flex-col gap-3">
      <SimCanvas
        height={240}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, planeParams, symbols]}
        ariaLabel="Тело на наклонной плоскости с векторами сил mg, N и F_тр"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colorMg }}
            />
            mg
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colorN }}
            />
            N
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colorFtr }}
            />
            Fтр
          </span>
        </div>

        <span className="font-mono text-slate-500 dark:text-slate-400">
          {forces.isSliding
            ? `s = ${state.s.toFixed(1).replace('.', ',')} м`
            : 'Равновесие'}
        </span>
      </div>

      <button
        type="button"
        onClick={handleRelease}
        className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
      >
        {state.phase === 'idle' ? 'Отпустить' : 'Повторить'}
      </button>
    </div>
  );
}
