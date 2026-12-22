import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeHookeMetrics,
  createInitialHookeDeformationState,
  drawHookeDeformationScene,
  stepHookeDeformationState,
  type HookeDeformationParams,
  type HookeDeformationState,
} from './hookeDeformation';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function HookeDeformationScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const hookeParams: HookeDeformationParams = useMemo(
    () => ({
      k: params.k ?? 200,
      F: params.F ?? 10,
    }),
    [params.k, params.F],
  );

  const [state, setState] = useState<HookeDeformationState>(() =>
    createInitialHookeDeformationState(hookeParams),
  );
  const paramsRef = useRef(hookeParams);
  paramsRef.current = hookeParams;

  const metrics = useMemo(() => computeHookeMetrics(hookeParams), [hookeParams]);

  useEffect(() => {
    setState((prev) =>
      Math.abs(prev.currentDxCm - metrics.dxCm) > 0.05
        ? { ...prev, running: true }
        : prev,
    );
  }, [metrics.dxCm]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: state.running ? 'running' : 'idle',
      t: 0,
      x: metrics.dxCm,
      y: metrics.F,
    });
  }, [state.running, metrics.dxCm, metrics.F, onSimulationStateChange]);

  const handleStep = useCallback((dt: number) => {
    setState((prev) => stepHookeDeformationState(prev, paramsRef.current, dt));
  }, []);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawHookeDeformationScene(ctx, width, height, {
        params: hookeParams,
        state,
        symbols,
        theme,
      });
    },
    [hookeParams, state, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={230}
        isRunning={state.running}
        onStep={handleStep}
        onDraw={handleDraw}
        drawDeps={[state, hookeParams, symbols, theme]}
        ariaLabel="Растяжение пружины по закону Гука и график зависимости силы от удлинения"
      />
      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span>Закрашенная площадь под графиком = энергия Eₚ</span>
        <span className="font-mono font-medium">
          Eₚ = {metrics.energyJ.toFixed(2).replace('.', ',')} Дж
        </span>
      </div>
    </div>
  );
}