import type { ComponentType } from 'react';
import type { SimMode, SymbolDef } from '../schema/lessonSchema';
import { CartAccelerationScene } from './CartAccelerationScene';
import { Collision1DScene } from './Collision1DScene';
import { InclinedPlaneScene } from './InclinedPlaneScene';
import { ProjectileMotionScene } from './ProjectileMotionScene';

export interface SimRuntimeMeta {
  phase: 'idle' | 'running' | 'landed';
  t: number;
  x: number;
  y: number;
}

export interface SimSceneProps {
  params: Record<string, number>;
  symbols: Record<string, SymbolDef>;
  mode?: SimMode;
  onParamsChange: (patch: Record<string, number>) => void;
  onSimulationStateChange?: (meta: SimRuntimeMeta) => void;
  autoLaunch?: boolean;
  launchTrigger?: number;
  hideGuessInput?: boolean;
  comparisonTolerance?: number;
}

export type SimSceneComponent = ComponentType<SimSceneProps>;

export const SIM_REGISTRY: Record<string, SimSceneComponent> = {
  projectile_motion: ProjectileMotionScene,
  inclined_plane: InclinedPlaneScene,
  cart_acceleration: CartAccelerationScene,
  collision_1d: Collision1DScene,
};

export function getSimScene(sceneId?: string): SimSceneComponent | null {
  if (!sceneId) {
    return null;
  }
  return Object.prototype.hasOwnProperty.call(SIM_REGISTRY, sceneId)
    ? SIM_REGISTRY[sceneId] ?? null
    : null;
}
