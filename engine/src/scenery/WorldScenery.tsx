import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import type { SceneDescription } from '../scene/sceneDescription';
import { lampsOf } from '../scene/lampsOfScene';
import { worldTime } from './atmosphere';
import { Clouds } from './Clouds';
import { daylightOf } from './daylight';
import { LampHalos } from './LampHalos';
import { Ocean } from './Ocean';
import { SkyDome } from './SkyDome';
import { SkyLife } from './SkyLife';
import { Waterfalls } from './Waterfalls';
import { getPlantMaterial } from './plantMaterial';
import { getWorld } from './worldGeometry';
import { getTerrainMaterial } from './worldMaterials';

/** Everything around the platforms: sky, sea, islands, clouds and those who live there. Nothing here is solid. */
export function WorldScenery({ scene }: { scene: SceneDescription }) {
  const world = getWorld(scene);
  const { light, paint } = daylightOf(scene);
  const lamps = useMemo(() => lampsOf(scene), [scene]);

  useFrame(({ clock }) => {
    worldTime.value = clock.elapsedTime;
  }, -10);

  return (
    <>
      <SkyDome stars={light.stars} />
      <Ocean shores={world.shores} course={world.course} sun={light.direction} />
      {world.terrain.map((geometry) => (
        <mesh key={geometry.uuid} geometry={geometry} material={getTerrainMaterial()} receiveShadow />
      ))}
      {world.plants.map((geometry) => (
        <mesh key={geometry.uuid} geometry={geometry} material={getPlantMaterial()} receiveShadow />
      ))}
      <Waterfalls falls={world.waterfalls} />
      <Clouds course={world.course} occupied={world.occupied} />
      <SkyLife course={world.course} islands={world.islands} occupied={world.occupied} birdColor={light.birds} />
      {paint.lampPower > 0 && lamps.length > 0 && <LampHalos lamps={lamps} />}
    </>
  );
}
