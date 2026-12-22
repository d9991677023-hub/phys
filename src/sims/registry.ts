import type { ComponentType } from 'react';
import type { SimMode, SymbolDef } from '../schema/lessonSchema';
import { CartAccelerationScene } from './CartAccelerationScene';
import { Collision1DScene } from './Collision1DScene';
import { EnergyTrackScene } from './EnergyTrackScene';
import { InclinedPlaneScene } from './InclinedPlaneScene';
import { Kinematics1DScene } from './Kinematics1DScene';
import { NewtonDynamicsScene } from './NewtonDynamicsScene';
import { OscillatorResonanceScene } from './OscillatorResonanceScene';
import { ProjectileMotionScene } from './ProjectileMotionScene';
import { VectorProjScene } from './VectorProjScene';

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
  visualOptions?: Record<string, unknown>;
}

export type SimSceneComponent = ComponentType<SimSceneProps>;

export const SIM_REGISTRY: Record<string, SimSceneComponent> = {
  projectile_motion: ProjectileMotionScene,
  inclined_plane: InclinedPlaneScene,
  cart_acceleration: CartAccelerationScene,
  collision_1d: Collision1DScene,
  vector_proj: VectorProjScene,
  kinematics_1d: Kinematics1DScene,
  newton_dynamics: NewtonDynamicsScene,
  energy_track: EnergyTrackScene,
  oscillator_resonance: OscillatorResonanceScene,
};

export function getSimScene(sceneId?: string): SimSceneComponent | null {
  if (!sceneId) {
    return null;
  }
  return Object.prototype.hasOwnProperty.call(SIM_REGISTRY, sceneId)
    ? SIM_REGISTRY[sceneId] ?? null
    : null;
}
