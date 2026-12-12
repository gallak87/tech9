import * as THREE from 'three';
// A flared octagonal shoe keys each blade into the plinth. The leading
// facet carries a recessed, split amber lens facing the approaching craft.
export function createIceBladeSocket() {
  const points = [];
  const indices = [];
  for (const [y, width, reach] of [
    // At the fastest change of bank, the rail twists by up to .73 m over
    // a half-shoe. Tuck its narrower foot into the rail through that roll.
    [-0.95, 0.46, 2.38],
    [0.94, 0.605, 2.25],
    [1.32, 0.515, 1.82],
  ]) {
    for (const [x, z] of [
      [-0.7, -1],
      [0.7, -1],
      [1, -0.78],
      [1, 0.78],
      [0.7, 1],
      [-0.7, 1],
      [-1, 0.78],
      [-1, -0.78],
    ])
      points.push(x * width, y, z * reach);
  }
  for (let i = 0; i < 16; i++) {
    const next = i % 8 === 7 ? i - 7 : i + 1;
    indices.push(i, i + 8, next, next, i + 8, next + 8);
  }
  for (let i = 1; i < 7; i++) {
    indices.push(0, i, i + 1, 16, i + 17, i + 16);
  }
  const source = new THREE.BufferGeometry();
  source.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  source.setIndex(indices);
  const geometry = source.toNonIndexed();
  source.dispose();
  geometry.computeVertexNormals();
  return geometry;
}

export function createIceBlade(inset = false) {
  const shape = new THREE.Shape();
  if (inset) {
    shape.moveTo(-1.32, 0.6);
    shape.lineTo(1.35, 0.6);
    shape.lineTo(0.73, 7.2);
    shape.lineTo(-0.3, 9.15);
    shape.lineTo(-0.58, 6.25);
  } else {
    shape.moveTo(-1.8, 0);
    shape.lineTo(1.8, 0);
    shape.lineTo(1.1, 7.6);
    shape.lineTo(-0.18, 10.2);
    shape.lineTo(-1, 6.5);
  }
  shape.closePath();
  const geometry = inset
    ? new THREE.ShapeGeometry(shape)
    : new THREE.ExtrudeGeometry(shape, {
        depth: 0.85,
        bevelEnabled: true,
        bevelThickness: 0.065,
        bevelSize: 0.07,
        bevelSegments: 1,
        curveSegments: 1,
      });
  geometry.rotateY(Math.PI / 2);
  geometry.translate(inset ? 0.53 : -0.425, 0, 0);
  return geometry;
}
