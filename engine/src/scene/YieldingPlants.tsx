import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { opacityInTheWay, plantsGivenWay } from '../scenery/givingWay';
import { getFadingPlantMaterials, plantOpacity, plantShrink } from '../scenery/plantMaterial';
import { onlooker } from '../screen/onlooker';
import { useWorld } from '../worldContext';
import { getSceneModel } from './sceneModel';

/** After all other see-through things, so that halos and signs behind a crown are not lost. */
const LAST = 1;

/**
 * Shows how the plants give way to the camera. One that fades leaves the common picture of the garden and is drawn apart
 * until it is solid again. Stands after the hero: the camera must have taken its place in this frame.
 */
export function YieldingPlants() {
  const { scene } = useWorld();
  const { tallPlants, tallPlantShapes, plantsInTheWay } = getSceneModel(scene);
  const fades = plantsInTheWay === 'fade';
  const apart = useMemo(() => {
    if (!fades) return [];
    const materials = getFadingPlantMaterials();
    return tallPlantShapes.map((shape) => {
      const mesh = new THREE.Mesh(shape, materials);
      mesh.receiveShadow = true;
      mesh.renderOrder = LAST;
      mesh.visible = false;
      return mesh;
    });
  }, [fades, tallPlantShapes]);

  useFrame(({ camera }) => {
    tallPlants.forEach((plant, i) => {
      const slot = i + 1;
      const given = onlooker.view ? 0 : plantsGivenWay[slot];
      if (!fades) {
        plantShrink.value[slot] = given;
        return;
      }
      const isApart = given > 0;
      apart[i].visible = isApart;
      plantShrink.value[slot] = isApart ? 1 : 0;
      plantOpacity.value[slot] = opacityInTheWay(plant, camera.position, given);
    });
  });

  return apart.map((mesh) => <primitive key={mesh.uuid} object={mesh} />);
}
