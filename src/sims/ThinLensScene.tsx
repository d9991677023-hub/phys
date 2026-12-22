import { useCallback, useEffect, useMemo } from 'react';
import { useTheme } from '../engine/theme';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';
import {
  computeTelescopeMetrics,
  computeThinLensMetrics,
  drawThinLensScene,
  type ThinLensMode,
  type ThinLensParams,
} from './thinLens';

function resolveMode(visualOptions?: Record<string, unknown>): ThinLensMode {
  return visualOptions?.mode === 'telescope' ? 'telescope' : 'single_lens';
}

export function ThinLensScene({
  params,
  symbols,
  visualOptions,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const mode = resolveMode(visualOptions);

  const lensParams: ThinLensParams = useMemo(
    () => ({
      F: params.F ?? (mode === 'telescope' ? 800 : 15),
      d: params.d ?? 30,
      h_obj: params.h_obj ?? 8,
      F2: params.F2,
      F_obj: params.F_obj ?? (mode === 'telescope' ? 800 : undefined),
      F_eye: params.F_eye ?? (mode === 'telescope' ? 20 : undefined),
      mode,
    }),
    [params.F, params.d, params.h_obj, params.F2, params.F_obj, params.F_eye, mode],
  );

  const metrics = useMemo(() => computeThinLensMetrics(lensParams), [lensParams]);
  const telMetrics = useMemo(
    () => computeTelescopeMetrics(lensParams),
    [lensParams],
  );

  useEffect(() => {
    onSimulationStateChange?.({
      phase: 'idle',
      t: 0,
      x: mode === 'telescope' ? telMetrics.fEyeMm : lensParams.d,
      y: mode === 'telescope' ? telMetrics.magnification : (metrics.f ?? 999),
    });
  }, [
    mode,
    telMetrics.fEyeMm,
    telMetrics.magnification,
    lensParams.d,
    metrics.f,
    onSimulationStateChange,
  ]);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawThinLensScene(ctx, width, height, {
        params: lensParams,
        symbols,
        theme,
      });
    },
    [lensParams, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={230}
        isRunning={false}
        onStep={() => {}}
        onDraw={handleDraw}
        drawDeps={[lensParams, symbols, theme]}
        ariaLabel={
          mode === 'telescope'
            ? 'Двухлинзовая схема телескопа-рефрактора Кеплера'
            : 'Построение изображения предмета в тонкой линзе'
        }
      />
      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span>
          {mode === 'telescope'
            ? `Увеличение Γ = ${telMetrics.magnification.toFixed(1).replace('.', ',')}×`
            : lensParams.F > 0
              ? 'Собирающая линза'
              : 'Рассеивающая линза'}
        </span>
        <span className="font-mono text-[10px]">
          {mode === 'telescope'
            ? `Fоб = ${telMetrics.fObjMm} мм, Fок = ${telMetrics.fEyeMm} мм`
            : `1/F = 1/d + 1/f`}
        </span>
      </div>
    </div>
  );
}