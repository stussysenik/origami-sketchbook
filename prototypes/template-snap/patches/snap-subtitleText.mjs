// Per-layer wrapper — binds createSceneSnapPatch to the subtitleText layer.
// Shared factory lives in _parametric-engine/engine-core.mjs.
import { createSceneSnapPatch } from '../../_parametric-engine/engine-core.mjs';

export default createSceneSnapPatch({
  layerId: 'subtitleText',
  foundationType: 'golden',
});
