import { useCallback, useEffect, useMemo } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeRefractionMetrics,
  drawRayRefractionScene,
  type RayRefractionParams,
} from './rayRefraction';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function RayRefractionScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const refrParams: RayRefractionParams = useMemo(
    () => ({
      n1: params.n1 ?? 1.5,
      n2: params.n2 ?? 1.0,
      alpha: params.alpha ?? 30,
    }),
    [params.n1, params.n2, params.alpha],
  );

  const metrics = useMemo(() => computeRefractionMetrics(refrParams), [refrParams]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: 'idle',
      t: 0,
      x: metrics.alphaDeg,
      y: metrics.betaDeg ?? 90,
    });
  }, [metrics.alphaDeg, metrics.betaDeg, onSimulationStateChange]);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawRayRefractionScene(ctx, width, height, {
        params: refrParams,
        symbols,
        theme,
      });
    },
    [refrParams, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={225}
        isRunning={false}
        onStep={() => {}}
        onDraw={handleDraw}
        drawDeps={[refrParams, symbols, theme]}
        ariaLabel="Закон отражения, преломления Снеллиуса и полное внутреннее отражение"
      />
      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span>n₁·sin(α) = n₂·sin(β)</span>
        <span className="font-mono text-[10px]">
          {metrics.isTIR
            ? `α ≥ α₀ (${metrics.criticalAngleDeg?.toFixed(1).replace('.', ',')}°)`
            : `γ = ${metrics.gammaDeg.toFixed(0)}°, β = ${metrics.betaDeg?.toFixed(1).replace('.', ',')}°`}
        </span>
      </div>
    </div>
  );
}