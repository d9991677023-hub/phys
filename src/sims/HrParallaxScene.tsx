import { useCallback, useEffect, useMemo } from 'react';
import { useTheme } from '../engine/theme';
import {
  computeParallaxMetrics,
  drawHrParallaxScene,
  type HrParallaxParams,
} from './hrParallax';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function HrParallaxScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const hrParams: HrParallaxParams = useMemo(
    () => ({
      D: params.D ?? 4,
      T_star: params.T_star,
    }),
    [params.D, params.T_star],
  );

  const metrics = useMemo(() => computeParallaxMetrics(hrParams), [hrParams]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: 'idle',
      t: 0,
      x: metrics.D,
      y: metrics.pArcsec,
    });
  }, [metrics.D, metrics.pArcsec, onSimulationStateChange]);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawHrParallaxScene(ctx, width, height, {
        params: hrParams,
        symbols,
        theme,
      });
    },
    [hrParams, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={240}
        isRunning={false}
        onStep={() => {}}
        onDraw={handleDraw}
        drawDeps={[hrParams, symbols, theme]}
        ariaLabel="Схема годичного параллакса и диаграмма Герцшпрунга–Рассела"
      />
      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span>Класс: {metrics.spectralClass}</span>
        <span className="font-mono text-[10px]">
          1 пк ≈ 3,26 св. лет · p″ = 1/D
        </span>
      </div>
    </div>
  );
}