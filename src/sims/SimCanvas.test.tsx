import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCanvasContextMock } from '../test/canvasMock';
import { clampSimDt, computeCanvasBackingSize, MAX_SIM_DT, SimCanvas } from './SimCanvas';

describe('SimCanvas', () => {
  const originalDpr = window.devicePixelRatio;
  const originalHiddenDescriptor = Object.getOwnPropertyDescriptor(document, 'hidden');

  let rafCallbacks: Map<number, FrameRequestCallback>;
  let nextRafId: number;

  beforeEach(() => {
    rafCallbacks = new Map();
    nextRafId = 1;

    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = nextRafId;
      nextRafId += 1;
      rafCallbacks.set(id, cb);
      return id;
    });

    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafCallbacks.delete(id);
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true,
      value: originalDpr,
    });
    if (originalHiddenDescriptor) {
      Object.defineProperty(document, 'hidden', originalHiddenDescriptor);
    } else {
      delete (document as { hidden?: boolean }).hidden;
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('clamps dt to MAX_SIM_DT (0.05s) and rejects negative/NaN values', () => {
    expect(clampSimDt(0.016)).toBeCloseTo(0.016, 5);
    expect(clampSimDt(0.25)).toBe(MAX_SIM_DT);
    expect(clampSimDt(2)).toBe(0.05);
    expect(clampSimDt(-0.1)).toBe(0);
    expect(clampSimDt(Number.NaN)).toBe(0);
  });

  it('computes backing size using devicePixelRatio', () => {
    expect(computeCanvasBackingSize(340, 220, 2)).toEqual({
      width: 680,
      height: 440,
      dpr: 2,
    });
  });

  it('scales canvas by devicePixelRatio and calls setTransform', () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);

    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true,
      value: 2,
    });

    const onDraw = vi.fn();
    render(
      <SimCanvas
        height={200}
        isRunning={false}
        onStep={vi.fn()}
        onDraw={onDraw}
      />,
    );

    const canvas = screen.getByTestId('sim-canvas') as HTMLCanvasElement;
    expect(canvas.width).toBe(680);
    expect(canvas.height).toBe(400);
    expect(mock.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(onDraw).toHaveBeenCalled();
  });

  it('clamps animation frame dt and pauses/resumes on document.hidden', () => {
    const mock = createCanvasContextMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.ctx);

    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });

    const onStep = vi.fn();
    render(
      <SimCanvas
        height={200}
        isRunning={true}
        onStep={onStep}
        onDraw={vi.fn()}
      />,
    );

    const flushFrame = (timestamp: number) => {
      const entries = Array.from(rafCallbacks.entries());
      rafCallbacks.clear();
      for (const [, cb] of entries) {
        cb(timestamp);
      }
    };

    act(() => {
      flushFrame(1000);
      flushFrame(1500); // rawDt = 0.5s -> must clamp to 0.05s
    });

    expect(onStep).toHaveBeenCalledTimes(1);
    expect(onStep).toHaveBeenCalledWith(0.05);

    // Hide document -> loop cancels
    act(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(rafCallbacks.size).toBe(0);

    // Show document -> loop resumes
    act(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: false,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(rafCallbacks.size).toBe(1);
  });
});
