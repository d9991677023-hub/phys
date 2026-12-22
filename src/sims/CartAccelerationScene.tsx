import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeCartAcceleration,
  createInitialCartState,
  drawCartScene,
  stepCartState,
  type CartParams,
  type CartState,
} from './cartAcceleration';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function CartAccelerationScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const cartParams: CartParams = useMemo(
    () => ({
      F: params.F ?? 0,
      m: params.m ?? 2,
      v0: params.v0 ?? 0,
      trackLength: params.trackLength ?? 20,
    }),
    [params.F, params.m, params.v0, params.trackLength],
  );

  const [state, setState] = useState<CartState>(() =>
    createInitialCartState(cartParams),
  );
  const paramsRef = useRef(cartParams);
  paramsRef.current = cartParams;

  const resetKey = `${cartParams.F}|${cartParams.m}|${cartParams.v0}|${cartParams.trackLength}`;
  const prevKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevKeyRef.current !== resetKey) {
      prevKeyRef.current = resetKey;
      setState(createInitialCartState(cartParams));
    }
  }, [resetKey, cartParams]);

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
    setState((prev) => stepCartState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawCartScene(ctx, width, height, {
        params: cartParams,
        state,
        symbols,
        theme,
      });
    },
    [cartParams, state, symbols, theme],
  );

  const a = computeCartAcceleration(cartParams);
  const colorF = symbols.F?.color ?? '#38bdf8';
  const colorM = symbols.m?.color ?? '#fbbf24';
  const colorA = symbols.a?.color ?? '#34d399';
  const colorV = symbols.v?.color ?? symbols.v0?.color ?? '#a78bfa';

  return (
    <div className="flex flex-col gap-3">
      <SimCanvas
        height={185}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, cartParams, symbols]}
        ariaLabel="Движение тележки по горизонтальному рельсу"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          {Math.abs(cartParams.F) > 0.01 ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorF }} />
                F
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorM }} />
                m
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorA }} />
                a
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorV }} />
              Равномерное движение (a = 0)
            </span>
          )}
        </div>

        <span className="font-mono text-slate-500 dark:text-slate-400">
          t = {state.t.toFixed(2).replace('.', ',')} с
          {Math.abs(a) > 0.01 ? ` • a = ${a.toFixed(1).replace('.', ',')}` : ''}
        </span>
      </div>

      <button
        type="button"
        onClick={() =>
          setState({ ...createInitialCartState(cartParams), phase: 'running' })
        }
        className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
      >
        {state.phase === 'idle' ? 'Запустить' : 'Повторить'}
      </button>
    </div>
  );
}
