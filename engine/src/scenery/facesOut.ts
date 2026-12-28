/**
 * Whether the front of a triangle looks where the normals of its corners point. `a`, `b` and `c` are numbers of vertices.
 * Asked for every triangle of the world while the player waits, so it makes no objects.
 */
export function facesOut(positions: ArrayLike<number>, normals: ArrayLike<number>, a: number, b: number, c: number): boolean {
  const [i, j, k] = [a * 3, b * 3, c * 3];
  const ux = positions[j] - positions[i];
  const uy = positions[j + 1] - positions[i + 1];
  const uz = positions[j + 2] - positions[i + 2];
  const vx = positions[k] - positions[i];
  const vy = positions[k + 1] - positions[i + 1];
  const vz = positions[k + 2] - positions[i + 2];
  return (
    (uy * vz - uz * vy) * (normals[i] + normals[j] + normals[k]) +
      (uz * vx - ux * vz) * (normals[i + 1] + normals[j + 1] + normals[k + 1]) +
      (ux * vy - uy * vx) * (normals[i + 2] + normals[j + 2] + normals[k + 2]) >=
    0
  );
}
