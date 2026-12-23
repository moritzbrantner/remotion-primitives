# remotion-primitives

Remotion components that applications copy into their own source through a shadcn-compatible registry. The README holds the principles and the performance rules for all registry source.

## Boundaries

- `registry/default` is the product, `registry.json` its index, `showcase/` a consumer of it.
- Primitives are generic. Stories, charts, maps, asset generation and mesh rules stay in their own repositories; `media-contracts` and `MeshScene` only read what `asset-tooling` and `3d-lab` define.
- A frame depends on its props and frame number only: no wall clock, no unseeded randomness, no state kept between frames.
- Compute once and animate per frame, with `transform` and `opacity`.
- Copied components have to work without this repository. Import only what the registry entry declares.

## Checks

`bun run verify`. `bun run dogfood:registry` installs the registry into a fresh application; run it after changing `registry.json` or an import.
