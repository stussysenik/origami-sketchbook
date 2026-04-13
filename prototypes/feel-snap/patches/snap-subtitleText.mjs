// Per-layer wrapper — binds createSceneSnapPatch to the subtitleText layer.
import { createSceneSnapPatch } from '../../_parametric-engine/engine-core.mjs';

export default createSceneSnapPatch({
  layerId: 'subtitleText',
  foundationType: 'golden',
});
