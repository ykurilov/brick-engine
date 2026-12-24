import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { buildAvatar, type Avatar } from './buildAvatar';
import type { CharacterLook, CharacterPose } from './look';
import { ACTING } from './motion/acting';
import type { MotionState } from './motion/characterMotion';

interface CharacterProps {
  look: CharacterLook;
  /** A character acting on the spot. */
  pose?: CharacterPose;
  /** The same for acts that change often: read every frame, wins over `pose`. */
  poseRef?: React.RefObject<CharacterPose>;
  /** A character that really moves: what it is doing in this frame. Wins over both. */
  motionRef?: React.RefObject<MotionState>;
  scale?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}

// BlockRig builds avatars in studs (~5.0 studs tall). 0.36 scales them to ~1.8 world units.
const BASE_RIG_SCALE = 0.36;
const LONGEST_STEP = 0.1;

export function Character({
  look,
  pose = 'idle',
  poseRef,
  motionRef,
  scale = 1,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: CharacterProps) {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const worldScale = scale * BASE_RIG_SCALE;
  const latest = useRef(look);
  latest.current = look;

  // Built inside an effect so that StrictMode's double mount cleanly recreates disposed WebGL meshes
  useEffect(() => {
    const built = buildAvatar(latest.current, worldScale);
    built.setFace(latest.current.face);
    built.animate(0, motionRef?.current ?? ACTING.idle);
    setAvatar(built);
    return () => built.dispose();
  }, [
    worldScale,
    motionRef,
    look.bodyStyle,
    look.skinColor,
    look.torsoColor,
    look.legsColor,
    look.hairColor,
    look.hair,
    look.outfit,
    look.accessory,
  ]);

  const shownFace = useRef({ avatar, face: look.face });
  useEffect(() => {
    if (!avatar) return;
    if (shownFace.current.avatar === avatar && shownFace.current.face !== look.face) {
      avatar.setFace(look.face);
    }
    shownFace.current = { avatar, face: look.face };
  }, [avatar, look.face]);

  useFrame((_, delta) => {
    avatar?.animate(Math.min(delta, LONGEST_STEP), motionRef?.current ?? ACTING[poseRef?.current ?? pose]);
  });

  if (!avatar) return null;

  return (
    <group position={position} rotation={rotation} scale={worldScale}>
      <primitive object={avatar.object} />
    </group>
  );
}
