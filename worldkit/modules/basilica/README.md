# Basilica

Use `@worldkit/environment/basilica` for the editable Gothic architecture, suspended bridge, island and silver waterfall recipes. Dimensions are metres. Local +Y points up and +Z follows the bridge. The caller supplies placement, bounds, gameplay, clocks and the existing Blender models. The meshes, shaders and geometry generators in this module are original project work.

## Construction

- `createZephyrWeave()` generates the 0.8 m graphite color, normal and roughness repeats. `finishBasilicaRaceway` applies the panel finish and controls grazing highlights. `createBasilicaShoeGeometry()` provides the cast sail mounting.
- `createRoseTracery()` fits the pierced façade around its local Y = 8 centre. Use vertex colors and `finishLeadedGlass` on the retained panes. `createHaloDetails()` supplies attached metalwork and fracture returns for the five broken sectors.
- `createAbbeyUndercroft()`, `createAisleShoe()` and `createCragBindings(radiusX, radiusZ)` return vertex-colored geometry. Align the undercroft with the three abbey wings and the shoe with the outer pier. Test the swept driving corridor before fitting the deep bearing.
- `finishBasilicaStone` accepts the shared metric noise GLSL and a borrowed stone map. Apply `finishHangingRock` afterwards for the original strata and underside materials. `createHangingGarden(rock, {radiusX, radiusZ, depth})` samples the actual rock triangles. Use `createHangingGardenMaterial()` for its foliage.
- `createBasilicaLods(geometries)` uses Three's MeshoptSimplifier for distant, static surfaces. The map retains the source when the error or topology test fails. Restore borrowed geometry before disposing the returned set.

## Mineral bridge

`finishMineralBridge({deck, coping, halfWidth})` layers staggered ivory plates, bronze shoulders and recessed guide lights over the caller's physical materials. Supply metre UVs with the deck centred at U = 0 and V increasing along the bridge. Unfold each 1.6 × 1.3 m rectangular coping around its perimeter starting at the top left corner, with U = 0, 1.6, 2.9, 4.5 and 5.8 m at the successive edges. Both materials borrow the caller's substrate maps.

`createMineralBeacon()` returns separate vertex-coloured `housing` and `lens` geometries for instancing. Seat the socket at deck height, with 1.9 m of footing below it and 10 m of beacon above. `createBridgeClasp()` returns a unit casting with the long axis along X and two upper bevels. Scale instances to the depth of the outboard channel.

## Water

`createSilverCascade({clock, ripple, width, height, streams, drift, clearRadius, runout})` returns geometry and a material. Each stream specifies lateral centre and span as fractions of the lip width and drop as a fraction of height. Use `createSilverCascadeMaterial` on fitted spills with metric UVs and strandU and strandEnd attributes. `createCascadeSpray` and `createCascadeFoam` return separate meshes. The caller manages clearance, motion and reduced motion. Clocks and textures are borrowed.

Dispose returned geometry, material and generated texture resources once. For groups, dispose the resources of their children. Source models and maps remain with their owners.
