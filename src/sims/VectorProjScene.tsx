import { useCallback, useMemo } from 'react';
import { useTheme } from '../engine/theme';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';
import {
  computeVectorProjection,
  drawVectorProjScene,
  type VectorProjParams,
} from './vectorProj';

const NOOP_STEP = () => {};

export function VectorProjScene({ params, symbols }: SimSceneProps) {
  const { theme } = useTheme();
  const vecParams: VectorProjParams = useMemo(
    () => ({
      A: params.A ?? 10,
      alpha: params.alpha ?? 30,
      maxA: params.maxA,
    }),
    [params.A, params.alpha, params.maxA],
  );

  const proj = useMemo(() => computeVectorProjection(vecParams), [vecParams]);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawVectorProjScene(ctx, width, height, {
        params: vecParams,
        symbols,
        theme,
      });
    },
    [vecParams, symbols, theme],
  );

  const colorA = symbols.A?.color ?? '#38bdf8';
  const colorAx = symbols.Ax?.color ?? '#34d399';
  const colorAy = symbols.Ay?.color ?? '#fbbf24';

  return (
    <div className="flex flex-col gap-2.5">
      <SimCanvas
        height={250}
        isRunning={false}
        onStep={NOOP_STEP}
        onDraw={handleDraw}
        drawDeps={[vecParams, symbols]}
        ariaLabel="Вектор на координатной сетке и его проекции Ax и Ay"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorA }} />
            A
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorAx }} />
            Ax = A·cos(α)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorAy }} />
            Ay = A·sin(α)
          </span>
        </div>

        <span className="font-mono text-slate-500 dark:text-slate-400">
          |Ax − Ay| = {Math.abs(proj.Ax - proj.Ay).toFixed(2).replace('.', ',')}
        </span>
      </div>
    </div>
  );
}
