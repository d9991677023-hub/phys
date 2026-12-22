import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeOscillatorMetrics,
  createInitialOscillatorState,
  drawOscillatorResonanceScene,
  stepOscillatorState,
  type OscillatorParams,
  type OscillatorState,
} from './oscillatorResonance';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function OscillatorResonanceScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const oscParams: OscillatorParams = useMemo(
    () => ({
      m: params.m ?? 1,
      k: params.k ?? 40,
      f_ext: params.f_ext ?? 0.4,
      gamma: params.gamma_val ?? params.gamma ?? 0.25,
    }),
    [params.m, params.k, params.f_ext, params.gamma_val, params.gamma],
  );

  const [state, setState] = useState<OscillatorState>(() =>
    createInitialOscillatorState(),
  );

  const metrics = useMemo(() => computeOscillatorMetrics(oscParams), [oscParams]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: state.running ? 'running' : 'idle',
      t: state.t,
      x: metrics.normalizedAmp,
      y: 0,
    });
  }, [state.running, state.t, metrics.normalizedAmp, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepOscillatorState(prev, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawOscillatorResonanceScene(ctx, width, height, {
        params: oscParams,
        state,
        symbols,
        theme,
      });
    },
    [oscParams, state, symbols, theme],
  );

  const colorF0 = symbols.f0?.color ?? '#fbbf24';
  const colorFext = symbols.f_ext?.color ?? '#34d399';
  const colorA = symbols.A?.color ?? '#c084fc';

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={240}
        isRunning={state.running}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, oscParams, symbols]}
        ariaLabel="Пружинный маятник и резонансная кривая амплитуды от частоты"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorF0 }} />
            f₀ = {metrics.f0.toFixed(2).replace('.', ',')} Гц
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorFext }} />
            fвн
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorA }} />
            A(f)
          </span>
        </div>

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
