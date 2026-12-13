# Habitat

Original editable Three.js geometry and finishes for inhabited cylinders. Import from `@worldkit/environment/habitat`. Dimensions are metres, the cylinder runs along Z, and elevations point toward the axis. The consumer owns and disposes returned materials, geometries and instances. Borrowed maps stay with their provider.

- `createCylindricalLandscape({ radius, centerY, halfLength, basins })` takes a continuous angle/axial UV set. Each basin is [angle, axial position, angular radius, axial radius]. Assign a red-channel field mask to `userData.plantingPlan.value` and adjust `userData.landscapeTint.value` for a more distant shell. Relief is measured in local space. `finishCylinderMaterial(material, { centerY, bounce })` adds radial fill to a standard material.
- `createSolarWorks({ centerY, halfLength })` fits two stepped collectors to a 1,000 m radius shell. Use vertex colors. `createReservoirCutter()` returns a double-sided, vertex-colored boat profile with its waterline at Y zero.
- `createGardenCluster(kind, seed, { distant })` pairs with `createGardenMaterial()`. Cypress, orchard, wisteria and marigold are instancing prototypes. `finishGardenPaving` expects a metre-scaled gardenCoord attribute.
- `createArcadeDetails(bays)` batches awnings (origin, width, depth, yaw, color) and banners (kind 'banner', origin, width, height, yaw, color). `createArcadeGateTrim()` fits the civic sun bracket. `finishArcadeGlazing(material, { preserveBrightFaces, usePaneUV })` supports curved façades using measured pane UVs.
- `finishHabitatRaceway` shades station and lateral coordinates on the running slab, rails, inlays and islands. `createHabitatRimGeometry()` builds the rim insert. `finishHabitatSignal` limits glare on lit devices.

The circuit owns routes, anchor transforms, clearance masks, lighting, interactions and quality selection. All recipes here are project-authored and require no downloaded assets.
