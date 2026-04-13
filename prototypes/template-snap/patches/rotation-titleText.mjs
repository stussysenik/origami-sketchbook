// Per-layer wrapper — rotation cardinal snap for titleText.
import { createRotationSnapPatch } from '../../_parametric-engine/engine-core.mjs';

export default createRotationSnapPatch({
  layerId: 'titleText',
  threshold: 5,
});
