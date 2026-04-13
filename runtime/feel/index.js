// runtime/feel/index.js — the `feel` namespace passed to every patch's evaluate()
import { SpringSystem, SpringConfig, Spring } from './SpringSystem.js';
import { MathUtil } from './MathUtil.js';
import { transform, updateLayers } from './LayerHookup.js';

export const feel = {
  SpringSystem,
  SpringConfig,
  Spring,
  MathUtil,
  transform,
  updateLayers,
  // Convenience: module-level shared spring system all patches can use.
  sharedSystem: new SpringSystem(),
  // Convenience: tween helper.
  tween(progress, startValue, endValue) {
    return MathUtil.mapValueInRange(progress, 0, 1, startValue, endValue);
  },
};
