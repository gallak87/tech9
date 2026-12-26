# Volcanic kit art and materials

## Original geometry and images

The project generated the scene drawing `reference/cindercoil-scene-v1.png` with built-in `image_gen.imagegen` on 2026-09-29. The [original prompt](reference/prompt.txt) used no outside artwork, textures or meshes. The drawing guided the [ash panorama](SKY_PROVENANCE.md) and the design of the fault layers, lava channels, cooling crust, hollow tower, roadside crater and ceramic launch supports.

The seeded geometry generator `build_cindercoil_v7.py` uses Blender 5.1.1 in background mode with no external mesh or texture inputs. It exports `cindercoil-hero-kit-v7.blend`, [the geometry manifest](asset-manifest-v7.json) and `../assets/cindercoil-hero-kit-v7.glb.gz`. The geometry approximates the selected concept. The reference image, Blender project and rebuild scripts remain in the Worldkit repository.

The diffuse tile `../assets/basalt-albedo-v1.png` was generated with built-in imagegen on 2026-09-30 without references or external art. The [original prompt](basalt-prompt-v1.txt) is preserved. The kit uses world-space triplanar sampling and shader-derived relief for terrain and rock.

## Ceramic

The fired mineral ceramic uses ambientCG Concrete030 (CC0-1.0), a procedural PBR material. The original color, OpenGL normal and roughness maps are in `ceramic/source/`. The [source and output records](ceramic/provenance.json) preserve URLs, adaptation details, channels, dimensions and checksums. The script `ceramic/build.py` generates `../assets/ceramic/` with toktx 4.4.2.

## Vertical Nova integration

Vertical Nova places the kit at Cindercoil, owns the driving surface, flight gap and collision rules, and uses analytical cassette seams over the ceramic grain. A basalt feed apron and terrain pool connect the continuous roadside spill to the course. Wall opening, cascade pulse, falling crust and vents follow simulation time. The game controls local ash, source plumes, embers, heat and contact feedback. Reduced motion limits decorative drift and shimmer while retaining event state and warnings.
