import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import { getReadableColor } from './canvasTheme';
import {
  classifyMatterState,
  computeVaporMetrics,
  createInitialPhaseStatesState,
  drawPhaseStatesScene,
  STATE_LABELS,
  stepPhaseStatesState,
  type PhaseStatesMode,
  type PhaseStatesParams,
  type PhaseStatesState,
} from './phaseStates';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

function resolveMode(visualOptions?: Record<string, unknown>): PhaseStatesMode {
  return visualOptions?.mode === 'vapor' ? 'vapor' : 'states';
}

export function PhaseStatesScene({
  params,
  symbols,
  visualOptions,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const mode = resolveMode(visualOptions);
  const phaseParams: PhaseStatesParams = useMemo(
    () => ({
      T: params.T ?? (mode === 'vapor' ? 298 : 320),
      p: params.p,
      mode,
    }),
    [params.T, params.p, mode],
  );

  const [state, setState] = useState<PhaseStatesState>(() =>
    createInitialPhaseStatesState(),
  );
  const paramsRef = useRef(phaseParams);
  paramsRef.current = phaseParams;

  const matter = classifyMatterState(phaseParams.T);
  const vaporMetrics = mode === 'vapor' ? computeVaporMetrics(phaseParams) : null;

  useEffect(() => {
    onSimulationStateChange?.({
      phase: state.running ? 'running' : 'idle',
      t: state.t,
      x: phaseParams.T,
      y: 0,
    });
  }, [state.running, state.t, phaseParams.T, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepPhaseStatesState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawPhaseStatesScene(ctx, width, height, {
        params: phaseParams,
        state,
        symbols,
        theme,
      });
    },
    [phaseParams, state, symbols, theme],
  );

  const colorIon = getReadableColor(symbols.ion?.color ?? '#fb7185', theme);
  const colorElectron = getReadableColor(symbols.electron?.color ?? '#38bdf8', theme);

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={220}
        isRunning={state.running}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, phaseParams, symbols, theme]}
        ariaLabel={
          mode === 'vapor'
            ? 'Модель испарения, конденсации и относительной влажности пара'
            : 'Микроскопическая модель агрегатных состояний вещества'
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        {mode === 'vapor' && vaporMetrics ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="font-semibold text-rose-500 dark:text-rose-400">↑</span>
              Испарение
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="font-semibold text-sky-500 dark:text-sky-400">↓</span>
              Конденсация
            </span>
            {vaporMetrics.isSaturated ? (
              <span className="rounded-md border border-cyan-500/40 bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:border-cyan-400/40 dark:bg-cyan-500/15 dark:text-cyan-300">
                Роса (100%)
              </span>
            ) : null}
          </div>
        ) : matter === 'plasma' ? (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colorIon }} />
              Ионы (+)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorElectron }} />
              Электроны (−)
            </span>
          </div>
        ) : (
          <span>Состояние: {STATE_LABELS[matter]}</span>
        )}

        <button
          type="button"
          onClick={() => setState((prev) => ({ ...prev, running: !prev.running }))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {state.running ? 'Пауза' : 'Продолжить'}
        </button>
      </div>
    </div>
  );
}
