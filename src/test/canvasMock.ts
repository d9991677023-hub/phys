import { vi } from 'vitest';

export interface MockCanvasContext {
  ctx: CanvasRenderingContext2D;
  strokeStyles: string[];
  fillStyles: string[];
  texts: string[];
  setTransform: ReturnType<typeof vi.fn>;
  setLineDash: ReturnType<typeof vi.fn>;
  clearRect: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
}

export function createCanvasContextMock(): MockCanvasContext {
  const strokeStyles: string[] = [];
  const fillStyles: string[] = [];
  const texts: string[] = [];

  let currentStrokeStyle = '';
  let currentFillStyle = '';

  const setTransform = vi.fn();
  const setLineDash = vi.fn();
  const clearRect = vi.fn();
  const fillRect = vi.fn();
  const stroke = vi.fn();
  const fill = vi.fn();
  const arc = vi.fn();

  const ctx = {
    setTransform,
    clearRect,
    fillRect,
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke,
    fill,
    arc,
    rect: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    setLineDash,
    save: vi.fn(),
    restore: vi.fn(),
    clip: vi.fn(),
    fillText: vi.fn((text: string) => {
      texts.push(text);
    }),
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    get strokeStyle() {
      return currentStrokeStyle;
    },
    set strokeStyle(value: string) {
      currentStrokeStyle = value;
      strokeStyles.push(value);
    },
    get fillStyle() {
      return currentFillStyle;
    },
    set fillStyle(value: string) {
      currentFillStyle = value;
      fillStyles.push(value);
    },
  } as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    strokeStyles,
    fillStyles,
    texts,
    setTransform,
    setLineDash,
    clearRect,
    fillRect,
    stroke,
    fill,
    arc,
  };
}
