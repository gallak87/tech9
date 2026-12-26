# Worldkit package architecture

`src/` defines the supported package exports. `modules/` retains the canonical implementations and module-owned source art. There is one implementation of each exported capability; the entry files are deliberately thin.

The consumer owns its Three.js renderer, scene, camera, frame loop and lighting. Factories create disposable components with explicit initialization, update and teardown. The caller chooses which components participate; importing the package does not mutate a scene or start work.

Canonical runtime art travels with the package through static module-relative URLs. Vite bundles it into the consumer's deployment. Three.js is an exact peer dependency to avoid incompatible shader chunks, loaders or duplicate engine copies. Local consumers should deduplicate `three` in Vite.

Games supply placement, lighting and route constraints. The separate Living Forest ancient-tree entry owns the sculpted oak and its build recipes, bark and sky. Vertical Nova samples the Vesper Forest road and camera corridor to supply the cutter input and check the finished passage.

The package does not replace root game orchestration, generate agents, or require copied modules. Existing `baselines/`, `games/`, `scaffolds/`, `schemas/` and legacy tools are preserved reference material, excluded from the npm payload. See [legacy architecture](docs/legacy-architecture.md) for their historical organization.
