// Per-layer wrapper — binds createSceneSnapPatch to the titleText layer.
// The factory is in the shared _parametric-engine/ folder so all three
// prototypes (feel-snap, parametric-snap, template-snap) use one source.
import { createSceneSnapPatch } from '../../_parametric-engine/engine-core.mjs';

export default createSceneSnapPatch({
  layerId: 'titleText',
  foundationType: 'golden',
});
