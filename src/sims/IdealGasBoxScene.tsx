import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import { getReadableColor } from './canvasTheme';
import {
  computeIdealGasPressureKpa,
  computeThermoMetrics,
  createInitialIdealGasBoxState,
  drawIdealGasBoxScene,
  stepIdealGasBoxState,
  type IdealGasBoxMode,
  type IdealGasBoxParams,
  type IdealGasBoxState,
  type IsoprocessType,
  type ThermoSubmode,
} from './idealGasBox';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

function resolveMode(visualOptions?: Record<string, unknown>): IdealGasBoxMode {
  if (visualOptions?.mode === 'isoprocess') return 'isoprocess';
  if (visualOptions?.mode === 'thermo') return 'thermo';
  return 'mkt';
}

function resolveProcessType(visualOptions?: Record<string, unknown>): IsoprocessType {
  if (visualOptions?.processType === 'isobar') return 'isobar';
  if (visualOptions?.processType === 'isochor') return 'isochor';
  return 'isotherm';
}

function resolveThermoSubmode(visualOptions?: Record<string, unknown>): ThermoSubmode {
  return visualOptions?.thermoSubmode === 'carnot' ? 'carnot' : 'first_law';
}

export function IdealGasBoxScene({
  params,
  symbols,
  visualOptions,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const mode = resolveMode(visualOptions);
  const [processType, setProcessType] = useState<IsoprocessType>(() =>
    resolveProcessType(visualOptions),
  );

  useEffect(() => {
    setProcessType(resolveProcessType(visualOptions));
  }, [visualOptions]);

  const gasParams: IdealGasBoxParams = useMemo(
    () => ({
      V: params.V ?? 5,
      T: params.T ?? 300,
      nu: params.nu ?? 1,
      mode,
      processType,
      thermoSubmode: resolveThermoSubmode(visualOptions),
      Q: params.Q,
      A: params.A,
      T1: params.T1,
      T2: params.T2,
    }),
    [
      params.V,
      params.T,
      params.nu,
      params.Q,
      params.A,
      params.T1,
      params.T2,
      mode,
      processType,
      visualOptions,
    ],
  );

  const [state, setState] = useState<IdealGasBoxState>(() =>
    createInitialIdealGasBoxState(gasParams),
  );
  const paramsRef = useRef(gasParams);
  paramsRef.current = gasParams;

  const nuKey = gasParams.nu;
  const prevNuRef = useRef(nuKey);
  useEffect(() => {
    if (prevNuRef.current !== nuKey) {
      prevNuRef.current = nuKey;
      setState(createInitialIdealGasBoxState(gasParams));
    }
  }, [nuKey, gasParams]);

  const pressureKpa = computeIdealGasPressureKpa(gasParams);
  const thermo = computeThermoMetrics(gasParams);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: state.running ? 'running' : 'idle',
      t: state.t,
      x: pressureKpa,
      y: gasParams.V,
    });
  }, [state.running, state.t, pressureKpa, gasParams.V, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepIdealGasBoxState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawIdealGasBoxScene(ctx, width, height, {
        params: gasParams,
        state,
        symbols,
        theme,
      });
    },
    [gasParams, state, symbols, theme],
  );

  const colorP = getReadableColor(symbols.p?.color ?? '#38bdf8', theme);
  const colorT = getReadableColor(symbols.T?.color ?? '#fb7185', theme);
  const colorV = getReadableColor(symbols.V?.color ?? '#34d399', theme);
  const colorQ = getReadableColor(symbols.Q?.color ?? '#fb7185', theme);
  const colorDU = getReadableColor(symbols.dU?.color ?? '#fbbf24', theme);
  const colorA = getReadableColor(symbols.A?.color ?? '#34d399', theme);

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={240}
        isRunning={state.running}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, gasParams, symbols, theme]}
        ariaLabel={
          mode === 'isoprocess'
            ? 'Цилиндр с поршнем и синхронный график изопроцесса p(V)'
            : mode === 'thermo'
              ? 'Термодинамический цилиндр и баланс Q = ΔU + A'
              : 'Цилиндр с поршнем и идеальным газом, манометр и термометр'
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        {mode === 'isoprocess' ? (
          <div
            className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
            role="group"
            aria-label="Выбор изопроцесса"
          >
            {(
              [
                ['isotherm', 'T=const'],
                ['isobar', 'p=const'],
                ['isochor', 'V=const'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={processType === key}
                onClick={() => setProcessType(key)}
                className={`rounded-md px-2 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                  processType === key
                    ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : mode === 'thermo' ? (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorQ }} />
              Q={thermo.Q}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorDU }} />
              ΔU={thermo.deltaU}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorA }} />
              A={thermo.A}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorP }} />
              p = {pressureKpa.toFixed(0)} кПа
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorT }} />
              T
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorV }} />
              V
            </span>
          </div>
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
