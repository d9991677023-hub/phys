import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../engine/theme';

export const MAX_SIM_DT = 0.05;

export function clampSimDt(rawDtSeconds: number): number {
  if (!Number.isFinite(rawDtSeconds) || rawDtSeconds <= 0) {
    return 0;
  }
  return Math.min(rawDtSeconds, MAX_SIM_DT);
}

export function computeCanvasBackingSize(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
): { width: number; height: number; dpr: number } {
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const safeWidth = Math.max(1, Math.round(cssWidth));
  const safeHeight = Math.max(1, Math.round(cssHeight));

  return {
    width: Math.max(1, Math.round(safeWidth * safeDpr)),
    height: Math.max(1, Math.round(safeHeight * safeDpr)),
    dpr: safeDpr,
  };
}

export interface SimCanvasProps {
  height?: number;
  isRunning: boolean;
  onStep: (dt: number) => void;
  onDraw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  drawDeps?: ReadonlyArray<unknown>;
  ariaLabel?: string;
  className?: string;
}

export function SimCanvas({
  height = 240,
  isRunning,
  onStep,
  onDraw,
  drawDeps = [],
  ariaLabel = 'Интерактивная физическая симуляция',
  className = '',
}: SimCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onStepRef = useRef(onStep);
  const onDrawRef = useRef(onDraw);
  const [containerWidth, setContainerWidth] = useState(340);
  const { theme } = useTheme();

  onStepRef.current = onStep;
  onDrawRef.current = onDraw;

  const drawFrame = (width: number) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const rawDpr =
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const backing = computeCanvasBackingSize(width, height, rawDpr);

    if (canvas.width !== backing.width) {
      canvas.width = backing.width;
    }
    if (canvas.height !== backing.height) {
      canvas.height = backing.height;
    }

    canvas.style.width = `${Math.max(1, Math.round(width))}px`;
    canvas.style.height = `${Math.max(1, Math.round(height))}px`;

    ctx.setTransform(backing.dpr, 0, 0, backing.dpr, 0, 0);
    onDrawRef.current(ctx, Math.max(1, Math.round(width)), height);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const measure = () => {
      const nextWidth = container.clientWidth || container.getBoundingClientRect().width;
      if (nextWidth > 0) {
        setContainerWidth(Math.round(nextWidth));
      }
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        const measuredWidth = entry?.contentRect.width ?? container.clientWidth;
        if (measuredWidth > 0) {
          setContainerWidth(Math.round(measuredWidth));
        }
      });
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    drawFrame(containerWidth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerWidth, height, isRunning, theme, ...drawDeps]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    let rafId: number | null = null;
    let lastTimestamp: number | null = null;
    let isCancelled = false;

    const tick = (now: number) => {
      if (isCancelled || document.hidden) {
        rafId = null;
        lastTimestamp = null;
        return;
      }

      if (lastTimestamp === null) {
        lastTimestamp = now;
      } else {
        const rawDt = (now - lastTimestamp) / 1000;
        lastTimestamp = now;
        const dt = clampSimDt(rawDt);
        if (dt > 0) {
          onStepRef.current(dt);
        }
      }

      drawFrame(containerWidth);

      if (!isCancelled && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (isCancelled || document.hidden || rafId !== null) {
        return;
      }
      lastTimestamp = null;
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTimestamp = null;
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startLoop();

    return () => {
      isCancelled = true;
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, containerWidth, height]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950 ${className}`}
      data-testid="sim-canvas-wrapper"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        className="block w-full"
        data-testid="sim-canvas"
      />
    </div>
  );
}
