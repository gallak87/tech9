import * as THREE from 'three';

/**
 * A photographed-object lighting rig, captured once into the existing 256px
 * PMREM budget. Broad softboxes describe the body; the narrow side strips let
 * glass, clearcoat and edge bevels resolve independently of diffuse lighting.
 * The cards are only reflection sources, never extra runtime draw calls.
 */
export function createStudioEnvironment(renderer, panorama, heading = 0) {
  const room = new THREE.Scene();
  room.background = new THREE.Color().setRGB(0.025, 0.028, 0.032);
  const geometry = new THREE.PlaneGeometry(1, 1);
  const materials = [];

  function card(position, dimensions, radiance, tint, roll = 0) {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(tint).multiplyScalar(radiance),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    materials.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    mesh.rotateZ(roll);
    mesh.scale.set(dimensions[0], dimensions[1], 1);
    room.add(mesh);
  }

  // Bake the Blender bay into the same probe as the softboxes, aligning
  // its open door with the direction behind the default ship view.
  let shell;
  if (panorama) {
    panorama.colorSpace = THREE.SRGBColorSpace;
    const wall = new THREE.MeshBasicMaterial({
      map: panorama,
      side: THREE.BackSide,
      toneMapped: false,
      color: new THREE.Color(2.25, 2.25, 2.25),
    });
    materials.push(wall);
    shell = new THREE.SphereGeometry(24, 48, 24);
    const mesh = new THREE.Mesh(shell, wall);
    mesh.scale.x = -1;
    mesh.rotation.y = heading - Math.PI / 2;
    room.add(mesh);
  } else {
    // Neutral wall bounce for inspection and entry.
    card([0, 1, 9], [18, 9], 0.32, '#d9dde1');
    card([8, 1, 0], [16, 9], 0.18, '#e0e6ec');
    card([-8, 1, 0], [16, 9], 0.12, '#e7e3dc');
    card([0, -5, 0], [20, 20], 0.06, '#777f88');
  }

  // Key softbox and offset longitudinal strip produce broad/narrow reflections
  // with dark space between them, rather than a uniformly bright hemisphere.
  if (panorama) {
    card([-6, 1.8, -3.2], [3.4, 2.4], 5.2, '#ffb988');
    card([-5, 0.5, 4.5], [0.17, 3], 3.7, '#ff2b15');
    card([4.1, 0.55, -5.8], [0.17, 3], 3.7, '#ff2b15');
  } else card([-4.7, 4.2, -6.4], [5.4, 8], 2.2, '#fff6e9', 0.12);
  card([4.8, 4, -1.5], [0.8, 9], 9, '#eaf2ff', 0.12);
  card([0, 3.8, -7], [7, 1.2], 6, '#f4f7ff');
  card([-6, 1.4, 2.8], [1.1, 6], 3, '#fff8ed');

  const generator = new THREE.PMREMGenerator(renderer);
  try {
    return generator.fromScene(room, 0.015, 0.1, 40, { size: 256 });
  } finally {
    generator.dispose();
    geometry.dispose();
    shell?.dispose();
    for (const material of materials) material.dispose();
    room.clear();
  }
}
