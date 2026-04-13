// Per-layer wrapper — binds createSceneSnapPatch to the subtitleText layer.
// Same as snap-titleText: no baked foundationType; the foundation controller
// drives it live via inputs.foundationType.
import { createSceneSnapPatch } from '../../_parametric-engine/engine-core.mjs';

export default createSceneSnapPatch({
  layerId: 'subtitleText',
});
