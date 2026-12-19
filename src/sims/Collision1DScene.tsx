import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeCollision1DMetrics,
  createInitialCollision1DState,
  drawCollision1DScene,
  stepCollision1DState,
  type Collision1DParams,
  type Collision1DState,
} from './collision1d';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function Collision1DScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const colParams: Collision1DParams = useMemo(
    () => ({
      m1: params.m1 ?? 2,
      v1: params.v1 ?? 6,
      m2: params.m2 ?? 4,
      v2: params.v2 ?? 0,
      trackLength: params.trackLength ?? 10,
    }),
    [params.m1, params.v1, params.m2, params.v2, params.trackLength],
  );

  const [state, setState] = useState<Collision1DState>(() =>
    createInitialCollision1DState(),
  );
  const paramsRef = useRef(colParams);
  paramsRef.current = colParams;

  const resetKey = `${colParams.m1}|${colParams.v1}|${colParams.m2}|${colParams.v2}`;
  const prevKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevKeyRef.current !== resetKey) {
      prevKeyRef.current = resetKey;
      setState(createInitialCollision1DState());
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
      x: state.x1,
      y: 0,
    });
  }, [state.phase, state.t, state.x1, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepCollision1DState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawCollision1DScene(ctx, width, height, {
        params: colParams,
        state,
        symbols,
      });
    },
    [colParams, state, symbols],
  );

  const metrics = useMemo(() => computeCollision1DMetrics(colParams), [colParams]);
  const colorM1 = symbols.m1?.color ?? '#f59e0b';
  const colorM2 = symbols.m2?.color ?? '#c084fc';
  const colorU = symbols.u?.color ?? '#4ade80';

  return (
    <div className="flex flex-col gap-3">
      <SimCanvas
        height={195}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, colParams, symbols]}
        ariaLabel="Столкновение и сцепка двух тележек на горизонтальном рельсе"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorM1 }} />
            m₁
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorM2 }} />
            m₂
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorU }} />
            u = {metrics.u.toFixed(2).replace('.', ',')} м/с
          </span>
        </div>

        <span className="font-mono text-slate-400">
          {state.collided ? 'Сцеплены' : 'До удара'}
        </span>
      </div>

      <button
        type="button"
        onClick={() =>
          setState({ ...createInitialCollision1DState(), phase: 'running' })
        }
        className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
      >
        {state.phase === 'idle' ? 'Запустить' : 'Повторить'}
      </button>
    </div>
  );
}
