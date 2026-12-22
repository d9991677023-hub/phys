import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeCollision1DMetrics,
  createInitialCollision1DState,
  drawCollision1DScene,
  stepCollision1DState,
  type Collision1DParams,
  type Collision1DState,
  type CollisionType,
} from './collision1d';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

function resolveCollisionType(visualOptions?: Record<string, unknown>): CollisionType {
  return visualOptions?.collisionType === 'elastic' ? 'elastic' : 'inelastic';
}

export function Collision1DScene({
  params,
  symbols,
  visualOptions,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const [collisionType, setCollisionType] = useState<CollisionType>(() =>
    resolveCollisionType(visualOptions),
  );

  useEffect(() => {
    setCollisionType(resolveCollisionType(visualOptions));
  }, [visualOptions]);

  const colParams: Collision1DParams = useMemo(
    () => ({
      m1: params.m1 ?? 2,
      v1: params.v1 ?? 6,
      m2: params.m2 ?? 4,
      v2: params.v2 ?? 0,
      trackLength: params.trackLength ?? 10,
      collisionType,
    }),
    [params.m1, params.v1, params.m2, params.v2, params.trackLength, collisionType],
  );

  const [state, setState] = useState<Collision1DState>(() =>
    createInitialCollision1DState(),
  );
  const paramsRef = useRef(colParams);
  paramsRef.current = colParams;

  const resetKey = `${colParams.m1}|${colParams.v1}|${colParams.m2}|${colParams.v2}|${colParams.collisionType}`;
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
        theme,
      });
    },
    [colParams, state, symbols, theme],
  );

  const metrics = useMemo(() => computeCollision1DMetrics(colParams), [colParams]);
  const colorM1 = symbols.m1?.color ?? '#f59e0b';
  const colorM2 = symbols.m2?.color ?? '#c084fc';
  const colorU = symbols.u?.color ?? '#4ade80';

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={210}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, colParams, symbols]}
        ariaLabel="Столкновение двух тележек на горизонтальном рельсе"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorM1 }} />
            m₁
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorM2 }} />
            m₂
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorU }} />
            {collisionType === 'inelastic'
              ? `u = ${metrics.u.toFixed(1).replace('.', ',')}`
              : `v₁'=${metrics.v1After.toFixed(1).replace('.', ',')} v₂'=${metrics.v2After.toFixed(1).replace('.', ',')}`}
          </span>
        </div>

        <div
          className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
          role="group"
          aria-label="Тип удара"
        >
          <button
            type="button"
            onClick={() => setCollisionType('inelastic')}
            aria-pressed={collisionType === 'inelastic'}
            className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition ${
              collisionType === 'inelastic'
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Неупругий
          </button>
          <button
            type="button"
            onClick={() => setCollisionType('elastic')}
            aria-pressed={collisionType === 'elastic'}
            className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition ${
              collisionType === 'elastic'
                ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Упругий
          </button>
        </div>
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
