import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseLocalizedNumber } from '../engine/expr';
import { useTheme } from '../engine/theme';
import {
  compareTargetDistance,
  computeProjectileMetrics,
  createInitialProjectileState,
  drawProjectileScene,
  stepProjectileState,
  type ProjectileParams,
  type ProjectileState,
} from './projectileMotion';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

const DEFAULT_COMPARISON_TOLERANCE_METERS = 2;

export function ProjectileMotionScene({
  params,
  symbols,
  mode = 'explore',
  onParamsChange,
  onSimulationStateChange,
  autoLaunch = false,
  launchTrigger,
  hideGuessInput = false,
  comparisonTolerance = DEFAULT_COMPARISON_TOLERANCE_METERS,
}: SimSceneProps) {
  const { theme } = useTheme();
  const projectileParams: ProjectileParams = useMemo(
    () => ({
      v0: params.v0 ?? 20,
      alphaDeg: params.alpha ?? 45,
      g: params.g ?? 9.81,
      y0: params.y0 ?? 0,
    }),
    [params.v0, params.alpha, params.g, params.y0],
  );

  const targetDistance =
    mode === 'compare_target_distance'
      ? Number.isFinite(params.L_guess)
        ? params.L_guess!
        : 20
      : null;

  const [guessInput, setGuessInput] = useState(() =>
    targetDistance !== null ? String(targetDistance).replace('.', ',') : '',
  );

  const [state, setState] = useState<ProjectileState>(() => {
    const initial = createInitialProjectileState(projectileParams);
    return autoLaunch ? { ...initial, phase: 'running' } : initial;
  });
  const paramsRef = useRef(projectileParams);
  paramsRef.current = projectileParams;

  const resetTimerKey = `${projectileParams.v0}|${projectileParams.alphaDeg}|${projectileParams.g}|${projectileParams.y0}`;
  const prevKeyRef = useRef(resetTimerKey);
  const prevLaunchTriggerRef = useRef(launchTrigger);

  useEffect(() => {
    if (prevKeyRef.current !== resetTimerKey) {
      prevKeyRef.current = resetTimerKey;
      const initial = createInitialProjectileState(projectileParams);
      setState(autoLaunch ? { ...initial, phase: 'running' } : initial);
    }
  }, [resetTimerKey, projectileParams, autoLaunch]);

  useEffect(() => {
    if (
      launchTrigger !== undefined &&
      prevLaunchTriggerRef.current !== launchTrigger
    ) {
      prevLaunchTriggerRef.current = launchTrigger;
      const initial = createInitialProjectileState(projectileParams);
      setState({ ...initial, phase: 'running' });
    }
  }, [launchTrigger, projectileParams]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: state.phase,
      t: state.t,
      x: state.x,
      y: state.y,
    });
  }, [state.phase, state.t, state.x, state.y, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepProjectileState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawProjectileScene(ctx, width, height, {
        params: projectileParams,
        state,
        symbols,
        mode,
        targetDistance,
        comparisonTolerance,
        theme,
      });
    },
    [projectileParams, state, symbols, mode, targetDistance, comparisonTolerance, theme],
  );

  const handleLaunch = () => {
    const initial = createInitialProjectileState(projectileParams);
    setState({ ...initial, phase: 'running' });
  };

  const handleGuessChange = (raw: string) => {
    setGuessInput(raw);
    const parsed = parseLocalizedNumber(raw);
    if (parsed !== null && parsed >= 0) {
      onParamsChange({ L_guess: parsed });
      if (state.phase === 'landed') {
        setState(createInitialProjectileState(projectileParams));
      }
    }
  };

  const metrics = useMemo(
    () => computeProjectileMetrics(projectileParams),
    [projectileParams],
  );

  const comparison =
    mode === 'compare_target_distance' &&
    state.phase === 'landed' &&
    targetDistance !== null
      ? compareTargetDistance(
          metrics.range,
          targetDistance,
          comparisonTolerance,
        )
      : null;

  const colorV = symbols.v0?.color ?? symbols.v?.color ?? '#f8fafc';
  const colorVx = symbols.vx?.color ?? '#38bdf8';
  const colorVy = symbols.vy?.color ?? '#34d399';

  return (
    <div className="flex flex-col gap-3">
      <SimCanvas
        height={230}
        isRunning={state.phase === 'running'}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, projectileParams, symbols, mode, targetDistance]}
        ariaLabel="Траектория броска под углом к горизонту"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colorV }}
            />
            v
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colorVx }}
            />
            vₓ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colorVy }}
            />
            vᵧ
          </span>
        </div>

        <span className="font-mono text-slate-500 dark:text-slate-400">
          t = {state.t.toFixed(2).replace('.', ',')} с
        </span>
      </div>

      {mode === 'compare_target_distance' && (!hideGuessInput || comparison) ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
          {!hideGuessInput ? (
            <>
              <label
                htmlFor="projectile-guess-input"
                className="flex items-center justify-between gap-3 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <span>Твоя оценка дальности L_guess (м)</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">флажок</span>
              </label>
              <input
                id="projectile-guess-input"
                type="text"
                inputMode="decimal"
                value={guessInput}
                onChange={(event) => handleGuessChange(event.target.value)}
                placeholder="Например: 35,3"
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-sky-400"
              />
            </>
          ) : null}

          {comparison ? (
            <div
              role="status"
              aria-live="polite"
              className={`${hideGuessInput ? '' : 'mt-2.5 '}rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                comparison.status === 'hit'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:border-rose-400/40 dark:text-rose-200'
              }`}
            >
              {comparison.status === 'hit' ? (
                <span>
                  Точно! Дальность составила{' '}
                  {comparison.actual.toFixed(1).replace('.', ',')} м (погрешность{' '}
                  {Math.abs(comparison.delta).toFixed(1).replace('.', ',')} м).
                </span>
              ) : comparison.status === 'undershoot' ? (
                <span>
                  Недолёт! Тело упало на{' '}
                  {Math.abs(comparison.delta).toFixed(1).replace('.', ',')} м
                  ближе флажка (L ={' '}
                  {comparison.actual.toFixed(1).replace('.', ',')} м).
                </span>
              ) : (
                <span>
                  Перелёт! Тело упало на{' '}
                  {Math.abs(comparison.delta).toFixed(1).replace('.', ',')} м
                  дальше флажка (L ={' '}
                  {comparison.actual.toFixed(1).replace('.', ',')} м).
                </span>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        onClick={handleLaunch}
        className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99]"
      >
        {state.phase === 'idle' ? 'Запустить' : 'Повторить'}
      </button>
    </div>
  );
}
