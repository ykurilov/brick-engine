import { useRef } from 'react';
import { useBeforePhysicsStep, useRapier, type RapierRigidBody } from '@react-three/rapier';
import type { EcctrlHandle } from 'ecctrl';
import { easing } from './smoothDamp';

const KINEMATIC_BY_POSITION = 2;

/**
 * Carries the hero together with a moving platform. Ecctrl alone catches up with the platform
 * by friction, always late, so the hero slides back and forth on it.
 */
export function useRidePlatforms(heroRef: React.RefObject<EcctrlHandle | null>) {
  const { world } = useRapier();
  const ride = useRef({ platform: null as RapierRigidBody | null, vx: 0, vz: 0, meanVx: 0, meanVz: 0 });

  useBeforePhysicsStep(() => {
    const hero = heroRef.current;
    if (!hero?.body) return;
    const state = ride.current;
    const under = hero.isOnGround ? hero.standCollider : null;
    const platform = under && under.bodyType() === KINEMATIC_BY_POSITION ? under : null;
    const push = (x: number, z: number) => {
      const v = hero.body.linvel();
      hero.body.setLinvel({ x: v.x + x, y: v.y, z: v.z + z }, true);
    };

    if (state.platform && platform !== state.platform) {
      // The platform moves once per drawn frame, so its speed in a single step may be zero or double
      push(state.meanVx - state.vx, state.meanVz - state.vz);
      state.platform = null;
    }
    if (!platform) return;

    const now = platform.translation();
    const next = platform.nextTranslation();
    const vx = (next.x - now.x) / world.timestep;
    const vz = (next.z - now.z) / world.timestep;
    if (!state.platform) {
      const last = platform.linvel();
      Object.assign(state, { platform, vx: last.x, vz: last.z, meanVx: last.x, meanVz: last.z });
    }
    push(vx - state.vx, vz - state.vz);
    const share = easing(world.timestep, 0.06);
    state.vx = vx;
    state.vz = vz;
    state.meanVx += (vx - state.meanVx) * share;
    state.meanVz += (vz - state.meanVz) * share;
  });
}
