import { useCallback, useEffect, useMemo } from 'react';
import { useTheme } from '../engine/theme';
import {
  classifyLunarPhase,
  drawOrbitalPhasesScene,
  type OrbitalPhasesParams,
} from './orbitalPhases';
import type { SimSceneProps } from './registry';
import { SimCanvas } from './SimCanvas';

export function OrbitalPhasesScene({
  params,
  symbols,
  onSimulationStateChange,
}: SimSceneProps) {
  const { theme } = useTheme();
  const phaseParams: OrbitalPhasesParams = useMemo(
    () => ({
      phase_angle: params.phase_angle ?? 45,
    }),
    [params.phase_angle],
  );

  const metrics = useMemo(
    () => classifyLunarPhase(phaseParams.phase_angle),
    [phaseParams.phase_angle],
  );

  useEffect(() => {
    onSimulationStateChange?.({
      phase: 'idle',
      t: 0,
      x: metrics.angleDeg,
      y: metrics.illuminationFraction,
    });
  }, [metrics.angleDeg, metrics.illuminationFraction, onSimulationStateChange]);

  const handleDraw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      drawOrbitalPhasesScene(ctx, width, height, {
        params: phaseParams,
        symbols,
        theme,
      });
    },
    [phaseParams, symbols, theme],
  );

  return (
    <div className="flex flex-col gap-2">
      <SimCanvas
        height={230}
        isRunning={false}
        onStep={() => {}}
        onDraw={handleDraw}
        drawDeps={[phaseParams, symbols, theme]}
        ariaLabel="Орбита Луны вокруг Земли, смена фаз и условия затмений"
      />
      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span>Фаза: {metrics.phaseName}</span>
        <span className="font-mono text-[10px]">
          {Math.round(metrics.illuminationFraction * 100)}% освещено
        </span>
      </div>
    </div>
  );
}