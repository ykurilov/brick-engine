import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CuboidCollider,
  CylinderCollider,
  RigidBody,
  TrimeshCollider,
  useBeforePhysicsStep,
  type RapierCollider,
  type RapierRigidBody,
} from '@react-three/rapier';
import * as THREE from 'three';
import type { CameraPass } from '../hero/followCamera';
import { SOLES_BELOW_CENTRE } from '../hero/footing';
import type { Vec3 } from '../scenery/blockBuilder';
import { getPlantMaterial } from '../scenery/plantMaterial';
import {
  createLiveGrassMaterial,
  createLivePlasticMaterial,
  getGrassMaterial,
  getPlasticMaterial,
  getToyMaterial,
} from '../scenery/worldMaterials';
import { useWorld } from '../worldContext';
import {
  buildLava,
  buildSpinnerBeam,
  getLavaMaterial,
  getSawGeometry,
  getSpringGeometry,
} from './hazardVisuals';
import { getLand } from './land';
import type { Lava, MovingPlatform, Platform, Saw, Spinner, Spring, VanishingPlatform, Zone } from './sceneDescription';
import { fittingHeight, getSceneModel, hasStuds, isGrass } from './sceneModel';
import { buildStudLevels, useStudDetail, type StudLevels } from './studDetail';

// Rapier compares userData by reference
const CAMERA_PASSES: CameraPass = { cameraPasses: true };

/** Drives kinematic bodies by physics steps, not by frames: uneven frames would make them jerk. */
function usePhysicsMotion(move: (time: number) => void) {
  const time = useRef(0);
  useBeforePhysicsStep((world) => {
    time.current += world.timestep;
    move(time.current);
  });
}

const half = (size: Vec3): Vec3 => [size[0] / 2, size[1] / 2, size[2] / 2];

function Chunk({ levels }: { levels: StudLevels }) {
  const meshRef = useRef<THREE.Mesh>(null);
  useStudDetail(levels, meshRef);
  return <mesh ref={meshRef} geometry={levels[0]} material={getPlasticMaterial()} castShadow receiveShadow />;
}

/** Platforms, props and danger fittings that never move: a few merged meshes and one fixed body. */
function StaticPart() {
  const { scene } = useWorld();
  const { chunks, lawns, gardens, solids, landforms } = getSceneModel(scene);
  const props = (cameraPasses: boolean) =>
    solids
      .filter((solid) => solid.cameraPasses === cameraPasses)
      .map((c, i) => <CuboidCollider key={i} args={c.halfSize} position={c.position} friction={0} />);
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {scene.platforms.map((p) => (
          <CuboidCollider key={p.id} args={half(p.size)} position={p.position} friction={1.1} />
        ))}
        {landforms.map(({ corners, triangles }, i) => (
          <TrimeshCollider key={i} args={[corners, triangles]} friction={1.1} />
        ))}
        {props(false)}
      </RigidBody>
      <RigidBody type="fixed" colliders={false} userData={CAMERA_PASSES}>
        {props(true)}
      </RigidBody>
      {chunks.map((levels) => (
        <Chunk key={levels[0].uuid} levels={levels} />
      ))}
      {lawns.map((geometry) => (
        <mesh key={geometry.uuid} geometry={geometry} material={getGrassMaterial()} castShadow receiveShadow />
      ))}
      {gardens.map((geometry) => (
        <mesh key={geometry.uuid} geometry={geometry} material={getPlantMaterial()} castShadow receiveShadow />
      ))}
    </>
  );
}

function usePlatformLevels({ size, color }: Platform) {
  const { scene } = useWorld();
  return useMemo(
    () => buildStudLevels(hasStuds(scene), (mesh) => mesh.platform([0, 0, 0], size, color)),
    [scene, size, color]
  );
}

function Moving({ def }: { def: MovingPlatform }) {
  const { scene } = useWorld();
  const bodyRef = useRef<RapierRigidBody>(null);
  const nextPos = useRef(new THREE.Vector3());
  const meshRef = useRef<THREE.Mesh>(null);
  const levels = usePlatformLevels(def);
  useStudDetail(levels, meshRef);

  usePhysicsMotion((t) => {
    const offset = Math.sin(t * def.speed + (def.phase ?? 0)) * def.amplitude;
    nextPos.current.set(
      def.position[0] + (def.axis === 'x' ? offset : 0),
      def.position[1] + (def.axis === 'y' ? offset : 0),
      def.position[2] + (def.axis === 'z' ? offset : 0)
    );
    bodyRef.current?.setNextKinematicTranslation(nextPos.current);
  });

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" position={def.position} colliders={false}>
      <CuboidCollider args={half(def.size)} friction={1.2} />
      <mesh
        ref={meshRef}
        geometry={levels[0]}
        material={isGrass(scene, def) ? getGrassMaterial() : getPlasticMaterial()}
        castShadow
        receiveShadow
      />
    </RigidBody>
  );
}

const DANGER = new THREE.Color('#ff2a1a');
const COLLAPSE_TIME = 0.55;
const RETURN_TIME = 0.42;

/** Overshoots a little and settles exactly at 1. */
const popIn = (t: number) => 1 + 2.6 * Math.pow(t - 1, 3) + 1.6 * Math.pow(t - 1, 2);

function Vanishing({ def }: { def: VanishingPlatform }) {
  const { scene, hero, emit } = useWorld();
  const phaseRef = useRef<'solid' | 'shaking' | 'gone'>('solid');
  const timerRef = useRef(0);
  const colliderRef = useRef<RapierCollider>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const ghostRef = useRef<THREE.Mesh>(null);
  const levels = usePlatformLevels(def);
  useStudDetail(levels, meshRef);
  const material = useMemo(
    () => (isGrass(scene, def) ? createLiveGrassMaterial() : createLivePlasticMaterial()),
    [scene, def]
  );
  const ghostMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#ffe9cf', transparent: true, opacity: 0, depthWrite: false }),
    []
  );
  const ghostGeometry = useMemo(() => buildGhostFrame(def.size), [def.size]);
  const fadeDelay = def.holdsFor ?? 0.95;
  const returnDelay = def.returnsAfter ?? 2.6;

  useFrame((state, delta) => {
    const pos = hero.position;
    const feetY = pos.y - SOLES_BELOW_CENTRE;
    const topY = def.position[1] + def.size[1] / 2;
    const mesh = meshRef.current;
    const ghost = ghostRef.current;
    if (!mesh || !ghost) return;
    timerRef.current += delta;

    if (phaseRef.current === 'solid') {
      const withinX = Math.abs(pos.x - def.position[0]) < def.size[0] / 2 + 0.28;
      const withinZ = Math.abs(pos.z - def.position[2]) < def.size[2] / 2 + 0.28;
      const nearTop = Math.abs(feetY - topY) < 0.45;
      if (withinX && withinZ && nearTop) {
        timerRef.current = 0;
        phaseRef.current = 'shaking';
      }
    } else if (phaseRef.current === 'shaking' && timerRef.current >= fadeDelay) {
      timerRef.current = 0;
      emit({ type: 'vanished', id: def.id });
      phaseRef.current = 'gone';
      colliderRef.current?.setEnabled(false);
    } else if (phaseRef.current === 'gone' && timerRef.current >= returnDelay) {
      timerRef.current = 0;
      phaseRef.current = 'solid';
      colliderRef.current?.setEnabled(true);
    }

    const phase = phaseRef.current;
    const timer = timerRef.current;
    const time = state.clock.elapsedTime;
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.scale.setScalar(1);
    mesh.visible = true;
    let danger = 0;
    let ghostOpacity = 0;
    if (phase === 'shaking') {
      const t = timer / fadeDelay;
      danger = t * (0.72 + 0.28 * Math.sin(time * (14 + t * 16)));
      const shake = 0.015 + t * t * 0.05;
      mesh.position.set(Math.sin(time * 47) * shake, -t * t * 0.05, Math.cos(time * 39) * shake);
      mesh.rotation.z = Math.sin(time * 33) * shake * 0.28;
    } else if (phase === 'gone') {
      const untilBack = returnDelay - timer;
      if (timer < COLLAPSE_TIME) {
        const t = timer / COLLAPSE_TIME;
        danger = 1;
        mesh.position.y = -t * t * 4.2 - 0.05;
        mesh.rotation.set(t * 0.35, 0, -t * 0.25);
        mesh.scale.setScalar(1 - t * t * t);
      } else if (untilBack < RETURN_TIME) {
        mesh.scale.setScalar(Math.max(0.001, popIn(1 - untilBack / RETURN_TIME)));
      } else {
        mesh.visible = false;
      }
      const appear = THREE.MathUtils.smoothstep(timer, 0.15, 0.6) * THREE.MathUtils.smoothstep(untilBack, 0, RETURN_TIME);
      ghostOpacity = appear * (0.42 + 0.16 * Math.sin(time * 5));
    }
    material.color.setRGB(1, 1 - danger * 0.62, 1 - danger * 0.62);
    material.emissive.copy(DANGER).multiplyScalar(danger * 0.4);
    ghost.visible = ghostOpacity > 0.01;
    ghostMaterial.opacity = ghostOpacity;
  });

  return (
    <RigidBody type="fixed" position={def.position} colliders={false}>
      <CuboidCollider ref={colliderRef} args={half(def.size)} />
      <mesh ref={meshRef} geometry={levels[0]} material={material} castShadow receiveShadow />
      <mesh ref={ghostRef} geometry={ghostGeometry} material={ghostMaterial} visible={false} />
    </RigidBody>
  );
}

/** Flat frame at the height of the surface: shows where the platform will be back. */
function buildGhostFrame(size: Vec3) {
  const [x, , z] = [size[0] / 2 - 0.05, 0, size[2] / 2 - 0.05];
  const outline = (inset: number, clockwise: boolean) => {
    const points = [[-x + inset, -z + inset], [x - inset, -z + inset], [x - inset, z - inset], [-x + inset, z - inset]].map(
      ([px, pz]) => new THREE.Vector2(px, pz)
    );
    return clockwise ? points.reverse() : points;
  };
  const shape = new THREE.Shape(outline(0, false));
  shape.holes.push(new THREE.Path(outline(0.16, true)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, size[1] / 2, 0);
}

function SpinnerBeam({ def }: { def: Spinner }) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const quat = useRef(new THREE.Quaternion());
  const up = useRef(new THREE.Vector3(0, 1, 0));
  const geometry = useMemo(() => buildSpinnerBeam(def), [def]);

  usePhysicsMotion((t) => {
    quat.current.setFromAxisAngle(up.current, t * def.speed);
    bodyRef.current?.setNextKinematicRotation(quat.current);
  });

  return (
    <group>
      <RigidBody type="fixed" position={[def.position[0], def.position[1] - 0.1, def.position[2]]} colliders={false}>
        <CylinderCollider args={[0.55, 0.74]} />
      </RigidBody>
      <RigidBody ref={bodyRef} type="kinematicPosition" position={def.position} colliders={false}>
        <CuboidCollider args={[def.length / 2, 0.27, 0.3]} restitution={0.8} />
        <mesh geometry={geometry} material={getToyMaterial()} castShadow receiveShadow />
      </RigidBody>
    </group>
  );
}

function SpringPad({ def }: { def: Spring }) {
  const { scene, hero, emit } = useWorld();
  const springRef = useRef<THREE.Mesh>(null);
  const wasTouchedRef = useRef(false);
  const cooldownRef = useRef(0);
  const sinceBounceRef = useRef(10);

  useFrame((_, delta) => {
    if (cooldownRef.current > 0) cooldownRef.current -= delta;
    sinceBounceRef.current += delta;
    if (springRef.current) {
      // Shoots up after the hero and quivers until it rests
      const t = sinceBounceRef.current;
      springRef.current.scale.y = 1 + 2.4 * Math.exp(-t * 4.2) * Math.sin(Math.min(t * 15, 200));
    }

    const pos = hero.position;
    const feetY = pos.y - SOLES_BELOW_CENTRE;
    const dx = pos.x - def.position[0];
    const dz = pos.z - def.position[2];
    const dy = Math.abs(feetY - def.position[1]);

    const isTouched = dx * dx + dz * dz < 1.35 * 1.35 && dy < 0.75;
    if (!isTouched) wasTouchedRef.current = false;
    else if (!wasTouchedRef.current && cooldownRef.current <= 0) {
      wasTouchedRef.current = true;
      cooldownRef.current = 0.55;
      sinceBounceRef.current = 0;
      emit({ type: 'touched', kind: 'spring', id: def.id });
    }
  });

  return (
    <mesh
      ref={springRef}
      position={[def.position[0], def.position[1] + fittingHeight(scene) - 0.04, def.position[2]]}
      geometry={getSpringGeometry()}
      material={getToyMaterial()}
      castShadow
      receiveShadow
    />
  );
}

/** All saws in one draw call. */
function Saws({ saws }: { saws: Saw[] }) {
  const { hero, emit } = useWorld();
  const bladesRef = useRef<THREE.InstancedMesh>(null);
  const cooldownRef = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (cooldownRef.current > 0) cooldownRef.current -= delta;
    const t = state.clock.elapsedTime;
    const pos = hero.position;
    const feetY = pos.y - SOLES_BELOW_CENTRE;

    saws.forEach((def, i) => {
      const x = def.position[0] + Math.sin(t * def.speed + (def.phase ?? 0)) * def.amplitude;
      dummy.position.set(x, def.position[1], def.position[2]);
      dummy.rotation.z = -t * 9;
      dummy.updateMatrix();
      bladesRef.current?.setMatrixAt(i, dummy.matrix);

      const dx = pos.x - x;
      const dz = pos.z - def.position[2];
      const dy = Math.abs(feetY + 0.5 - def.position[1]);
      if (cooldownRef.current <= 0 && dx * dx + dz * dz < 1.05 * 1.05 && dy < 0.95) {
        cooldownRef.current = 1.1;
        emit({ type: 'touched', kind: 'saw', id: def.id });
      }
    });
    if (bladesRef.current) bladesRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={bladesRef}
      args={[getSawGeometry(), getToyMaterial(), saws.length]}
      castShadow
      frustumCulled={false}
    />
  );
}

function LavaBars({ lava }: { lava: Lava[] }) {
  const { hero, emit } = useWorld();
  const geometry = useMemo(() => buildLava(lava), [lava]);
  const cooldownRef = useRef(0);

  useFrame((_, delta) => {
    if (cooldownRef.current > 0) {
      cooldownRef.current -= delta;
      return;
    }
    const pos = hero.position;
    const feetY = pos.y - SOLES_BELOW_CENTRE;

    for (const bar of lava) {
      const withinX = Math.abs(pos.x - bar.position[0]) < bar.size[0] / 2 + 0.15;
      const withinZ = Math.abs(pos.z - bar.position[2]) < bar.size[2] / 2 + 0.15;
      const touchingY = feetY <= bar.position[1] + bar.size[1] / 2 + 0.12 && feetY >= bar.position[1] - 0.6;
      if (withinX && withinZ && touchingY) {
        cooldownRef.current = 1.0;
        emit({ type: 'touched', kind: 'lava', id: bar.id });
        return;
      }
    }
  });

  return <mesh geometry={geometry} material={getLavaMaterial()} />;
}

/** Tells when the soles of the hero come into the zones and go out. */
function Zones({ zones }: { zones: Zone[] }) {
  const { scene, hero, emit } = useWorld();
  const places = useMemo(() => zones.map(({ position }) => getLand(scene).onGround(position)), [scene, zones]);
  const inside = useRef(new Set<string>());

  useFrame(() => {
    const pos = hero.position;
    for (const [i, { id, radius, halfHeight }] of zones.entries()) {
      const position = places[i];
      const dx = pos.x - position[0];
      const dz = pos.z - position[2];
      const dy = Math.abs(pos.y - SOLES_BELOW_CENTRE - position[1]);
      const isInside = dx * dx + dz * dz < radius * radius && dy < halfHeight;
      if (isInside === inside.current.has(id)) continue;
      if (isInside) inside.current.add(id);
      else inside.current.delete(id);
      emit({ type: isInside ? 'entered' : 'left', zone: id });
    }
  });
  return null;
}

/** Everything of the scene that the hero stands on, rides, touches or walks into. */
export function SceneBodies() {
  const { scene } = useWorld();
  const { movingPlatforms = [], vanishingPlatforms = [], spinners = [], lava = [], springs = [], saws = [], zones = [] } = scene;
  return (
    <group>
      <StaticPart />
      {movingPlatforms.map((def) => (
        <Moving key={def.id} def={def} />
      ))}
      {vanishingPlatforms.map((def) => (
        <Vanishing key={def.id} def={def} />
      ))}
      {spinners.map((def) => (
        <SpinnerBeam key={def.id} def={def} />
      ))}
      {lava.length > 0 && <LavaBars lava={lava} />}
      {springs.map((def) => (
        <SpringPad key={def.id} def={def} />
      ))}
      {saws.length > 0 && <Saws saws={saws} />}
      <Zones zones={zones} />
    </group>
  );
}
