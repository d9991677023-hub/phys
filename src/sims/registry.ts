import type { ComponentType } from 'react';
import type { SimMode, SymbolDef } from '../schema/lessonSchema';
import { CapacitorLabScene } from './CapacitorLabScene';
import { CapillaryTubeScene } from './CapillaryTubeScene';
import { CartAccelerationScene } from './CartAccelerationScene';
import { Collision1DScene } from './Collision1DScene';
import { Electrostatics2DScene } from './Electrostatics2DScene';
import { EnergyTrackScene } from './EnergyTrackScene';
import { HookeDeformationScene } from './HookeDeformationScene';
import { HrParallaxScene } from './HrParallaxScene';
import { IdealGasBoxScene } from './IdealGasBoxScene';
import { InclinedPlaneScene } from './InclinedPlaneScene';
import { Kinematics1DScene } from './Kinematics1DScene';
import { NewtonDynamicsScene } from './NewtonDynamicsScene';
import { OrbitalPhasesScene } from './OrbitalPhasesScene';
import { OscillatorResonanceScene } from './OscillatorResonanceScene';
import { PhaseStatesScene } from './PhaseStatesScene';
import { PhotometryLawScene } from './PhotometryLawScene';
import { PlanetGravityScene } from './PlanetGravityScene';
import { ProjectileMotionScene } from './ProjectileMotionScene';
import { RayRefractionScene } from './RayRefractionScene';
import { ShadowOpticsScene } from './ShadowOpticsScene';
import { ThinLensScene } from './ThinLensScene';
import { VectorProjScene } from './VectorProjScene';
import { WaveDopplerScene } from './WaveDopplerScene';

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
  phase_states: PhaseStatesScene,
  ideal_gas_box: IdealGasBoxScene,
  capillary_tube: CapillaryTubeScene,
  hooke_deformation: HookeDeformationScene,
  wave_doppler: WaveDopplerScene,
  electrostatics_2d: Electrostatics2DScene,
  capacitor_lab: CapacitorLabScene,
  shadow_optics: ShadowOpticsScene,
  photometry_law: PhotometryLawScene,
  ray_refraction: RayRefractionScene,
  thin_lens: ThinLensScene,
  orbital_phases: OrbitalPhasesScene,
  planet_gravity: PlanetGravityScene,
  hr_parallax: HrParallaxScene,
};

export function getSimScene(sceneId?: string): SimSceneComponent | null {
  if (!sceneId) {
    return null;
  }
  return Object.prototype.hasOwnProperty.call(SIM_REGISTRY, sceneId)
    ? SIM_REGISTRY[sceneId] ?? null
    : null;
}
