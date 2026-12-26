import * as T from 'three';
import kit from '../../../../assets/levels/nacre/blender/basalt/basalt-meshes.json' with { type: 'json' };

// Mesh coordinates are unit site radii in X/Z and one full span in Y.
// Keep the joined blocks indexed so editor merges and CPU hits use the bake.
export function createCoastalBasalt(profile) {
  const { positions, colors, indices } = kit[profile];
  const geometry = new T.BufferGeometry();
  geometry.name = 'Nacre / fractured basalt / ' + profile;
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      positions.map((c) => c / kit.quantum),
      3,
    ),
  );
  geometry.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}
