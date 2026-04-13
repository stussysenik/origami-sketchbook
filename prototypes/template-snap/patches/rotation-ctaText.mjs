// Per-layer wrapper — rotation cardinal snap for ctaText.
import { createRotationSnapPatch } from '../../_parametric-engine/engine-core.mjs';

export default createRotationSnapPatch({
  layerId: 'ctaText',
  threshold: 5,
});
