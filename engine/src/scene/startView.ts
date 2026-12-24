import * as THREE from 'three';
import { LOOK_ABOVE_HERO, cameraBehind } from '../hero/followCamera';
import { SOLES_BELOW_CENTRE } from '../hero/footing';
import type { DrawnThing } from './drawnThings';
import type { Placement } from './sceneDescription';

const FIELD_OF_VIEW = 50;
const SCREENS = [16 / 9, 390 / 844];
const COLUMNS = 24;
const ROWS = 14;
/** More than this share of the picture behind something that stands closer than the hero is a cramped view. */
const MOST_COVERED = 0.25;
/** Head, middle, feet and both sides: a thin post hides one or two of them. */
const HERO_SPOTS: [number, number][] = [[0, 0.7], [0, 0], [0, -0.6], [-0.4, 0.1], [0.4, 0.1]];
const MOST_HIDDEN_SPOTS = 2;

/** What stands between the hero at this place and the camera behind it; null when the hero has enough air around. */
export function findWhatCrampsCamera(
  { position, heading }: Placement,
  things: DrawnThing[],
  distance?: number
): string | null {
  const hero = new THREE.Vector3(...position);
  const focus = hero.clone().setY(hero.y + LOOK_ABOVE_HERO);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const meshes = things
    .filter(({ geometry }) => {
      geometry.computeBoundingBox();
      return geometry.boundingBox!.max.y > hero.y - SOLES_BELOW_CENTRE + 0.3;
    })
    .map(({ name, geometry, isGround = false }) => Object.assign(new THREE.Mesh(geometry, material), { name, isGround }));
  const standing = meshes.filter(({ isGround }) => !isGround);
  const caster = new THREE.Raycaster();

  for (const aspect of SCREENS) {
    const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, aspect);
    camera.position.copy(cameraBehind(focus, heading, aspect, distance));
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    const covers = new Map<string, number>();
    const isCovered = (reach: number, things = meshes) => {
      caster.far = reach;
      const [hit] = caster.intersectObjects(things);
      if (hit) covers.set(hit.object.name, (covers.get(hit.object.name) ?? 0) + 1);
      return Boolean(hit);
    };

    const aside = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const hidden = HERO_SPOTS.filter(([right, up]) => {
      const spot = hero.clone().addScaledVector(aside, right);
      spot.y += up;
      caster.set(camera.position, spot.sub(camera.position).normalize());
      return isCovered(camera.position.distanceTo(hero) - 0.5);
    });
    let covered = 0;
    for (let i = 0; i < COLUMNS * ROWS; i += 1) {
      const x = (((i % COLUMNS) + 0.5) / COLUMNS) * 2 - 1;
      const y = ((Math.floor(i / COLUMNS) + 0.5) / ROWS) * 2 - 1;
      caster.setFromCamera(new THREE.Vector2(x, y), camera);
      if (isCovered(camera.position.distanceTo(focus) - 0.5, standing)) covered += 1;
    }
    if (hidden.length > MOST_HIDDEN_SPOTS || covered / (COLUMNS * ROWS) > MOST_COVERED) {
      return [...covers].sort((a, b) => b[1] - a[1])[0][0];
    }
  }
  return null;
}
