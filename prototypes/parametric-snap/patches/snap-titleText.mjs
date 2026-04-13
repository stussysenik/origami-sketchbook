// Per-layer wrapper — binds createSceneSnapPatch to the titleText layer.
// NOTE: we intentionally do NOT set foundationType here. The factory's
// default ('golden') is used as a fallback, but the foundation controller
// patch overrides it every frame via inputs.foundationType wiring. This is
// the P2 architectural point: a runtime string input swaps the DI target
// without touching the patch graph.
import { createSceneSnapPatch } from '../../_parametric-engine/engine-core.mjs';

export default createSceneSnapPatch({
  layerId: 'titleText',
});
