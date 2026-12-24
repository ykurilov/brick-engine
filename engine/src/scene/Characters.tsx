import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import { CapsuleCollider, RigidBody, useRapier, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { Character } from '../character/Character';
import { soleRise } from '../scenery/studs';
import { useWorld } from '../worldContext';
import { getLand } from './land';
import type { SceneCharacter } from './sceneDescription';
import { Strollers, type Stroller } from './strolling/strollers';

const badgeTextureCache = new Map<string, THREE.CanvasTexture>();

function getNameplateTexture(text: string): THREE.CanvasTexture {
  const cached = badgeTextureCache.get(text);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(18, 18, 476, 92, 28);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  badgeTextureCache.set(text, tex);
  return tex;
}

/** Closer than this the badge stops growing on screen. */
const BADGE_FULL_SIZE_DISTANCE = 13;
/** Lowest edge of the badge: clears raised hands and tall ears of a dancing character. */
const BADGE_BOTTOM = 3.05;
const BADGE_HEIGHT = 0.48;
/** Share of the half-screen above which badges would slide under the HUD buttons. */
const HUD_EDGE = 0.72;

function NameBadge({ text }: { text: string }) {
  const { nameBadges } = useWorld();
  const texture = useMemo(() => getNameplateTexture(text), [text]);
  const badgeRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const place = useMemo(() => new THREE.Vector3(), []);
  const presence = useRef(1);

  useFrame(({ camera }, delta) => {
    const badge = badgeRef.current;
    const material = materialRef.current;
    if (!badge?.parent || !material) return;
    badge.parent.getWorldPosition(place);
    place.y += BADGE_BOTTOM;
    const size = Math.min(1, camera.position.distanceTo(place) / BADGE_FULL_SIZE_DISTANCE);
    badge.scale.setScalar(size);
    badge.position.y = BADGE_BOTTOM + (BADGE_HEIGHT / 2) * size;
    place.y += BADGE_HEIGHT * size;
    const topOnScreen = place.project(camera).y;
    presence.current = THREE.MathUtils.damp(presence.current, nameBadges ? 1 : 0, 9, delta);
    material.opacity = presence.current * (1 - THREE.MathUtils.smoothstep(topOnScreen, HUD_EDGE - 0.12, HUD_EDGE));
    badge.visible = material.opacity > 0.01;
  });

  return (
    <group ref={badgeRef}>
      <Billboard follow>
        <mesh>
          <planeGeometry args={[1.9, BADGE_HEIGHT]} />
          <meshBasicMaterial ref={materialRef} map={texture} transparent depthWrite={false} />
        </mesh>
      </Billboard>
    </group>
  );
}

/** Beyond this distance a character is a few pixels tall and costs dozens of draw calls. */
const SIGHT = 62;

/** Shrinks a character away when the hero is far from it. `place` is read every frame. */
function useSight(ref: React.RefObject<THREE.Group | null>, place: { readonly x: number; readonly z: number }) {
  const { hero } = useWorld();
  const scale = useRef(1);

  useFrame((_, delta) => {
    const group = ref.current;
    if (!group) return;
    const near = Math.hypot(hero.position.x - place.x, hero.position.z - place.z) < SIGHT;
    scale.current = THREE.MathUtils.damp(scale.current, near ? 1 : 0, 6, delta);
    group.scale.setScalar(Math.max(scale.current, 0.001));
    group.visible = scale.current > 0.01;
  });
}

const BodyCollider = () => <CapsuleCollider args={[0.55, 0.4]} position={[0, 0.95, 0]} friction={0} />;

function StandingCharacter({ def }: { def: SceneCharacter }) {
  const ref = useRef<THREE.Group>(null);
  const { scene } = useWorld();
  const place = getLand(scene).onGround(def.position);
  const [x, y, z] = place;
  useSight(ref, { x, z });

  return (
    <>
      <RigidBody type="fixed" colliders={false} position={place}>
        <BodyCollider />
      </RigidBody>
      <group ref={ref} position={[x, y + soleRise(scene), z]} rotation={[0, def.heading, 0]}>
        <Character look={def.look} pose={def.pose} />
        <NameBadge text={def.name} />
      </group>
    </>
  );
}

function StrollingCharacter({ stroller }: { stroller: Stroller }) {
  const { def } = stroller;
  const { scene } = useWorld();
  const ref = useRef<THREE.Group>(null);
  // Fixed although it moves: nothing can push it, and the camera sees it as it sees the others
  const bodyRef = useRef<RapierRigidBody>(null);
  const motionRef = useRef(stroller.motion);
  useSight(ref, stroller);

  useFrame(() => {
    const { x, y, z, heading } = stroller;
    ref.current?.position.set(x, y + soleRise(scene), z);
    ref.current?.rotation.set(0, heading, 0);
    if (stroller.motion.travelled.ahead || stroller.motion.travelled.right) bodyRef.current?.setTranslation({ x, y, z }, false);
  });

  return (
    <>
      <RigidBody ref={bodyRef} type="fixed" colliders={false} position={def.position}>
        <BodyCollider />
      </RigidBody>
      <group ref={ref}>
        <Character look={def.look} motionRef={motionRef} />
        <NameBadge text={def.name} />
      </group>
    </>
  );
}

/** Stands before the characters, so that they show in a frame what was decided in the same frame. */
function StrollersClock({ strollers }: { strollers: Strollers }) {
  const { hero } = useWorld();
  const { isPaused } = useRapier();

  useFrame((_, delta) => {
    if (isPaused) strollers.pause();
    else strollers.update(delta, hero);
  });
  return null;
}

export function Characters() {
  const { scene } = useWorld();
  const strollers = useMemo(() => new Strollers(scene), [scene]);
  return (
    <>
      {strollers.all.length > 0 && <StrollersClock strollers={strollers} />}
      {scene.characters?.map((def) => {
        const stroller = strollers.all.find((other) => other.def === def);
        return stroller ? <StrollingCharacter key={def.id} stroller={stroller} /> : <StandingCharacter key={def.id} def={def} />;
      })}
    </>
  );
}
