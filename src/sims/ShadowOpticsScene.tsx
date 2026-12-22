import { useCallback, useEffect, useMemo } from 'react';
import { useTheme } from '../engine/theme';
import type { SimSceneProps } from './registry';
import {
  computeShadowMetrics,
  drawShadowOpticsScene,
  type ShadowOpticsParams,
} from './shadowOptics';
import { SimCanvas } from './SimCanvas';

export function ShadowOpticsScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const shadowParams: ShadowOpticsParams = useMemo(
    () => ({
      source_size: params.source_size ?? 0.4,
      x_obj: params.x_obj ?? 1.5,
      h_obj: params.h_obj ?? 1.0,
      L: params.L ?? 4.0,
    }),
    [params.source_size, params.x_obj, params.h_obj, params.L],
  );

  const metrics = useMemo(() => computeShadowMetrics(shadowParams), [shadowParams]);

  useEffect(() => {
    onSimulationStateChange?.({
      phase: 'idle',
      t: 0,
      x: metrics.xObj,
      y: metrics.umbraH,
    });
  }, [metrics.xObj, metrics.umbraH, onSimulationStateChange]);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawShadowOpticsScene(ctx, width, height, {
        params: shadowParams,
        symbols,
        theme,
      });
    },
    [shadowParams, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={225}
        isRunning={false}
        onStep={() => {}}
        onDraw={handleDraw}
        drawDeps={[shadowParams, symbols, theme]}
        ariaLabel="Построение полной тени и полутени от точечного и протяжённого источника света"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-900 ring-1 ring-purple-400" />
            Полная тень
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-400/50" />
            Полутень
          </span>
        </div>
        <span className="font-mono text-[10px]">
          {metrics.sourceSize <= 0.001 ? 'Полутени нет' : 'Протяжённый свет'}
        </span>
      </div>
    </div>
  );
}