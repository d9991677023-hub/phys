import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeKinematicsAt,
  createInitialKinematics1DState,
  drawKinematics1DScene,
  stepKinematics1DState,
  type Kinematics1DParams,
  type Kinematics1DState,
  type KinematicsGraphMode,
} from './kinematics1d';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

function resolveGraphMode(visualOptions?: Record<string, unknown>): KinematicsGraphMode {
  return visualOptions?.graph === 'x' ? 'x' : 'v';
}

export function Kinematics1DScene({
  params,
  symbols,
  visualOptions,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const kParams: Kinematics1DParams = useMemo(
    () => ({
      v0: params.v0 ?? 0,
      a: params.a ?? 2,
      t_max: params.t_max ?? 4,
      x0: params.x0 ?? 0,
    }),
    [params.v0, params.a, params.t_max, params.x0],
  );

  const initialGraph = resolveGraphMode(visualOptions);
  const [graphMode, setGraphMode] = useState<KinematicsGraphMode>(initialGraph);
  const [state, setState] = useState<Kinematics1DState>(() =>
    createInitialKinematics1DState(),
  );

  const paramsRef = useRef(kParams);
  paramsRef.current = kParams;

  useEffect(() => {
    setGraphMode(resolveGraphMode(visualOptions));
  }, [visualOptions]);

  const resetKey = `${kParams.v0}|${kParams.a}|${kParams.t_max}|${kParams.x0}`;
  const prevKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevKeyRef.current !== resetKey) {
      prevKeyRef.current = resetKey;
      setState(createInitialKinematics1DState());
    }
  }, [resetKey]);

  const current = computeKinematicsAt(kParams, state.t);

  useEffect(() => {
    onSimulationStateChange?.({
      phase:
        state.phase === 'stopped'
          ? 'landed'
          : state.phase === 'running'
            ? 'running'
            : 'idle',
      t: state.t,
      x: current.x,
      y: 0,
    });
  }, [state.phase, state.t, current.x, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepKinematics1DState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawKinematics1DScene(ctx, width, height, {
        params: kParams,
        state,
        symbols,
        graphMode,
        theme,
      });
    },
    [kParams, state, symbols, graphMode, theme],
  );

  const colorX = symbols.x?.color ?? '#38bdf8';
  const colorV = symbols.v?.color ?? symbols.v0?.color ?? '#34d399';
  const colorA = symbols.a?.color ?? '#fb923c';

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={280}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, kParams, symbols, graphMode]}
        ariaLabel="Движение тела по оси X и синхронный график скорости или координаты"
      />

      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorX }} />
            x
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorV }} />
            v
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorA }} />
            a
          </span>
        </div>

        <div
          className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
          role="group"
          aria-label="Выбор графика"
        >
          <button
            type="button"
            onClick={() => setGraphMode('v')}
            aria-pressed={graphMode === 'v'}
            className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
              graphMode === 'v'
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            v(t)
          </button>
          <button
            type="button"
            onClick={() => setGraphMode('x')}
            aria-pressed={graphMode === 'x'}
            className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
              graphMode === 'x'
                ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            x(t)
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setState({ t: 0, phase: 'running' })}
        className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
      >
        {state.phase === 'idle' ? 'Запустить' : 'Повторить'}
      </button>
    </div>
  );
}
