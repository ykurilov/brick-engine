import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { KeyboardControls, type KeyboardControlsEntry } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import { NeutralToneMapping } from 'three';
import { DEFAULT_LOOK, type CharacterLook, type PetId } from './character/look';
import { startPhysics } from './assets/startPhysics';
import { Pet, preloadPet } from './character/Pet';
import { FlyingBricks } from './effects/FlyingBricks';
import { ControlledHero, type Hero } from './hero/hero';
import { HeroBody } from './hero/HeroBody';
import { WORLD_GRAVITY } from './hero/movement';
import { Characters } from './scene/Characters';
import { checkScene } from './scene/checkScene';
import { getLand } from './scene/land';
import { findUnknownLights, installPropLights, putOut } from './scene/propLights';
import { SceneBodies } from './scene/SceneBodies';
import { YieldingPlants } from './scene/YieldingPlants';
import type { Placement, SceneDescription } from './scene/sceneDescription';
import { daylightOf, showTimeOfDay } from './scenery/daylight';
import { PIXEL_DENSITY } from './scenery/renderQuality';
import { SunLight } from './scenery/SunLight';
import { WorldScenery } from './scenery/WorldScenery';
import { useInputMode } from './screen/inputMode';
import { ProblemList } from './screen/ProblemList';
import { Rehearsal, RehearsalBeginning } from './screen/Rehearsal';
import { TouchControls } from './screen/TouchControls';
import { WorldContext, type WorldEvent } from './worldContext';

startPhysics();

const KEYBOARD_MAP: KeyboardControlsEntry[] = [
  { name: 'forward', keys: ['ArrowUp', 'KeyW'] },
  { name: 'backward', keys: ['ArrowDown', 'KeyS'] },
  { name: 'leftward', keys: ['ArrowLeft', 'KeyA'] },
  { name: 'rightward', keys: ['ArrowRight', 'KeyD'] },
  { name: 'jump', keys: ['Space'] },
  { name: 'run', keys: ['ShiftLeft', 'ShiftRight'] },
];

/** A weak phone needs many seconds. It had better spend them unseen than stutter all the way. */
const LONGEST_REHEARSAL_MS = 15000;

/** Neutral keeps toy colours pure where ACES washes them out. */
const PICTURE = { toneMapping: NeutralToneMapping, toneMappingExposure: 1 };

const Scenery = memo(WorldScenery);
const Bodies = memo(SceneBodies);
const Friends = memo(Characters);
const Bricks = memo(FlyingBricks);

export interface WorldProps {
  /** Made once, outside of components. Another scene needs another `key` on <World>. */
  scene: SceneDescription;
  /** Where the hero appears first, `scene.spawn` by default. Later moves go through `hero.place`. */
  startAt?: Placement;
  look?: CharacterLook;
  pet?: PetId;
  /** Stops the physics and lets the camera go: it stays where the game puts it. */
  paused?: boolean;
  /** The hero stops and does not obey the player; the world lives on. */
  frozen?: boolean;
  /** Ids of the props whose windows, lamps and other lights are out. May change at any time; without it everything shines. */
  unlit?: readonly string[];
  emote?: 'none' | 'dance' | 'wave';
  /** False takes the controls from the player, the hero finishes the move it has begun. */
  inputEnabled?: boolean;
  /**
   * Leave it out, and the engine shows the picture itself as soon as it can be drawn without stutter.
   * With a curtain of your own: false while it covers the picture for the first time, see `onReady`.
   */
  shown?: boolean;
  /** Name badges over the characters. */
  nameBadges?: boolean;
  /** Comes in the middle of a frame. The hero takes orders right here: `hero.place`, `hero.toss`. */
  onEvent?: (event: WorldEvent, hero: Hero) => void;
  /** The picture can be shown without stutter. */
  onReady?: () => void;
  /** Drawn after everything else and outside of the physics. */
  afterWorld?: ReactNode;
  /** Things of the game, inside of the physics. */
  children?: ReactNode;
}

/** The whole picture with the hero in it. Fills its parent. */
export function World(props: WorldProps) {
  const { scene, startAt = scene.spawn, look = DEFAULT_LOOK } = props;
  const [firstScene] = useState(scene);
  if (scene !== firstScene) {
    throw new Error(
      'Описание сцены подменили на ходу. Создавай его один раз вне компонента, а для другой сцены дай <World> другой key.'
    );
  }
  const problems = useMemo(() => checkScene(scene, { startAt, look, pet: props.pet }), [scene, startAt, look, props.pet]);
  const unknown = findUnknownLights(scene, props.unlit ?? []);
  return problems.length + unknown.length > 0 ? <ProblemList problems={[...problems, ...unknown]} /> : <CheckedWorld {...props} />;
}

function CheckedWorld({
  scene,
  startAt = scene.spawn,
  look = DEFAULT_LOOK,
  pet = 'none',
  paused = false,
  frozen = false,
  unlit = [],
  emote = 'none',
  inputEnabled = true,
  shown,
  nameBadges = true,
  onEvent,
  onReady,
  afterWorld,
  children,
}: WorldProps) {
  const [daylight] = useState(() => {
    preloadPet(pet);
    // Materials outlive a scene, so each scene sets its light before anything of it is drawn
    showTimeOfDay(scene.timeOfDay);
    installPropLights(scene);
    putOut(scene, unlit);
    return daylightOf(scene);
  });
  // The game may give a new list with the same ids at every render
  useLayoutEffect(() => putOut(scene, unlit), [scene, unlit.join('\n')]);
  const [hero] = useState(() => new ControlledHero(getLand(scene).aboveGround(startAt.position)));
  const [isReady, setReady] = useState(false);
  const showsItself = shown === undefined;
  const isShown = shown ?? isReady;
  const [wasShown, setWasShown] = useState(false);
  const isRehearsing = !isShown && !wasShown;
  const isTouch = useInputMode((s) => s.mode === 'touch');

  useEffect(() => {
    if (isShown) setWasShown(true);
  }, [isShown]);

  useEffect(() => {
    if (!showsItself) return;
    const timer = window.setTimeout(() => setReady(true), LONGEST_REHEARSAL_MS);
    return () => window.clearTimeout(timer);
  }, [showsItself]);

  const listeners = useRef({ onEvent, onReady });
  listeners.current = { onEvent, onReady };
  const emit = useCallback((event: WorldEvent) => listeners.current.onEvent?.(event, hero), [hero]);
  const endRehearsal = useCallback(() => {
    setReady(true);
    listeners.current.onReady?.();
  }, []);
  const world = useMemo(
    () => ({ scene, hero, emit, nameBadges, isRehearsing }),
    [scene, hero, emit, nameBadges, isRehearsing]
  );

  return (
    <>
      <Canvas
        // Set before anything is drawn: every shader depends on them and would be built again
        shadows="percentage"
        gl={PICTURE}
        dpr={PIXEL_DENSITY}
        camera={{ fov: 50, near: 0.2, far: 1000, position: [0, 7.6, 8.5] }}
        style={showsItself && !isReady ? { visibility: 'hidden' } : undefined}
        onCreated={({ gl }) => {
          // The check makes the game wait for the video card at every new material
          gl.debug.checkShaderErrors = import.meta.env.DEV;
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <WorldContext.Provider value={world}>
          <RehearsalBeginning scene={scene} />
          {/* Switches haze on in every material; its colour comes from the sky, see atmosphere.ts */}
          <fog attach="fog" args={['#bfe6f8', 35, 800]} />
          <Scenery scene={scene} />

          <Physics gravity={[0, -WORLD_GRAVITY * (scene.movement?.gravity ?? 1), 0]} paused={paused}>
            <KeyboardControls map={KEYBOARD_MAP}>
              <HeroBody
                startAt={startAt}
                look={look}
                emote={emote}
                paused={paused}
                frozen={frozen}
                isLed={inputEnabled && !paused && !frozen && (isReady || !showsItself)}
                isShown={isShown}
              />
            </KeyboardControls>
            <Bodies />
            {children}
            <Friends />
          </Physics>
          {/* After the hero: shadows and plants must use this frame's position */}
          <SunLight focus={hero.position} daylight={daylight} />
          <YieldingPlants />

          <Pet petId={pet} isCelebrating={emote === 'dance'} posesAt={paused ? hero.position : null} />
          <Bricks />
          {afterWorld}
          {isRehearsing && <Rehearsal onDone={endRehearsal} />}
        </WorldContext.Provider>
      </Canvas>
      {isTouch && !paused && !frozen && <TouchControls />}
    </>
  );
}
