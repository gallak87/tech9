# Prairie farms and freight

Import `loadPrairieKit`, `prairieURL`, `windRotorMount` and `trainLengths` from `@worldkit/environment/prairie`. Pass an instance capacity per requested family. The kit owns both detail levels, one shared weathered steel and concrete finish with a mipmapped noise texture, and the instances. The consumer owns terrain foundations, placement, railway alignment, simulation time and collision.

```js
const kit = await loadPrairieKit({
  capacity: { Barn: 2, Turbine: 1, Rotor: 1 },
});
scene.add(kit.group);
kit.begin(camera, lowQuality);
kit.submit('Barn', barnMatrix);
kit.submit('Turbine', towerMatrix);
const rotor = towerMatrix
  .clone()
  .multiply(new THREE.Matrix4().makeTranslation(...windRotorMount));
rotor.multiply(new THREE.Matrix4().makeRotationZ(time * 0.75));
kit.submit('Rotor', rotor);
kit.end();
```

Call `begin`, `submit` and `end` per frame after positioning the camera. Supply world matrices with uniform scale and an optional linear Three.js color tint as the third argument to `submit`. Keep the enclosing group at identity. On removal call `kit.dispose()`. Node consumers can pass the GLB as `data` (ArrayBuffer) in place of a network load.

All dimensions are metres, Y up. Barn, House, Bin, Elevator and Turbine sit on local Y = 0 with shallow foundations underneath. +Z faces the barn doors and turbine hub. The 68 m blades revolve around local Z at the supplied hub mount. Engine and Wagon face +X and sit on rail tops at Y = 0. Rail is an 8 m bridge repeat with its gauge centres at ±1.235 m. Rolling stock uses the same gauge when enlarged by 1.53. Centre spacing is the half-sum of scaled train lengths.

## Authoring

Run `blender -b --factory-startup --python-exit-code 1 -P modules/prairie/art/build_prairie.py` from Worldkit. Append `-- --save` to save the generated scene as an editable local Blender file. The source builds each paired mesh and computes ambient shading in Blender. Vertex colors store the base pigments and local occlusion. UV.x carries a discrete finish ID. Original geometry, source and hashes are recorded in [provenance](art/provenance.json). No external artwork is required.
