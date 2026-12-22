import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';
import {
  computeDopplerMetrics,
  computeHubbleMetrics,
  createInitialWaveDopplerState,
  drawWaveDopplerScene,
  stepWaveDopplerState,
  type WaveDopplerMode,
  type WaveDopplerParams,
  type WaveDopplerState,
} from './waveDoppler';

function resolveMode(visualOptions?: Record<string, unknown>): WaveDopplerMode {
  return visualOptions?.mode === 'redshift' ? 'redshift' : 'sound';
}

export function WaveDopplerScene({
  params,
  symbols,
  visualOptions,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const mode = resolveMode(visualOptions);

  const dopplerParams: WaveDopplerParams = useMemo(
    () => ({
      f0: params.f0 ?? 440,
      v_wave: params.v_wave ?? 340,
      v_s: params.v_s ?? 0,
      r_mpc: params.r_mpc ?? 200,
      H: params.H ?? 70,
      mode,
    }),
    [params.f0, params.v_wave, params.v_s, params.r_mpc, params.H, mode],
  );

  const [state, setState] = useState<WaveDopplerState>(() =>
    createInitialWaveDopplerState(),
  );
  const metrics = useMemo(() => computeDopplerMetrics(dopplerParams), [dopplerParams]);
  const hubbleMetrics = useMemo(() => computeHubbleMetrics(dopplerParams), [dopplerParams]);
  const paramsRef = useRef(dopplerParams);
  paramsRef.current = dopplerParams;

  useEffect(() => {
    onSimulationStateChange?.({
      phase: state.running ? 'running' : 'idle',
      t: state.t,
      x: dopplerParams.v_s,
      y: metrics.fFront,
    });
  }, [state.running, state.t, dopplerParams.v_s, metrics.fFront, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepWaveDopplerState(prev, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawWaveDopplerScene(ctx, width, height, {
        params: dopplerParams,
        state,
        symbols,
        theme,
      });
    },
    [dopplerParams, state, symbols, theme],
  );

  const isRunning = mode === 'redshift' ? false : state.running;

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={240}
        isRunning={isRunning}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, dopplerParams, symbols, theme]}
        ariaLabel={
          mode === 'redshift'
            ? 'Модель космологического красного смещения и закона Хаббла'
            : 'Модель эффекта Доплера для звуковых волн и осциллограмма'
        }
      />

      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span className="font-mono text-[10px]">
          {mode === 'redshift'
            ? `v = ${hubbleMetrics.vKms.toFixed(0)} км/с · z = ${hubbleMetrics.z.toFixed(3).replace('.', ',')}`
            : `f′ = ${metrics.fFront.toFixed(0)} Гц (сзади ${metrics.fBack.toFixed(0)} Гц)`}
        </span>

        {mode !== 'redshift' ? (
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, running: !prev.running }))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {state.running ? 'Пауза' : 'Продолжить'}
          </button>
        ) : (
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            H = {hubbleMetrics.H} км/(с·Мпк)
          </span>
        )}
      </div>
    </div>
  );
}