// Hairstyles & accessories for BlockRig attachments.
// Adapted from dimasma0305/blockrig (MIT License), scaled to studs (Head = 1.2 tall).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from 'blockrig';
import { moving, outlined } from './body/bakeProp';

const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const AT = (pos: number[]) => ({ rot: I3, pos });

export type HairStyleId = 'none' | 'messy' | 'swept' | 'spiky' | 'pigtails' | 'bun' | 'slick' | 'afro';

export type AccessoryId =
  | 'none'
  | 'propeller'
  | 'crown'
  | 'cap'
  | 'headphones'
  | 'visor'
  | 'fox'
  | 'cape'
  | 'chef'
  | 'glasses';

type Piece = { g: THREE.BufferGeometry; tip?: THREE.Color; root?: THREE.Color };

function box(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    )
  );
  return g;
}

function cone(r: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0, sides = 4) {
  const g = new THREE.ConeGeometry(r, h, sides).toNonIndexed();
  g.rotateY(Math.PI / 4);
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)),
      new THREE.Vector3(1, 1, 1)
    )
  );
  return g;
}

function paint(pieces: Piece[], root: THREE.Color, tip: THREE.Color) {
  for (const p of pieces) {
    const g = p.g;
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    g.computeBoundingBox();
    const lo = g.boundingBox!.min.y;
    const hi = g.boundingBox!.max.y;
    const a = p.root || root;
    const b = p.tip || tip;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const k = hi > lo ? (pos.getY(i) - lo) / (hi - lo) : 1;
      c.copy(a).lerp(b, Math.min(1, k * 0.9 + 0.1));
      c.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const m = mergeGeometries(
    pieces.map((p) => {
      const g = p.g;
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      return g;
    })
  );
  m.computeVertexNormals();
  return m;
}

const mat = (colour: string, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55, ...o });

const put = (mesh: THREE.Mesh, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  return outlined(mesh, 0.022);
};

/** What a hat needs from the hair below it: nothing, no tufts around the ears, a flat top (open hats), or no top at all (closed hats). */
export type HairTop = 'full' | 'parted' | 'flat' | 'none';

export function createHair(
  style: HairStyleId,
  colour: string,
  top: HairTop = 'full',
  tieColour = '#ff4d8d'
): THREE.Object3D | null {
  if (style === 'none') return null;

  const r = rng(style.length * 31 + 7);
  const base = new THREE.Color(colour);
  const root = base.clone().multiplyScalar(0.55);
  const tip = base.clone().multiplyScalar(1.35);
  const P: Piece[] = [];

  // A brim sits at the hairline, so the fringe hangs from below it
  const underBrim = top === 'none';
  // Tufts make room for ears standing on both sides
  const hasTuftAt = (x: number) => top === 'full' || (top === 'parted' && Math.abs(x) < 0.15);

  const cap = (h = 0.3) => {
    if (top === 'none') {
      P.push({ g: box(1.36, 0.6, 0.22, 0, -0.45, 0.6) });
      for (const s of [-1, 1]) P.push({ g: box(0.2, 0.42, 1.1, s * 0.62, -0.36, 0.1) });
      return;
    }
    P.push({ g: box(1.36, h, 1.36, 0, -h / 2 + 0.12, 0.02) });
    P.push({ g: box(1.38, 0.74, 0.22, 0, -0.42, 0.62) });
    for (const s of [-1, 1]) P.push({ g: box(0.2, 0.5, 1.2, s * 0.66, -0.3, 0.08) });
  };

  if (style === 'messy' || style === 'swept') {
    cap();
    const n = style === 'messy' ? 9 : 5;
    for (let i = 0; i < n; i += 1) {
      const x = -0.5 + (i / (n - 1)) * 1.0;
      if (!hasTuftAt(x)) continue;
      const z = -0.25 + r() * 0.6;
      P.push({
        g: box(
          0.34,
          0.42 + r() * 0.2,
          0.34,
          x,
          0.26 + r() * 0.08,
          z,
          (r() - 0.5) * 0.7,
          r() * 1.2,
          (r() - 0.5) * 0.8
        ),
      });
    }
    for (let i = 0; i < 4; i += 1) {
      P.push({
        g: box(
          0.36,
          underBrim ? 0.24 : 0.34,
          0.24,
          -0.45 + i * 0.3,
          underBrim ? -0.27 - (i % 2) * 0.03 : -0.16 - (i % 2) * 0.05,
          -0.62,
          0.15,
          0,
          (style === 'swept' ? -0.45 : (r() - 0.5) * 0.6) * (underBrim ? 0.4 : 1)
        ),
      });
    }
  } else if (style === 'spiky') {
    cap(0.24);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const rr = 0.3 + (i % 2) * 0.18;
      if (!hasTuftAt(Math.sin(a) * rr)) continue;
      P.push({
        g: cone(0.2, 0.75 + r() * 0.3, Math.sin(a) * rr, 0.38, Math.cos(a) * rr, Math.cos(a) * 0.65, -Math.sin(a) * 0.65),
      });
    }
    if (top === 'full') P.push({ g: cone(0.22, 0.6, 0, 0.42, -0.5, -1.1, 0) });
  } else if (style === 'slick') {
    if (top !== 'none') P.push({ g: box(1.34, 0.26, 1.34, 0, 0.0, 0.04) });
    if (top === 'full') P.push({ g: box(1.2, 0.34, 1.0, 0, 0.18, 0.18, -0.25) });
    P.push({ g: box(1.36, 0.5, 0.18, 0, -0.32, 0.64) });
    for (const s of [-1, 1]) P.push({ g: box(0.1, 0.34, 1.0, s * 0.64, -0.3, 0.12) });
  } else if (style === 'pigtails') {
    cap();
    for (let i = 0; i < 5; i += 1) P.push({ g: box(0.3, 0.26, 0.22, -0.56 + i * 0.28, underBrim ? -0.27 : -0.2, -0.63) });
    for (const s of [-1, 1]) {
      P.push({ g: box(0.34, 0.72, 0.34, s * 0.86, -0.55, 0.15, 0, 0, s * 0.18) });
      P.push({
        g: box(0.24, 0.12, 0.38, s * 0.8, -0.24, 0.15),
        root: new THREE.Color(tieColour),
        tip: new THREE.Color(tieColour),
      });
    }
  } else if (style === 'bun') {
    cap(0.26);
    if (top === 'full') P.push({ g: box(0.56, 0.42, 0.56, 0, 0.3, 0.25, 0.2, 0.6, 0) });
    P.push({ g: box(1.3, 0.22, 0.22, 0, underBrim ? -0.24 : -0.12, -0.6) });
  } else if (style === 'afro') {
    const g = new THREE.IcosahedronGeometry(0.95, 1).toNonIndexed();
    if (top === 'full') g.scale(1.05, 0.78, 1.0).translate(0, 0.02, 0.1);
    else g.scale(1.05, 0.5, 1.0).translate(0, -0.36, 0.1);
    P.push({ g });
  }

  const mesh = new THREE.Mesh(
    paint(P, root, tip),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 })
  );
  return outlined(mesh, 0.026);
}

export function createBaseballCap(colour = '#ef4444', brim = '#1d1d1d'): THREE.Group {
  const g = new THREE.Group();
  const m = mat(colour, { roughness: 0.7 });
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.34, 18), m);
  dome.position.y = 0.06;
  g.add(outlined(dome));
  const lip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.55), mat(brim, { roughness: 0.65 }));
  lip.position.set(0, -0.08, -0.85);
  g.add(outlined(lip));
  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), m);
  btn.position.y = 0.25;
  g.add(btn);
  return g;
}

export function createPropellerCap(): THREE.Group {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mat('#ef4444', { roughness: 0.35 })
  );
  dome.position.y = -0.04;
  g.add(outlined(dome));

  const blueSlice = new THREE.Mesh(
    new THREE.SphereGeometry(0.69, 14, 12, 0, Math.PI * 0.5, 0, Math.PI * 0.53),
    mat('#3b82f6', { roughness: 0.35 })
  );
  blueSlice.position.y = -0.035;
  blueSlice.rotation.y = Math.PI * 0.5;
  g.add(blueSlice);

  const greenSlice = new THREE.Mesh(
    new THREE.SphereGeometry(0.69, 14, 12, 0, Math.PI * 0.5, 0, Math.PI * 0.53),
    mat('#22c55e', { roughness: 0.35 })
  );
  greenSlice.position.y = -0.035;
  greenSlice.rotation.y = Math.PI * 1.5;
  g.add(greenSlice);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.52), mat('#facc15', { roughness: 0.35 }));
  brim.position.set(0, -0.06, -0.76);
  brim.rotation.x = -0.1;
  g.add(outlined(brim));

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 10), mat('#facc15', { metalness: 0.35 }));
  stem.position.y = 0.68;
  g.add(stem);

  const spinner = new THREE.Group();
  moving(spinner, 'propeller-spinner');
  spinner.position.y = 0.8;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.18), mat('#fde047', { roughness: 0.3 }));
  spinner.add(outlined(blade, 0.016));
  const capNut = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), mat('#ef4444'));
  capNut.position.y = 0.04;
  spinner.add(capNut);
  g.add(spinner);

  return g;
}

export function createCrown(): THREE.Group {
  const g = new THREE.Group();
  const gold = mat('#facc15', { roughness: 0.24, metalness: 0.65 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.58, 0.36, 20), gold);
  base.position.y = 0.16;
  g.add(outlined(base));

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 4), gold);
    spike.position.set(Math.sin(a) * 0.54, 0.46, Math.cos(a) * 0.54);
    g.add(outlined(spike, 0.018));

    const gem = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 10),
      mat(i % 2 === 0 ? '#ef4444' : '#38bdf8', { roughness: 0.15 })
    );
    gem.position.set(Math.sin(a) * 0.54, 0.68, Math.cos(a) * 0.54);
    g.add(gem);
  }
  return g;
}

export function createHeadphones(colour = '#8338ec', glow = '#22d3ee'): THREE.Group {
  const g = new THREE.Group();
  const dark = mat('#1b1b22', { roughness: 0.4, metalness: 0.3 });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.07, 8, 24, Math.PI), dark);
  arc.position.y = -0.55;
  g.add(outlined(arc));
  for (const s of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16), mat(colour, { roughness: 0.45 }));
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.74, -0.6, 0);
    g.add(outlined(cup));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 20), new THREE.MeshBasicMaterial({ color: glow }));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(s * 0.85, -0.6, 0);
    g.add(ring);
  }
  return g;
}

export function createVisor(glow = '#22d3ee'): THREE.Group {
  const g = new THREE.Group();
  const lens = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.26, 0.08),
    new THREE.MeshStandardMaterial({
      color: glow,
      emissive: new THREE.Color(glow),
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0.88,
      roughness: 0.12,
    })
  );
  lens.position.z = -0.06;
  g.add(outlined(lens, 0.02));
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.7), mat('#111111'));
    arm.position.set(s * 0.62, 0, 0.3);
    g.add(arm);
  }
  return g;
}

export function createGlasses(colour = '#111111'): THREE.Group {
  const g = new THREE.Group();
  const frame = mat(colour, { roughness: 0.25, metalness: 0.4 });
  const lensMat = new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.1, metalness: 0.5 });
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.06), lensMat);
    lens.position.set(s * 0.27, 0, -0.08);
    g.add(outlined(lens, 0.018));
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.06), frame);
  bridge.position.set(0, 0.04, -0.08);
  g.add(bridge);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.68), frame);
    arm.position.set(s * 0.62, 0.03, 0.26);
    g.add(arm);
  }
  return g;
}

/** `lift` keeps the ears above tall hair. */
export function createFoxEars(colour = '#f97316', lift = 0): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(s * 0.42, 0.1 + lift, 0.05);
    ear.rotation.set(-0.1, 0, -s * 0.28);
    g.add(ear);
    ear.add(put(new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 4), mat(colour)), 0, 0.3, 0, 0, Math.PI / 4));
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 4), mat('#fff1e0'));
    inner.position.set(0, 0.24, -0.12);
    inner.rotation.y = Math.PI / 4;
    ear.add(inner);
  }
  return g;
}

export function createFoxTail(colour = '#f97316'): THREE.Group {
  const root = new THREE.Group();
  const g = moving(new THREE.Group(), 'fox-tail');
  root.add(g);
  const segs: [number, number, number, number, number, string][] = [
    [0.22, 0.34, 0.0, 0.05, 0.35, colour],
    [0.34, 0.44, 0.05, 0.3, 0.85, colour],
    [0.4, 0.46, 0.15, 0.75, 1.2, colour],
    [0.34, 0.4, 0.2, 1.25, 1.35, colour],
    [0.24, 0.3, 0.22, 1.7, 1.3, '#fff6ea'],
  ];
  for (const [r0, r1, x, y, z, c] of segs) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mat(c, { flatShading: true }));
    m.scale.set(r1, r0 + r1, r1);
    g.add(put(m, x, y, z));
  }
  return root;
}

/** Origin at the neck; the cloth hangs from its own hinge behind the shoulders and swings there. */
export function createCape(colour = '#ef4444'): THREE.Group {
  const g = new THREE.Group();
  const m = mat(colour, { roughness: 0.55 });
  const length = 2.7;
  const cloth = new THREE.BoxGeometry(2.0, length, 0.08, 1, 8, 1);
  cloth.translate(0, -length / 2, 0);
  const position = cloth.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) {
    const down = -position.getY(i) / length;
    position.setX(i, position.getX(i) * (0.92 + 0.22 * down));
    position.setZ(i, position.getZ(i) + 0.3 * down * down);
  }
  cloth.computeVertexNormals();
  const hinge = moving(new THREE.Group(), 'cape-cloth');
  hinge.position.set(0, 0.03, 0.57);
  hinge.add(outlined(new THREE.Mesh(cloth, m), 0.022));
  g.add(hinge);
  for (const s of [-1, 1]) {
    g.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 1.14), m), s * 0.66, 0.04, 0.03));
  }
  return g;
}

export function createChefHat(): THREE.Group {
  const g = new THREE.Group();
  const m = mat('#fbfbf8', { roughness: 0.85 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 0.36, 18), m);
  band.position.y = 0.08;
  g.add(outlined(band));
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), m);
    puff.position.set(Math.sin(a) * 0.32, 0.55, Math.cos(a) * 0.32);
    g.add(outlined(puff));
  }
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), m);
  top.position.y = 0.72;
  g.add(outlined(top));
  return g;
}
