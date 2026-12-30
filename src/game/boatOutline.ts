import * as THREE from 'three';

/**
 * Adds crisp graphic-novel ink contour lines (EdgesGeometry) to solid composite
 * meshes so boats, buoys, ramps, lighthouses, and barges read with sharp,
 * illustrated silhouette definition at almost zero GPU cost.
 */
export function addComicInkLines(
  root: THREE.Object3D,
  track: <T extends { dispose: () => void }>(item: T) => T,
  options?: { threshold?: number; color?: number; opacity?: number },
): void {
  const threshold = options?.threshold ?? 24;
  const lineMat = track(
    new THREE.LineBasicMaterial({
      color: options?.color ?? 0x07101f,
      transparent: (options?.opacity ?? 0.62) < 1,
      opacity: options?.opacity ?? 0.62,
    }),
  );

  const targets: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.skipInk) return;
    const mat = obj.material;
    if (Array.isArray(mat)) return;
    // Skip transparent additive beams, flames, glass, contact shadows
    if (mat instanceof THREE.MeshBasicMaterial && mat.transparent) return;
    if (mat instanceof THREE.MeshPhysicalMaterial && mat.transparent) return;
    if (mat.blending === THREE.AdditiveBlending) return;
    targets.push(obj);
  });

  for (const mesh of targets) {
    if (!mesh.geometry) continue;
    const edges = track(new THREE.EdgesGeometry(mesh.geometry, threshold));
    if (edges.attributes.position.count === 0) continue;
    const lines = new THREE.LineSegments(edges, lineMat);
    lines.userData.skipInk = true;
    lines.renderOrder = 2;
    mesh.add(lines);
  }
}
