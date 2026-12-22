import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeNewtonDynamics,
  createInitialNewtonDynamicsState,
  drawNewtonDynamicsScene,
  stepNewtonDynamicsState,
  type NewtonDynamicsParams,
  type NewtonDynamicsState,
} from './newtonDynamics';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function NewtonDynamicsScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const nParams: NewtonDynamicsParams = useMemo(
    () => ({
      m: params.m ?? 2,
      F1: params.F1 ?? 10,
      F2: params.F2 ?? 4,
      v0: params.v0 ?? 0,
      trackLength: params.trackLength ?? 20,
    }),
    [params.m, params.F1, params.F2, params.v0, params.trackLength],
  );

  const [state, setState] = useState<NewtonDynamicsState>(() =>
    createInitialNewtonDynamicsState(nParams),
  );
  const paramsRef = useRef(nParams);
  paramsRef.current = nParams;

  const resetKey = `${nParams.m}|${nParams.F1}|${nParams.F2}|${nParams.v0}|${nParams.trackLength}`;
  const prevKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevKeyRef.current !== resetKey) {
      prevKeyRef.current = resetKey;
      setState(createInitialNewtonDynamicsState(nParams));
    }
  }, [resetKey, nParams]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase:
        state.phase === 'stopped'
          ? 'landed'
          : state.phase === 'running'
            ? 'running'
            : 'idle',
      t: state.t,
      x: state.x,
      y: 0,
    });
  }, [state.phase, state.t, state.x, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepNewtonDynamicsState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawNewtonDynamicsScene(ctx, width, height, {
        params: nParams,
        state,
        symbols,
        theme,
      });
    },
    [nParams, state, symbols, theme],
  );

  const metrics = computeNewtonDynamics(nParams);
  const colorF1 = symbols.F1?.color ?? '#38bdf8';
  const colorF2 = symbols.F2?.color ?? '#fb7185';
  const colorFres = symbols.F_res?.color ?? '#fbbf24';
  const colorA = symbols.a?.color ?? '#34d399';

  return (
    <div className="flex flex-col gap-3">
      <SimCanvas
        height={210}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, nParams, symbols]}
        ariaLabel="Брусок на гладкой поверхности под действием двух противоположных горизонтальных сил"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorF1 }} />
            F₁
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorF2 }} />
            F₂
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorFres }} />
            Fрез
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorA }} />
            a
          </span>
        </div>

        <span className="font-mono text-slate-500 dark:text-slate-400">
          {metrics.isBalanced ? 'Силы скомпенсированы' : `t = ${state.t.toFixed(2).replace('.', ',')} с`}
        </span>
      </div>

      <button
        type="button"
        onClick={() =>
          setState({ ...createInitialNewtonDynamicsState(nParams), phase: 'running' })
        }
        className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
      >
        {state.phase === 'idle' ? 'Запустить' : 'Повторить'}
      </button>
    </div>
  );
}
