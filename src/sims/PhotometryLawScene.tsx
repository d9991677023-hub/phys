import { useCallback, useEffect, useMemo } from 'react';
import { useTheme } from '../engine/theme';
import {
  computePhotometryMetrics,
  drawPhotometryLawScene,
  type PhotometryParams,
} from './photometryLaw';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function PhotometryLawScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const photoParams: PhotometryParams = useMemo(
    () => ({
      I: params.I ?? 400,
      r: params.r ?? 2.0,
      alpha: params.alpha ?? 0,
    }),
    [params.I, params.r, params.alpha],
  );

  const metrics = useMemo(() => computePhotometryMetrics(photoParams), [photoParams]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: 'idle',
      t: 0,
      x: metrics.r,
      y: metrics.E,
    });
  }, [metrics.r, metrics.E, onSimulationStateChange]);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawPhotometryLawScene(ctx, width, height, {
        params: photoParams,
        symbols,
        theme,
      });
    },
    [photoParams, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={225}
        isRunning={false}
        onStep={() => {}}
        onDraw={handleDraw}
        drawDeps={[photoParams, symbols, theme]}
        ariaLabel="Закон освещённости и закон обратных квадратов"
      />
      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span>Яркость площадки пропорциональна E = I·cos(α) / r²</span>
        <span className="font-mono text-[10px]">
          {metrics.E.toFixed(0)} лк
        </span>
      </div>
    </div>
  );
}