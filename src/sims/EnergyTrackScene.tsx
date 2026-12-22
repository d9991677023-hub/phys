import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeEnergyTrackEnergies,
  createInitialEnergyTrackState,
  drawEnergyTrackScene,
  stepEnergyTrackState,
  type EnergyTrackParams,
  type EnergyTrackState,
} from './energyTrack';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function EnergyTrackScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const trackParams: EnergyTrackParams = useMemo(
    () => ({
      h: params.h ?? 5,
      m: params.m ?? 2,
      mu: params.mu ?? 0,
      g: params.g ?? 10,
    }),
    [params.h, params.m, params.mu, params.g],
  );

  const [state, setState] = useState<EnergyTrackState>(() =>
    createInitialEnergyTrackState(),
  );
  const paramsRef = useRef(trackParams);
  paramsRef.current = trackParams;

  const resetKey = `${trackParams.h}|${trackParams.m}|${trackParams.mu}|${trackParams.g}`;
  const prevKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevKeyRef.current !== resetKey) {
      prevKeyRef.current = resetKey;
      setState(createInitialEnergyTrackState());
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
      x: state.u,
      y: 0,
    });
  }, [state.phase, state.t, state.u, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepEnergyTrackState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawEnergyTrackScene(ctx, width, height, {
        params: trackParams,
        state,
        symbols,
        theme,
      });
    },
    [trackParams, state, symbols, theme],
  );

  const energies = computeEnergyTrackEnergies(trackParams, state);
  const colorEp = symbols.Ep?.color ?? '#38bdf8';
  const colorEk = symbols.Ek?.color ?? '#34d399';
  const colorQ = symbols.Q?.color ?? '#fb7185';

  return (
    <div className="flex flex-col gap-3">
      <SimCanvas
        height={240}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, trackParams, symbols]}
        ariaLabel="Движение тележки по горке с живыми столбиками энергий Ep, Ek и Q"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorEp }} />
            Ep
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorEk }} />
            Ek
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorQ }} />
            Q (трение)
          </span>
        </div>

        <span className="font-mono text-slate-500 dark:text-slate-400">
          Ep+Ek+Q = {energies.E_total.toFixed(0)} Дж
        </span>
      </div>

      <button
        type="button"
        onClick={() =>
          setState({ ...createInitialEnergyTrackState(), phase: 'running' })
        }
        className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
      >
        {state.phase === 'idle' ? 'Запустить' : 'Повторить'}
      </button>
    </div>
  );
}
