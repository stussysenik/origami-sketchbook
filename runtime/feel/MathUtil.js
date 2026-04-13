// runtime/feel/MathUtil.js
//
// Offline, API-compatible subset of rebound-js MathUtil
// (https://github.com/facebookarchive/rebound-js, BSD-licensed).
// See ATTRIBUTION.md.

export const MathUtil = {
  mapValueInRange(value, fromLow, fromHigh, toLow, toHigh) {
    const fromRangeSize = fromHigh - fromLow;
    const toRangeSize = toHigh - toLow;
    const valueScale = (value - fromLow) / fromRangeSize;
    return toLow + valueScale * toRangeSize;
  },

  interpolateColor(value, startColor, endColor, fromLow, fromHigh) {
    fromLow = fromLow ?? 0;
    fromHigh = fromHigh ?? 1;
    const r = this.mapValueInRange(value, fromLow, fromHigh, startColor[0], endColor[0]);
    const g = this.mapValueInRange(value, fromLow, fromHigh, startColor[1], endColor[1]);
    const b = this.mapValueInRange(value, fromLow, fromHigh, startColor[2], endColor[2]);
    return [r, g, b];
  },

  degreesToRadians(deg) {
    return (deg * Math.PI) / 180;
  },

  radiansToDegrees(rad) {
    return (rad * 180) / Math.PI;
  },

  clamp(value, lo, hi) {
    return Math.min(Math.max(value, lo), hi);
  },
};
