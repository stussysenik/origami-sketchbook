// Per-layer wrapper — rotation cardinal snap for subtitleText.
import { createRotationSnapPatch } from '../../_parametric-engine/engine-core.mjs';

export default createRotationSnapPatch({
  layerId: 'subtitleText',
  threshold: 5,
});
